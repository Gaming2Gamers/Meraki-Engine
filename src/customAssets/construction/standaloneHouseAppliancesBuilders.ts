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

function makePlanarCutoutSlabShape(
  outerW: number,
  outerD: number,
  holes: Array<{ cx: number; cz: number; w: number; d: number }>,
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
    const y0 = -h.cz - h.d * 0.5;
    const y1 = -h.cz + h.d * 0.5;
    const hole = new THREE.Path();
    hole.moveTo(x0, y0);
    hole.lineTo(x0, y1);
    hole.lineTo(x1, y1);
    hole.lineTo(x1, y0);
    hole.closePath();
    shape.holes.push(hole);
  }
  return shape;
}

function makeFrontAperturePanelShape(
  outerW: number,
  outerH: number,
  holeSpec:
    | { kind: 'rect'; cx: number; cy: number; w: number; h: number }
    | { kind: 'circle'; cx: number; cy: number; radius: number; segs?: number },
  chamfer = 0.008,
): THREE.Shape {
  const hw = outerW * 0.5;
  const hh = outerH * 0.5;
  const c = Math.max(0.001, Math.min(chamfer, hw * 0.25, hh * 0.25));
  const shape = new THREE.Shape();
  shape.moveTo(-hw + c, -hh);
  shape.lineTo(hw - c, -hh);
  shape.lineTo(hw, -hh + c);
  shape.lineTo(hw, hh - c);
  shape.lineTo(hw - c, hh);
  shape.lineTo(-hw + c, hh);
  shape.lineTo(-hw, hh - c);
  shape.lineTo(-hw, -hh + c);
  shape.closePath();

  const hole = new THREE.Path();
  if (holeSpec.kind === 'rect') {
    const x0 = holeSpec.cx - holeSpec.w * 0.5;
    const x1 = holeSpec.cx + holeSpec.w * 0.5;
    const y0 = holeSpec.cy - holeSpec.h * 0.5;
    const y1 = holeSpec.cy + holeSpec.h * 0.5;
    hole.moveTo(x0, y0);
    hole.lineTo(x0, y1);
    hole.lineTo(x1, y1);
    hole.lineTo(x1, y0);
    hole.closePath();
  } else {
    const segs = holeSpec.segs ?? 28;
    for (let i = 0; i < segs; i++) {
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
    ? THREE.MathUtils.clamp(rawSy, clampSeatY ? 0.96 : 0.72, clampSeatY ? 1.08 : 1.48)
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
 * 1. `const_appliance_fridge_v1` — 36" French-Door Smart Refrigerator (Standalone 1st-Class Library Appliance)
 * - kind = 0: 36" Brushed Stainless French-Door Fridge w/ True-Aperture Ice/Water Dispenser & Rear Braided PEX Ice-Line Routing
 * - kind = 1: 36" 4-Door Matte-Obsidian Glass Flex Smart Fridge w/ See-Through Beverage Showcase Door
 * - kind = 2: 36" Panel-Ready CNC-Routed White-Oak Shaker Built-In Column Fridge w/ Ogee Crown Header
 */
export function buildStandaloneFridgeAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 8101;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_appliance_fridge_v1';
  const body = new THREE.Group();
  const baseGroup = new THREE.Group();
  baseGroup.name = 'fridge_carcass_liner_tier';
  const doorGroup = new THREE.Group();
  doorGroup.name = 'fridge_chamfered_doors_routing_tier';
  body.add(baseGroup, doorGroup);
  root.add(body);

  const bBase = new ConstructionBatcher('roundover'); // 'matte', 'wood', 'masonry'
  const bTop = new ConstructionBatcher('roundover'); // 'metal', 'glass', 'emissive'

  const w = 0.914; // 36 in standard width
  const h = kind === 2 ? 2.04 : 1.78;
  const d = 0.74;
  const stainlessHex = recipe.materialParams.baseColor || '#cfd6de';
  const accentHex = recipe.materialParams.accentColor || '#c9a15b';
  const oakHex = '#b88855';

  // Chamfered insulated cabinet carcass + recessed leveling plinth & louvered lower condenser grille
  bBase.addBox('matte', '#171b22', w - 0.04, 0.06, d - 0.06, 0, 0.03, -0.01);
  bBase.addChamferBox('matte', '#252b35', w, h - 0.06, d - 0.08, 0.014, 0, 0.06 + (h - 0.06) * 0.5, -0.03);
  // Interior chilled white ABS liner & cantilevered tempered glass shelves (revealed on explodeM or glass door!)
  bBase.addBox('matte', '#eef3f8', w - 0.11, 0.96, 0.12, 0, 1.20, -d * 0.5 + 0.12);
  for (const sy of [0.92, 1.16, 1.40]) {
    bTop.addBox('glass', '#d8eef8', w - 0.14, 0.012, d * 0.48, 0, sy, -0.02);
    bTop.addBox('metal', '#dce3ec', w - 0.14, 0.014, 0.018, 0, sy, d * 0.22);
  }
  bTop.addBox('emissive', '#eef9ff', w - 0.24, 0.014, 0.035, 0, h - 0.12, -0.05);

  // Rear physical MEP routing: compressor service niche, quarter-turn brass ice-maker shutoff valve, braided stainless PEX supply loop & NEMA 5-15 cord whip
  const rearZ = -d * 0.5 - 0.005;
  bTop.addCylinder('metal', '#232932', 0.078, 0.078, 0.18, 14, -0.18, 0.17, rearZ + 0.05, 0, 0, Math.PI * 0.5);
  bTop.addBox('metal', '#3a4350', 0.56, 0.48, 0.014, 0.12, 0.44, rearZ + 0.015);
  bTop.addRoutedHookupLine(
    'metal',
    '#dce3ec',
    '#c9a15b',
    [
      [-0.30, 0.22, rearZ + 0.02],
      [-0.34, 0.52, rearZ - 0.03],
      [-0.24, 0.88, rearZ - 0.025],
      [-0.28, 1.18, rearZ + 0.015],
    ],
    0.0075,
    20,
  );
  bTop.addRoutedHookupLine(
    'metal',
    '#1c2128',
    '#8b95a2',
    [
      [0.26, 0.20, rearZ + 0.02],
      [0.31, 0.42, rearZ - 0.025],
      [0.24, 0.62, rearZ + 0.01],
    ],
    0.0085,
    16,
  );

  const frontZ = d * 0.5 - 0.035;
  if (kind === 0) {
    // Left French door with TRUE `CW` `shape.holes` external filtered water & crushed-ice dispenser alcove!
    const leftDoorShape = makeFrontAperturePanelShape(
      0.442,
      1.04,
      { kind: 'rect', cx: 0, cy: -0.06, w: 0.20, h: 0.28 },
      0.010,
    );
    bTop.addExtrude('metal', stainlessHex, leftDoorShape, 0.054, -0.226, 1.21, frontZ, 0, 0, 0, 0.006);
    bBase.addBox('matte', '#131820', 0.21, 0.29, 0.048, -0.226, 1.15, frontZ - 0.022);
    bTop.addCylinder('metal', '#9aa4b0', 0.014, 0.010, 0.045, 10, -0.226, 1.25, frontZ - 0.005);
    bTop.addBox('metal', '#6e7782', 0.16, 0.008, 0.038, -0.226, 1.02, frontZ - 0.002);
    bTop.addBox('emissive', '#bae6fd', 0.15, 0.022, 0.008, -0.226, 1.28, frontZ + 0.028);

    // Right chamfered stainless French door + lower pull-out freezer drawer
    bTop.addChamferBox('metal', stainlessHex, 0.442, 1.04, 0.062, 0.010, 0.226, 1.21, frontZ);
    bTop.addChamferBox('metal', stainlessHex, 0.896, 0.60, 0.064, 0.010, 0, 0.36, frontZ);

    // Machined chamfered standoffs + knurled tubular pro handles
    for (const hx of [-0.042, 0.042]) {
      bTop.addCylinder('metal', accentHex, 0.014, 0.014, 0.74, 14, hx, 1.21, frontZ + 0.062);
      for (const hy of [0.90, 1.52]) {
        bTop.addChamferBox('metal', '#8e98a4', 0.024, 0.028, 0.042, 0.004, hx, hy, frontZ + 0.040);
      }
    }
    bTop.addCylinder('metal', accentHex, 0.014, 0.014, 0.76, 14, 0, 0.57, frontZ + 0.064, 0, 0, Math.PI * 0.5);
  } else if (kind === 1) {
    // 4-Door Matte Obsidian Glass Flex Refrigerator w/ Chamfered Glass Quadrants & See-Through Showcase Door
    const obsidianGlass = '#1b222c';
    bTop.addChamferBox('metal', '#222933', 0.442, 0.98, 0.056, 0.009, -0.226, 1.24, frontZ);
    bTop.addBox('glass', obsidianGlass, 0.415, 0.94, 0.012, -0.226, 1.24, frontZ + 0.032);

    // Right InstaView glass showcase door with TRUE `shape.holes` window frame + illuminated milk/wine bottles inside
    const showShape = makeFrontAperturePanelShape(
      0.442,
      0.98,
      { kind: 'rect', cx: 0, cy: 0.0, w: 0.32, h: 0.78 },
      0.009,
    );
    bTop.addExtrude('metal', '#1f2630', showShape, 0.052, 0.226, 1.24, frontZ, 0, 0, 0, 0.005);
    bTop.addBox('glass', '#7dd3fc', 0.33, 0.79, 0.014, 0.226, 1.24, frontZ + 0.008);
    bTop.addBox('emissive', '#fff3d1', 0.28, 0.014, 0.02, 0.226, 1.60, frontZ - 0.03);
    for (let b = 0; b < 3; b++) {
      bBase.addCylinder('matte', b === 1 ? '#365314' : '#f8fafc', 0.034, 0.036, 0.20, 12, 0.14 + b * 0.085, 1.04, frontZ - 0.08);
    }

    // Lower 2 chamfered flex-zone freezer doors + recessed illuminated pocket handle channel
    bTop.addBox('emissive', '#fde68a', 0.88, 0.018, 0.02, 0, 0.725, frontZ + 0.01);
    for (const qx of [-0.226, 0.226]) {
      bTop.addChamferBox('metal', '#202731', 0.442, 0.62, 0.056, 0.009, qx, 0.38, frontZ);
      bTop.addBox('glass', obsidianGlass, 0.415, 0.58, 0.012, qx, 0.38, frontZ + 0.032);
    }
  } else {
    // Panel-Ready CNC-Routed White-Oak Shaker Built-In Column Fridge w/ Classical Ogee Crown Molding Header
    bBase.addRoutedCrownMolding('wood', oakHex, w + 0.06, 0.075, 0.052, 0, h - 0.038, frontZ + 0.01);
    bBase.addRoutedShakerDoor('wood', oakHex, '#a27444', 0.442, 1.18, 0.044, 0.068, -0.226, 1.32, frontZ + 0.01, 0, 0, 0, true);
    bBase.addRoutedShakerDoor('wood', oakHex, '#a27444', 0.442, 1.18, 0.044, 0.068, 0.226, 1.32, frontZ + 0.01, 0, 0, 0, true);
    bBase.addRoutedShakerDoor('wood', oakHex, '#a27444', 0.896, 0.62, 0.044, 0.072, 0, 0.39, frontZ + 0.01, 0, 0, 0, true);
    // Solid chamfered brass appliance pulls
    for (const hx of [-0.048, 0.048]) {
      bTop.addChamferBox('metal', accentHex, 0.020, 0.56, 0.038, 0.004, hx, 1.30, frontZ + 0.052);
    }
    bTop.addChamferBox('metal', accentHex, 0.62, 0.020, 0.038, 0.004, 0, 0.60, frontZ + 0.052);
  }

  const sockets: PartSocket[] = [
    makeSocket('fridge_ice_line_plug', 'plumbing_wet_wall', 'plug', '1/4" Braided PEX Ice-Maker Water Supply', '1/4" Compression Angle Stop', [-0.28, 0.24, -d * 0.5], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('fridge_ac_plug', 'electrical_service_wall', 'plug', 'Dedicated 120V 20A Refrigerator Circuit', 'NEMA 5-20R Simplex', [0.24, 0.32, -d * 0.5], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('fridge_subfloor_plug', 'subfloor_joist_bay', 'plug', '36" Refrigerator Leveling Foot Footprint', 'Finished Kitchen Floor Bearing', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
  ];
  const vrmAnchors: VrmAnchor[] = [
    makeVrmAnchor('interact_point', 'rightHand', 'Refrigerator Door Handle & Ice Dispenser', [-0.08, 1.16, d * 0.5 + 0.08], [0, Math.PI, 0]),
    makeVrmAnchor('look_target', 'head', '36" French-Door Smart Refrigerator Interior', [0, 1.24, 0]),
  ];

  bBase.flush(baseGroup, mats, dGeo, 'standalone_fridge_base');
  bTop.flush(doorGroup, mats, dGeo, 'standalone_fridge_doors');
  applyOptionalSkuScale(recipe, body, vrmAnchors, sockets, false);

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      doorGroup.position.z = explodeM * 0.64;
      doorGroup.position.y = explodeM * 0.14;
    },
    false,
  );
}

/**
 * 2. `const_appliance_range_oven_v1` — 36" Pro Slide-In Range & Convection Oven (Standalone 1st-Class Library Appliance)
 * - kind = 0: 36" 6-Burner Dual-Fuel Stainless Pro Range w/ Brass Sealed Burners, Cast-Iron Grates, True Oven Aperture & Gas/240V Routing
 * - kind = 1: 30" 5-Zone Flush Ceramic-Glass Induction Slide-In Range w/ Glowing Bridge Zones
 * - kind = 2: 36" Heritage Matte-Charcoal & Unlacquered Brass Chef Range w/ Chamfered Bullnose Manifold & Routed Door Frame
 */
export function buildStandaloneRangeOvenAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 8111;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_appliance_range_oven_v1';
  const body = new THREE.Group();
  const baseGroup = new THREE.Group();
  baseGroup.name = 'range_chassis_cavity_tier';
  const topGroup = new THREE.Group();
  topGroup.name = 'range_burners_door_routing_tier';
  body.add(baseGroup, topGroup);
  root.add(body);

  const bBase = new ConstructionBatcher('roundover');
  const bTop = new ConstructionBatcher('roundover');

  const w = kind === 1 ? 0.762 : 0.914; // 30" vs 36"
  const d = 0.68;
  const counterH = 0.914; // 36" counter height
  const bodyCol = kind === 2 ? '#1e2229' : '#232932';
  const frontCol = kind === 2 ? '#1c2026' : (recipe.materialParams.baseColor || '#cfd6de');
  const brassHex = recipe.materialParams.accentColor || '#c9a15b';

  // 4 adjustable stainless leveling legs + anti-tip floor bracket
  for (const [lx, lz] of [
    [-w * 0.42, -d * 0.38],
    [w * 0.42, -d * 0.38],
    [-w * 0.42, d * 0.38],
    [w * 0.42, d * 0.38],
  ] as const) {
    bTop.addCylinder('metal', '#aeb7c2', 0.024, 0.028, 0.08, 12, lx, 0.04, lz);
  }
  // Chamfered main chassis + porcelain-enamel recessed oven cavity + twin convection fan & wire racks
  bBase.addChamferBox('matte', bodyCol, w, counterH - 0.08, d - 0.06, 0.012, 0, 0.08 + (counterH - 0.08) * 0.5, -0.02);
  bBase.addBox('matte', '#10141b', w - 0.14, 0.46, d - 0.18, 0, 0.46, 0.01);
  bTop.addCylinder('metal', '#9aa3ae', 0.082, 0.082, 0.022, 16, 0, 0.47, -d * 0.5 + 0.14, Math.PI * 0.5, 0, 0);
  bTop.addBox('emissive', '#ffedd5', w - 0.30, 0.014, 0.026, 0, 0.66, -0.02);
  for (const ry of [0.35, 0.50]) {
    bTop.addBox('metal', '#d6dde5', w - 0.18, 0.010, d - 0.24, 0, ry, 0.02);
  }

  // True `CW` `shape.holes` chamfered oven door + triple-pane viewing glass + chamfered pro bar handle
  const doorFrontZ = d * 0.5 - 0.012;
  const doorShape = makeFrontAperturePanelShape(
    w - 0.024,
    0.58,
    { kind: 'rect', cx: 0, cy: 0.02, w: w - 0.22, h: 0.34 },
    0.012,
  );
  if (kind === 2) {
    bBase.addExtrude('matte', frontCol, doorShape, 0.048, 0, 0.46, doorFrontZ, 0, 0, 0, 0.006);
    // Heritage brass corner trim brackets on routed door face
    bTop.addRoutedShakerDoor('metal', brassHex, '#262b33', w - 0.06, 0.14, 0.028, 0.028, 0, 0.13, doorFrontZ, 0, 0, 0, false);
  } else {
    bTop.addExtrude('metal', frontCol, doorShape, 0.048, 0, 0.46, doorFrontZ, 0, 0, 0, 0.006);
    bTop.addChamferBox('metal', frontCol, w - 0.024, 0.13, 0.048, 0.008, 0, 0.125, doorFrontZ);
  }
  bTop.addBox('glass', '#d8eef8', w - 0.20, 0.35, 0.014, 0, 0.48, doorFrontZ);
  bTop.addCylinder('metal', brassHex, 0.015, 0.015, w - 0.12, 14, 0, 0.69, doorFrontZ + 0.056, 0, 0, Math.PI * 0.5);
  for (const sx of [-w * 0.36, w * 0.36]) {
    bTop.addChamferBox('metal', brassHex, 0.026, 0.028, 0.045, 0.004, sx, 0.69, doorFrontZ + 0.032);
  }

  // Chamfered 45-degree angled bullnose control manifold & knurled metal burner knobs
  bTop.addChamferBox('metal', kind === 2 ? '#232830' : frontCol, w, 0.115, 0.085, 0.012, 0, 0.845, doorFrontZ + 0.01, -0.22, 0, 0);
  const knobCount = kind === 1 ? 5 : 6;
  for (let k = 0; k < knobCount; k++) {
    const kx = -w * 0.37 + (k / (knobCount - 1)) * (w * 0.74);
    bTop.addCylinder('metal', '#3c4450', 0.024, 0.026, 0.010, 14, kx, 0.845, doorFrontZ + 0.050, Math.PI * 0.5 - 0.22, 0, 0);
    bTop.addCylinder('metal', brassHex, 0.020, 0.020, 0.026, 14, kx, 0.848, doorFrontZ + 0.062, Math.PI * 0.5 - 0.22, 0, 0);
  }

  // Rear Island Trim / Riser Vent Guard + Physical Gas & 240V NEMA 14-50 Whip Routing
  bTop.addChamferBox('metal', kind === 2 ? brassHex : '#aeb7c2', w, kind === 2 ? 0.18 : 0.095, 0.055, 0.008, 0, counterH + (kind === 2 ? 0.09 : 0.047), -d * 0.5 + 0.035);
  const rearZ = -d * 0.5 - 0.01;
  if (kind !== 1) {
    // Yellow corrugated CSST gas flex connector + brass shutoff ball valve
    bTop.addRoutedHookupLine(
      'metal',
      '#eab308',
      '#c9a15b',
      [
        [-0.24, 0.18, rearZ + 0.02],
        [-0.30, 0.38, rearZ - 0.035],
        [-0.20, 0.62, rearZ - 0.02],
        [-0.25, 0.78, rearZ + 0.02],
      ],
      0.013,
      18,
    );
  }
  // Heavy 50A 240V armored flex power whip
  bTop.addRoutedHookupLine(
    'metal',
    '#282f38',
    '#9aa4b0',
    [
      [0.22, 0.16, rearZ + 0.02],
      [0.28, 0.34, rearZ - 0.03],
      [0.18, 0.54, rearZ + 0.015],
    ],
    0.015,
    16,
  );

  // Cooktop surface: Induction ceramic glass (kind=1) vs 6-burner brass & cast-iron grates (kind=0, 2)
  if (kind === 1) {
    bTop.addChamferBox('metal', '#1a1f27', w, 0.026, d - 0.05, 0.006, 0, counterH + 0.004, -0.01);
    bTop.addBox('glass', '#0f1319', w - 0.03, 0.010, d - 0.08, 0, counterH + 0.020, -0.01);
    for (const [zx, zz, zr] of [
      [-0.21, -0.14, 0.085],
      [0.21, -0.14, 0.085],
      [-0.21, 0.12, 0.092],
      [0.21, 0.12, 0.092],
      [0, -0.01, 0.115],
    ] as const) {
      bTop.addTorus('emissive', '#fb923c', zr, 0.0035, 8, 22, zx, counterH + 0.026, zz, Math.PI * 0.5, 0, 0);
    }
  } else {
    // Deep recessed stainless spill pan + 6 machined dual-ring brass burners + continuous chamfered cast-iron grates
    bBase.addBox('matte', '#171c23', w - 0.04, 0.024, d - 0.08, 0, counterH + 0.004, -0.01);
    for (const gx of [-w * 0.30, 0, w * 0.30]) {
      bTop.addChamferBox('metal', '#20252d', w * 0.29, 0.026, d - 0.12, 0.005, gx, counterH + 0.032, -0.01);
    }
    for (const bx of [-w * 0.30, 0, w * 0.30]) {
      for (const bz of [-0.14, 0.13]) {
        bTop.addCylinder('metal', brassHex, 0.056, 0.062, 0.022, 18, bx, counterH + 0.022, bz);
        bTop.addTorus('emissive', '#38bdf8', 0.052, 0.0028, 6, 18, bx, counterH + 0.028, bz, Math.PI * 0.5, 0, 0);
        bTop.addBox('metal', '#1d222a', 0.18, 0.014, 0.018, bx, counterH + 0.044, bz);
        bTop.addBox('metal', '#1d222a', 0.018, 0.014, 0.18, bx, counterH + 0.044, bz);
      }
    }
  }

  const sockets: PartSocket[] = [
    makeSocket('range_240v_plug', 'electrical_service_wall', 'plug', '50A 120/240V Range Receptacle Whip', 'NEMA 14-50R', [0.20, 0.24, -d * 0.5], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('range_gas_plug', 'plumbing_wet_wall', 'plug', '1/2" Flare Natural-Gas Shutoff Connection', 'ANSI Z21.24 CSST Flex', [-0.22, 0.24, -d * 0.5], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('range_subfloor_plug', 'subfloor_joist_bay', 'plug', 'Anti-Tip Range Leveling Leg Footprint', 'IRC Anti-Tip Floor Bracket', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
  ];
  const vrmAnchors: VrmAnchor[] = [
    makeVrmAnchor('interact_point', 'rightHand', 'Cooktop Knobs & Convection Oven Handle', [0, 0.86, d * 0.5 + 0.08], [0, Math.PI, 0]),
    makeVrmAnchor('look_target', 'head', '6-Burner Cooktop & Oven Viewing Window', [0, 0.88, 0]),
  ];

  bBase.flush(baseGroup, mats, dGeo, 'standalone_range_base');
  bTop.flush(topGroup, mats, dGeo, 'standalone_range_top');
  applyOptionalSkuScale(recipe, body, vrmAnchors, sockets, false);

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      topGroup.position.y = explodeM * 0.45;
      topGroup.position.z = explodeM * 0.36;
    },
    false,
  );
}

/**
 * 3. `const_appliance_dishwasher_v1` — 24" Built-In Undercounter Dishwasher (Standalone 1st-Class Library Appliance)
 * - kind = 0: 24" Pocket-Handle Stainless Top-Control Dishwasher w/ Sound-Blanket Tub & High-Loop Drain Routing
 * - kind = 1: 24" Panel-Ready CNC-Routed Navy Shaker Dishwasher w/ Chamfered Brass Bar Pull
 * - kind = 2: 24" Open-Rack Showcase Cutaway Dishwasher w/ Gliding Upper/Lower Tine Racks & Dual Stainless Spray Arms
 */
export function buildStandaloneDishwasherAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 8121;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_appliance_dishwasher_v1';
  const body = new THREE.Group();
  const tubGroup = new THREE.Group();
  tubGroup.name = 'dishwasher_tub_insulation_tier';
  const doorRackGroup = new THREE.Group();
  doorRackGroup.name = 'dishwasher_door_racks_routing_tier';
  body.add(tubGroup, doorRackGroup);
  root.add(body);

  const bBase = new ConstructionBatcher('roundover');
  const bTop = new ConstructionBatcher('roundover');

  const w = 0.608; // 24 in nominal
  const h = 0.86;
  const d = 0.61;
  const frontHex = recipe.materialParams.baseColor || (kind === 1 ? '#26384f' : '#cfd6de');
  const accentHex = recipe.materialParams.accentColor || '#c9a15b';

  // Recessed black toe-kick + acoustic mass-loaded bitumen/felt sound blanket wrapping stainless wash tub
  bBase.addBox('matte', '#151920', w - 0.03, 0.10, d - 0.08, 0, 0.05, -0.02);
  bBase.addChamferBox('matte', '#2c333e', w - 0.01, h - 0.10, d - 0.06, 0.010, 0, 0.10 + (h - 0.10) * 0.5, -0.03);
  // Top undercounter mounting tabs
  for (const tx of [-0.22, 0.22]) {
    bTop.addBox('metal', '#aeb7c2', 0.04, 0.006, 0.05, tx, h + 0.003, d * 0.5 - 0.06);
  }

  // Interior stainless tub liner, dual rotary wash arms & gliding coated dish racks (fully visible on kind=2 or explodeM!)
  bTop.addBox('metal', '#b9c2cc', w - 0.07, 0.66, 0.016, 0, 0.48, -d * 0.5 + 0.05);
  for (const [ry, rZ] of [
    [0.30, kind === 2 ? 0.16 : 0.0],
    [0.58, kind === 2 ? 0.08 : 0.0],
  ] as const) {
    // Perimeter rack wire basket + plate tines + rotary stainless spray arm underneath
    const rackShape = makePlanarCutoutSlabShape(w - 0.11, 0.44, [{ cx: 0, cz: 0, w: w - 0.15, d: 0.40 }]);
    bTop.addExtrude('metal', '#9aa4b0', rackShape, 0.09, 0, ry + 0.045, rZ, -Math.PI * 0.5, 0, 0);
    for (let t = -3; t <= 3; t++) {
      bTop.addBox('metal', '#aeb7c2', 0.008, 0.055, 0.38, t * 0.062, ry + 0.03, rZ);
    }
    bTop.addChamferBox('metal', '#d6dde5', w - 0.18, 0.014, 0.034, 0.004, 0, ry - 0.035, rZ, 0, 0.32, 0);
    // Ceramic dinner plates racked upright in lower & upper baskets
    for (let p = -2; p <= 2; p++) {
      bBase.addCylinder('matte', '#f8fafc', ry < 0.4 ? 0.105 : 0.075, ry < 0.4 ? 0.105 : 0.075, 0.012, 16, p * 0.062 + 0.03, ry + 0.10, rZ, 0, 0, Math.PI * 0.5 - 0.12);
    }
  }

  // Rear physical MEP routing: 3/8" braided hot-water supply line + corrugated grey high-loop anti-siphon drain hose!
  const rearZ = -d * 0.5 - 0.005;
  bTop.addRoutedHookupLine(
    'metal',
    '#dce3ec',
    '#c9a15b',
    [
      [-0.18, 0.10, rearZ + 0.03],
      [-0.22, 0.28, rearZ - 0.025],
      [-0.16, 0.48, rearZ + 0.01],
    ],
    0.008,
    16,
  );
  bTop.addRoutedHookupLine(
    'metal',
    '#64748b',
    '#94a3b8',
    [
      [0.14, 0.10, rearZ + 0.03],
      [0.20, 0.44, rearZ - 0.03],
      [0.18, 0.78, rearZ - 0.025],
      [0.08, 0.62, rearZ + 0.01],
    ],
    0.013,
    20,
  );

  // Front door assembly
  const doorZ = d * 0.5 - 0.02;
  if (kind === 1) {
    // Panel-ready CNC-routed Shaker cabinet door + top edge LED cycle indicator + brass bar handle
    bBase.addRoutedShakerDoor('wood', frontHex, '#1c2b3d', w - 0.012, 0.74, 0.042, 0.068, 0, 0.48, doorZ, 0, 0, 0, false);
    bTop.addCylinder('metal', accentHex, 0.012, 0.012, 0.44, 12, 0, 0.76, doorZ + 0.046, 0, 0, Math.PI * 0.5);
    bTop.addBox('emissive', '#38bdf8', 0.18, 0.008, 0.018, 0.16, 0.854, doorZ);
  } else if (kind === 2) {
    // Half-lowered tilted inspection door (`42 deg`) showcasing racks & dual spray arms
    bTop.addChamferBox('metal', '#cfd6de', w - 0.012, 0.72, 0.044, 0.008, 0, 0.25, doorZ + 0.18, 0.68, 0, 0);
    bTop.addBox('emissive', '#34d399', 0.22, 0.010, 0.018, 0, 0.52, doorZ + 0.39, 0.68, 0, 0);
  } else {
    // Flush chamfered stainless door with recessed pocket pull aperture & top-edge capacitive LED bar
    const pocketDoor = makeFrontAperturePanelShape(
      w - 0.012,
      0.74,
      { kind: 'rect', cx: 0, cy: 0.25, w: 0.36, h: 0.055 },
      0.010,
    );
    bTop.addExtrude('metal', frontHex, pocketDoor, 0.044, 0, 0.48, doorZ, 0, 0, 0, 0.005);
    bBase.addBox('matte', '#181e26', 0.38, 0.068, 0.028, 0, 0.73, doorZ - 0.012);
    bTop.addBox('emissive', '#38bdf8', 0.24, 0.008, 0.020, 0, 0.854, doorZ);
  }

  const sockets: PartSocket[] = [
    makeSocket('dw_drain_supply_plug', 'plumbing_wet_wall', 'plug', '3/8" Hot-Water Supply & 7/8" High-Loop Drain', 'Sink Disposer / Air-Gap Tee', [0, 0.36, -d * 0.5], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('dw_gfci_plug', 'electrical_service_wall', 'plug', 'Dedicated 120V 15A GFCI Dishwasher Circuit', 'NEC 210.8(D) GFCI', [0.16, 0.16, -d * 0.5], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('dw_subfloor_plug', 'subfloor_joist_bay', 'plug', '24" Undercounter Dishwasher Alcove Footprint', '24" Standard Cabinet Bay', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
  ];
  const vrmAnchors: VrmAnchor[] = [
    makeVrmAnchor('interact_point', 'rightHand', 'Dishwasher Top-Control Handle & Rack Pull', [0, 0.78, d * 0.5 + 0.08], [0, Math.PI, 0]),
    makeVrmAnchor('look_target', 'head', '24" Built-In Dishwasher Wash Rack & Spray Arm', [0, 0.52, 0]),
  ];

  bBase.flush(tubGroup, mats, dGeo, 'standalone_dw_base');
  bTop.flush(doorRackGroup, mats, dGeo, 'standalone_dw_top');
  applyOptionalSkuScale(recipe, body, vrmAnchors, sockets, false);

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      doorRackGroup.position.z = explodeM * 0.56;
    },
    false,
  );
}

/**
 * 4. `const_appliance_microwave_v1` — Sensor Convection Microwave Oven (Standalone 1st-Class Library Appliance)
 * - kind = 0: 30" Over-the-Range Sensor Convection Microwave w/ Under-Hood Baffle Filters & Cooktop Task LED
 * - kind = 1: 24" Built-In Undercounter Motorized Drawer Microwave w/ Angled Touch Glass Bezel
 * - kind = 2: Countertop Inverter Stainless Microwave w/ True Viewing Window Aperture & Glass Turntable
 */
export function buildStandaloneMicrowaveAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 8131;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_appliance_microwave_v1';
  const body = new THREE.Group();
  const chassisGroup = new THREE.Group();
  chassisGroup.name = 'microwave_cavity_chassis_tier';
  const frontGroup = new THREE.Group();
  frontGroup.name = 'microwave_door_turntable_tier';
  body.add(chassisGroup, frontGroup);
  root.add(body);

  const bBase = new ConstructionBatcher('roundover');
  const bTop = new ConstructionBatcher('roundover');

  const stainlessHex = recipe.materialParams.baseColor || '#cfd6de';
  const accentHex = recipe.materialParams.accentColor || '#38bdf8';

  const w = kind === 0 ? 0.758 : kind === 1 ? 0.606 : 0.54;
  const h = kind === 0 ? 0.43 : kind === 1 ? 0.40 : 0.32;
  const d = kind === 0 ? 0.40 : kind === 1 ? 0.56 : 0.43;

  // Rubber feet / mounting bracket + chamfered steel outer enclosure + interior cavity & borosilicate glass turntable
  for (const [fx, fz] of [
    [-w * 0.42, -d * 0.38],
    [w * 0.42, -d * 0.38],
    [-w * 0.42, d * 0.38],
    [w * 0.42, d * 0.38],
  ] as const) {
    bBase.addCylinder('matte', '#161a20', 0.018, 0.020, 0.018, 10, fx, 0.009, fz);
  }
  bBase.addChamferBox('matte', '#20262f', w, h - 0.018, d - 0.04, 0.010, 0, 0.018 + (h - 0.018) * 0.5, -0.02);
  bBase.addBox('matte', '#e5ebf2', w - 0.22, h - 0.09, d - 0.12, -0.07, h * 0.5 + 0.005, -0.01);
  bTop.addCylinder('glass', '#d8eef8', Math.min(w, d) * 0.28, Math.min(w, d) * 0.28, 0.010, 22, -0.07, 0.068, -0.01);
  bTop.addBox('emissive', '#fff4d4', 0.14, 0.010, 0.03, -0.07, h - 0.048, -0.02);

  // Rear 120V power cord whip routing (+ top 3.25×10" exhaust damper collar on OTR model)
  bTop.addRoutedHookupLine(
    'metal',
    '#1c2128',
    '#8e98a4',
    [
      [w * 0.28, 0.08, -d * 0.5 + 0.01],
      [w * 0.34, 0.18, -d * 0.5 - 0.025],
      [w * 0.24, 0.26, -d * 0.5 + 0.005],
    ],
    0.007,
    14,
  );
  if (kind === 0) {
    bTop.addChamferBox('metal', '#9aa4b0', 0.25, 0.032, 0.09, 0.004, 0, h + 0.014, -d * 0.5 + 0.09);
    // Twin bottom aluminum mesh grease filters + warm cooktop task LED bar
    for (const bx of [-0.18, 0.18]) {
      bTop.addBox('metal', '#9aa4b0', 0.20, 0.008, 0.15, bx, 0.016, 0.02);
    }
    bTop.addBox('emissive', '#fff3cf', 0.26, 0.008, 0.035, 0, 0.016, -0.08);
  }

  const frontZ = d * 0.5 - 0.012;
  if (kind === 1) {
    // 24" Undercounter Motorized Drawer Microwave: chamfered stainless drawer face + 45° angled touch glass top rail
    bTop.addChamferBox('metal', stainlessHex, w - 0.008, h * 0.72, 0.042, 0.008, 0, 0.02 + h * 0.36, frontZ);
    bTop.addBox('glass', '#11161d', w * 0.62, h * 0.36, 0.010, 0, 0.02 + h * 0.36, frontZ + 0.022);
    bTop.addChamferBox('metal', '#222933', w - 0.008, h * 0.20, 0.052, 0.006, 0, h * 0.87, frontZ + 0.006, -0.34, 0, 0);
    bTop.addBox('emissive', accentHex, 0.14, 0.024, 0.008, 0, h * 0.88, frontZ + 0.034, -0.34, 0, 0);
    bTop.addCylinder('metal', stainlessHex, 0.010, 0.010, w * 0.74, 12, 0, h * 0.64, frontZ + 0.048, 0, 0, Math.PI * 0.5);
  } else {
    // True `CW` `shape.holes` viewing window door on left + capacitive glass keypad & OLED timer on right
    const doorW = w * 0.73;
    const padW = w * 0.25;
    const winDoor = makeFrontAperturePanelShape(
      doorW,
      h - 0.036,
      { kind: 'rect', cx: 0, cy: 0, w: doorW - 0.12, h: h - 0.13 },
      0.009,
    );
    bTop.addExtrude('metal', stainlessHex, winDoor, 0.036, -w * 0.5 + doorW * 0.5 + 0.004, h * 0.5 + 0.006, frontZ, 0, 0, 0, 0.004);
    bTop.addBox('glass', '#18222e', doorW - 0.11, h - 0.12, 0.010, -w * 0.5 + doorW * 0.5 + 0.004, h * 0.5 + 0.006, frontZ + 0.004);
    bTop.addCylinder('metal', stainlessHex, 0.011, 0.011, h * 0.66, 12, -w * 0.5 + doorW - 0.035, h * 0.5 + 0.006, frontZ + 0.042);

    // Right control bezel + crisp cyan digital timer readout + rotary quick-dial
    const padX = w * 0.5 - padW * 0.5 - 0.004;
    bTop.addChamferBox('metal', '#1a2028', padW, h - 0.036, 0.036, 0.007, padX, h * 0.5 + 0.006, frontZ);
    bTop.addBox('emissive', accentHex, padW * 0.68, 0.032, 0.008, padX, h * 0.76, frontZ + 0.018);
    bTop.addCylinder('metal', stainlessHex, 0.020, 0.020, 0.018, 14, padX, h * 0.30, frontZ + 0.022, Math.PI * 0.5, 0, 0);
  }

  const sockets: PartSocket[] = [
    makeSocket('mw_ac_plug', 'electrical_service_wall', 'plug', 'Dedicated 120V 20A Microwave Branch Circuit', 'NEMA 5-20R', [w * 0.24, h * 0.5, -d * 0.5], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('mw_mount_plug', 'wall_framing_plate', 'plug', 'Upper Cabinet / Countertop Microwave Mount', '30" OTR / 24" Base Alcove', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
  ];
  const vrmAnchors: VrmAnchor[] = [
    makeVrmAnchor('interact_point', 'rightHand', 'Microwave Door Pull & Sensor Touchpad', [w * 0.18, h * 0.52, d * 0.5 + 0.06], [0, Math.PI, 0]),
    makeVrmAnchor('look_target', 'head', 'Convection Microwave Viewing Window & Turntable', [-0.04, h * 0.52, 0]),
  ];

  bBase.flush(chassisGroup, mats, dGeo, 'standalone_mw_base');
  bTop.flush(frontGroup, mats, dGeo, 'standalone_mw_front');
  applyOptionalSkuScale(recipe, body, vrmAnchors, sockets, false);

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      frontGroup.position.z = explodeM * 0.48;
    },
    false,
  );
}

/**
 * 5. `const_appliance_wine_cooler_v1` — 24" Dual-Zone Glass Wine & Beverage Cooler (Standalone 1st-Class Library Appliance)
 * - kind = 0: 24" Undercounter Stainless Low-E Glass Wine Cellar w/ CNC-Routed Beechwood Bottle Cradles & Amber LED
 * - kind = 1: 24" Matte-Obsidian Glass Beverage Center w/ Tempered Cantilever Shelves & Craft Cans
 * - kind = 2: 24" French-Door Dual-Zone Wine & Craft Chiller w/ Panel-Ready Chamfered Walnut Frame
 */
export function buildStandaloneWineCoolerAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 8141;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_appliance_wine_cooler_v1';
  const body = new THREE.Group();
  const cabinetGroup = new THREE.Group();
  cabinetGroup.name = 'wine_cabinet_cradles_tier';
  const glassDoorGroup = new THREE.Group();
  glassDoorGroup.name = 'wine_low_e_door_tier';
  body.add(cabinetGroup, glassDoorGroup);
  root.add(body);

  const bBase = new ConstructionBatcher('roundover');
  const bTop = new ConstructionBatcher('roundover');

  const w = 0.605;
  const h = 0.86;
  const d = 0.59;
  const frameHex = recipe.materialParams.baseColor || (kind === 1 ? '#1c2128' : kind === 2 ? '#68442b' : '#cfd6de');
  const accentHex = recipe.materialParams.accentColor || '#c9a15b';
  const beechHex = '#c99b66';

  // Louvered front-venting plinth (essential for zero-clearance built-in undercounter installation!) + chamfered cabinet
  bTop.addChamferBox('metal', '#1a2027', w - 0.015, 0.095, d - 0.04, 0.006, 0, 0.0475, -0.01);
  bBase.addChamferBox('matte', '#161b22', w, h - 0.095, d - 0.06, 0.010, 0, 0.095 + (h - 0.095) * 0.5, -0.03);
  // Warm amber gallery LED strip + dual-zone digital temp divider bar (`41°F / 55°F`)
  bTop.addBox('emissive', kind === 1 ? '#bae6fd' : '#fcd34d', w - 0.12, 0.012, 0.024, 0, h - 0.055, 0.06);
  bTop.addBox('emissive', '#38bdf8', 0.14, 0.018, 0.012, 0, 0.49, 0.08);

  // 4 glide-out shelves: CNC-routed scalloped beechwood wine cradles + Bordeaux bottles (kind 0/2) or glass + cans (kind 1)
  for (let s = 0; s < 4; s++) {
    const sy = 0.20 + s * 0.165;
    if (kind === 1 && s >= 2) {
      bTop.addBox('glass', '#d8eef8', w - 0.11, 0.010, d - 0.16, 0, sy, -0.01);
      bTop.addChamferBox('metal', '#cbd5e1', w - 0.10, 0.018, 0.020, 0.003, 0, sy, d * 0.5 - 0.11);
      for (let c = -2; c <= 2; c++) {
        const canCol = (c + s) % 2 === 0 ? accentHex : '#38bdf8';
        bTop.addCylinder('metal', canCol, 0.031, 0.031, 0.115, 12, c * 0.092, sy + 0.064, 0.02);
      }
    } else {
      // Chamfered beechwood front fascia rail + wine bottles resting horizontally with gold foil necks facing +Z
      bBase.addChamferBox('wood', beechHex, w - 0.10, 0.024, 0.032, 0.004, 0, sy, d * 0.5 - 0.11);
      bBase.addBox('wood', '#ae814f', w - 0.12, 0.014, d - 0.18, 0, sy - 0.004, -0.02);
      const bottleCount = kind === 2 ? 4 : 5;
      for (let b = 0; b < bottleCount; b++) {
        const bx = -((bottleCount - 1) * 0.5) * (kind === 2 ? 0.115 : 0.092) + b * (kind === 2 ? 0.115 : 0.092);
        if (kind === 2 && Math.abs(bx) < 0.03) continue;
        const glassTint = (s + b) % 2 === 0 ? '#1f3a24' : '#3b1d26';
        bBase.addCylinder('matte', glassTint, 0.036, 0.036, 0.20, 12, bx, sy + 0.040, -0.05, Math.PI * 0.5, 0, 0);
        bTop.addCylinder('metal', accentHex, 0.014, 0.016, 0.085, 10, bx, sy + 0.040, 0.085, Math.PI * 0.5, 0, 0);
      }
    }
  }

  // Rear 120V power cord routing
  bTop.addRoutedHookupLine(
    'metal',
    '#1c2128',
    '#8e98a4',
    [
      [0.18, 0.12, -d * 0.5 + 0.01],
      [0.23, 0.28, -d * 0.5 - 0.025],
      [0.16, 0.42, -d * 0.5 + 0.01],
    ],
    0.0075,
    14,
  );

  // True `CW` `shape.holes` UV-shielded Low-E glass door(s)
  const doorZ = d * 0.5 - 0.022;
  if (kind === 2) {
    // Twin French-door chamfered walnut & Low-E glass wine doors
    for (const side of [-1, 1] as const) {
      const dw = w * 0.488;
      const fShape = makeFrontAperturePanelShape(dw, 0.74, { kind: 'rect', cx: 0, cy: 0, w: dw - 0.10, h: 0.60 }, 0.008);
      bBase.addExtrude('wood', frameHex, fShape, 0.038, side * (w * 0.25), 0.48, doorZ, 0, 0, 0, 0.005);
      bTop.addBox('glass', '#bae6fd', dw - 0.09, 0.61, 0.012, side * (w * 0.25), 0.48, doorZ);
      bTop.addCylinder('metal', accentHex, 0.010, 0.010, 0.46, 12, side * 0.038, 0.48, doorZ + 0.044);
    }
  } else {
    const fShape = makeFrontAperturePanelShape(w - 0.012, 0.74, { kind: 'rect', cx: 0, cy: 0, w: w - 0.14, h: 0.60 }, 0.010);
    bTop.addExtrude('metal', frameHex, fShape, 0.040, 0, 0.48, doorZ, 0, 0, 0, 0.005);
    bTop.addBox('glass', '#bae6fd', w - 0.13, 0.61, 0.012, 0, 0.48, doorZ);
    bTop.addCylinder('metal', accentHex, 0.012, 0.012, 0.54, 12, w * 0.5 - 0.055, 0.48, doorZ + 0.046);
  }

  const sockets: PartSocket[] = [
    makeSocket('wine_ac_plug', 'electrical_service_wall', 'plug', '120V 15A Beverage Center Receptacle', 'NEMA 5-15R', [0.16, 0.26, -d * 0.5], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('wine_subfloor_plug', 'subfloor_joist_bay', 'plug', '24" Undercounter Wine Cellar Alcove', 'Zero-Clearance Front-Vent Base', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
  ];
  const vrmAnchors: VrmAnchor[] = [
    makeVrmAnchor('interact_point', 'rightHand', 'Wine Cellar Tubular Pull & Beechwood Cradle', [0.22, 0.54, d * 0.5 + 0.08], [0, Math.PI, 0]),
    makeVrmAnchor('look_target', 'head', 'Dual-Zone Illuminated Wine Bottle Collection', [0, 0.48, 0]),
  ];

  bBase.flush(cabinetGroup, mats, dGeo, 'standalone_wine_base');
  bTop.flush(glassDoorGroup, mats, dGeo, 'standalone_wine_door');
  applyOptionalSkuScale(recipe, body, vrmAnchors, sockets, false);

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      glassDoorGroup.position.z = explodeM * 0.54;
    },
    false,
  );
}

/**
 * 6. `const_house_bed_suite_v1` — Routed Platform King/Queen Bed, Nightstands & Kids Twin Bunk Bed
 * Exposes an ergonomic VRM 1.0 `sit_bone` at `y = 0.46–0.47m` facing `+Z` at the unobstructed front edge.
 * - kind = 0: King CNC-Routed Walnut Headboard Platform Bed, Plush Mattress & Twin Ogee-Top Nightstands w/ Brass Sconces
 * - kind = 1: Queen Routed White-Oak Four-Poster Canopy Bed w/ Chamfered Posts & Upholstered Linen Headboard
 * - kind = 2: Kids Solid-Pine Twin-Over-Twin Bunk Bed w/ Chamfered Posts, Safety Guardrails & Side Climbing Ladder
 */
export function buildHouseBedSuiteAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 8151;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_bed_suite_v1';
  const body = new THREE.Group();
  const frameGroup = new THREE.Group();
  frameGroup.name = 'bed_routed_timber_frame_tier';
  const beddingGroup = new THREE.Group();
  beddingGroup.name = 'bed_mattress_linen_hardware_tier';
  body.add(frameGroup, beddingGroup);
  root.add(body);

  const bFrame = new ConstructionBatcher(); // 'wood', 'masonry'
  const bBed = new ConstructionBatcher(); // 'matte', 'metal', 'emissive', 'glass'

  const woodHex = recipe.materialParams.baseColor || (kind === 0 ? '#69452c' : kind === 1 ? '#b98b58' : '#c89b62');
  const brassHex = recipe.materialParams.accentColor || '#c9a15b';
  const linenHex = '#ebe6dc';

  const sockets: PartSocket[] = [];
  const vrmAnchors: VrmAnchor[] = [];

  if (kind === 0) {
    // Grounded wool bedroom rug (`2.84m × 2.26m × 0.016m`)
    bFrame.addBox('masonry', '#d2cabe', 2.84, 0.016, 2.26, 0, 0.008, 0.04);

    // King platform frame (`1.98m × 2.08m`) with chamfered walnut rails & floating plinth setback
    bFrame.addBox('wood', '#4a2f1d', 1.72, 0.14, 1.84, 0, 0.086, 0.04);
    bFrame.addChamferBox('wood', woodHex, 1.98, 0.16, 2.08, 0.016, 0, 0.23, 0.04);

    // Wide architectural headboard (`2.86m wide × 1.18m high`) with 3 CNC-routed raised-panel walnut bays + ogee crown cap
    const hbZ = -0.98;
    bFrame.addChamferBox('wood', woodHex, 2.86, 1.14, 0.065, 0.014, 0, 0.586, hbZ);
    bFrame.addRoutedCrownMolding('wood', woodHex, 2.92, 0.055, 0.042, 0, 1.18, hbZ + 0.012);
    for (const px of [-0.92, 0, 0.92]) {
      bFrame.addRoutedShakerDoor('wood', woodHex, '#543621', 0.86, 0.78, 0.036, 0.075, px, 0.68, hbZ + 0.036, 0, 0, 0, true);
    }

    // Plush King euro-top mattress (`top at exact y = 0.47m`), folded quilt throw, and 4 pillows
    bBed.addBevelBox('matte', '#f6f4ef', 1.90, 0.21, 1.98, 0.032, 0, 0.365, 0.05);
    bBed.addBevelBox('matte', '#5c6b73', 1.93, 0.042, 0.72, 0.016, 0, 0.472, 0.62);
    for (const px of [-0.64, -0.22, 0.22, 0.64]) {
      bBed.addBevelBox('matte', linenHex, 0.40, 0.13, 0.26, 0.032, px, 0.535, -0.74, 0.24, 0, 0);
    }

    // Twin Flanking Floating Nightstands (`x = ±1.22, z = -0.72`) with CNC-routed Shaker drawer, Calacatta Ogee slab top & warm brass reading sconce
    for (const side of [-1, 1] as const) {
      const nx = side * 1.22;
      const nz = -0.74;
      bFrame.addChamferBox('wood', woodHex, 0.46, 0.46, 0.40, 0.010, nx, 0.246, nz);
      bFrame.addRoutedShakerDoor('wood', woodHex, '#523520', 0.41, 0.20, 0.024, 0.042, nx, 0.34, nz + 0.205);
      bFrame.addRoutedOgeeSlab('masonry', '#f3f0e8', 0.50, 0.032, 0.44, 0.010, nx, 0.492, nz);
      bBed.addCylinder('metal', brassHex, 0.008, 0.008, 0.14, 10, nx, 0.34, nz + 0.23, 0, 0, Math.PI * 0.5);
      // Warm milk-glass bedside lamp on ogee nightstand top
      bBed.addCylinder('metal', brassHex, 0.055, 0.065, 0.022, 14, nx, 0.519, nz - 0.04);
      bBed.addCylinder('metal', brassHex, 0.010, 0.010, 0.14, 10, nx, 0.59, nz - 0.04);
      bBed.addSphere('emissive', '#fff1c9', 0.072, 14, 12, nx, 0.69, nz - 0.04);
    }

    vrmAnchors.push(
      makeVrmAnchor('sit_bone', 'hips', 'King Platform Bed Front Edge Seat', [0, 0.47, 0.86], [0, 0, 0]),
      makeVrmAnchor('hand_grip_l', 'leftHand', 'King Mattress Left Edge Support', [-0.36, 0.48, 0.84]),
      makeVrmAnchor('hand_grip_r', 'rightHand', 'King Mattress Right Edge Support', [0.36, 0.48, 0.84]),
      makeVrmAnchor('foot_rest_l', 'leftFoot', 'Bedroom Rug Left Foot', [-0.18, 0.02, 1.24]),
      makeVrmAnchor('foot_rest_r', 'rightFoot', 'Bedroom Rug Right Foot', [0.18, 0.02, 1.24]),
      makeVrmAnchor('look_target', 'head', 'Primary Bedroom Sightline', [0, 1.15, 1.85]),
    );
  } else if (kind === 1) {
    // Queen Routed White-Oak Four-Poster Canopy Bed (`1.68m × 2.08m × 2.06m`) — front posts at `x = ±0.81` leave center `+Z` legroom wide open!
    const bw = 1.66;
    const bd = 2.06;
    const postH = 2.04;
    for (const sx of [-bw * 0.5 + 0.04, bw * 0.5 - 0.04]) {
      for (const sz of [-bd * 0.5 + 0.04, bd * 0.5 - 0.04]) {
        bFrame.addChamferBox('wood', woodHex, 0.076, postH, 0.076, 0.012, sx, postH * 0.5, sz);
        bBed.addChamferBox('metal', brassHex, 0.082, 0.055, 0.082, 0.008, sx, 0.028, sz);
      }
    }
    // Chamfered canopy top perimeter tie rails + low platform side/front rails (`y = 0.24m`, well below `0.47m` mattress top!)
    bFrame.addChamferBox('wood', woodHex, bw, 0.058, 0.058, 0.009, 0, postH - 0.03, -bd * 0.5 + 0.04);
    bFrame.addChamferBox('wood', woodHex, bw, 0.058, 0.058, 0.009, 0, postH - 0.03, bd * 0.5 - 0.04);
    bFrame.addChamferBox('wood', woodHex, 0.058, 0.058, bd, 0.009, -bw * 0.5 + 0.04, postH - 0.03, 0);
    bFrame.addChamferBox('wood', woodHex, 0.058, 0.058, bd, 0.009, bw * 0.5 - 0.04, postH - 0.03, 0);

    bFrame.addChamferBox('wood', woodHex, bw - 0.04, 0.15, bd - 0.04, 0.012, 0, 0.23, 0);
    // Routed Shaker oak headboard frame w/ tufted oatmeal bouclé cushion insert
    bFrame.addRoutedShakerDoor('wood', woodHex, '#9d7244', bw - 0.12, 0.72, 0.048, 0.08, 0, 0.78, -bd * 0.5 + 0.05, 0, 0, 0, false);
    bBed.addBevelBox('matte', '#ded8cc', bw - 0.30, 0.54, 0.055, 0.018, 0, 0.78, -bd * 0.5 + 0.075);

    // Plush Queen mattress (`top at exact y = 0.47m`) + linen duvet & 2 Euro pillows
    bBed.addBevelBox('matte', '#f8f6f1', bw - 0.12, 0.21, bd - 0.14, 0.030, 0, 0.365, 0.02);
    bBed.addBevelBox('matte', '#c9b99f', bw - 0.10, 0.038, 0.66, 0.014, 0, 0.472, 0.58);
    for (const px of [-0.38, 0.38]) {
      bBed.addBevelBox('matte', linenHex, 0.56, 0.14, 0.28, 0.032, px, 0.54, -0.72, 0.22, 0, 0);
    }

    vrmAnchors.push(
      makeVrmAnchor('sit_bone', 'hips', 'Queen Canopy Bed Front Edge Seat', [0, 0.47, 0.84], [0, 0, 0]),
      makeVrmAnchor('hand_grip_l', 'leftHand', 'Queen Mattress Left Support', [-0.34, 0.48, 0.82]),
      makeVrmAnchor('hand_grip_r', 'rightHand', 'Queen Mattress Right Support', [0.34, 0.48, 0.82]),
      makeVrmAnchor('foot_rest_l', 'leftFoot', 'Floor Left Footrest', [-0.18, 0.0, 1.22]),
      makeVrmAnchor('foot_rest_r', 'rightFoot', 'Floor Right Footrest', [0.18, 0.0, 1.22]),
      makeVrmAnchor('look_target', 'head', 'Canopy Bed Forward Sightline', [0, 1.15, 1.80]),
    );
  } else {
    // Kids Solid-Pine Twin-Over-Twin Bunk Bed (`1.98m wide along X × 1.06m deep along Z × 1.76m high`)
    // Lower bunk front `+Z` center (`x = -0.18, y = 0.45m, z = +0.42m`) is completely open (`upper bunk deck sits at y = 1.34m`), ladder on far right `x = +0.68m`!
    const bw = 1.98;
    const bd = 1.06;
    const bh = 1.76;
    for (const sx of [-bw * 0.5 + 0.045, bw * 0.5 - 0.045]) {
      for (const sz of [-bd * 0.5 + 0.045, bd * 0.5 - 0.045]) {
        bFrame.addChamferBox('wood', woodHex, 0.082, bh, 0.082, 0.012, sx, bh * 0.5, sz);
      }
    }
    // Routed Shaker solid-pine end headboards/footboards (`x = ±0.945`)
    for (const side of [-1, 1] as const) {
      for (const by of [0.52, 1.44]) {
        bFrame.addRoutedShakerDoor('wood', woodHex, '#b3854f', bd - 0.14, 0.42, 0.036, 0.058, side * (bw * 0.5 - 0.045), by, 0, 0, Math.PI * 0.5, 0, false);
      }
    }
    // Lower bunk frame (`deck y = 0.27m`, mattress top `y = 0.45m`) + Under-bed twin routed storage drawers (`y = 0.13m`)
    bFrame.addChamferBox('wood', woodHex, bw - 0.10, 0.10, bd - 0.06, 0.008, 0, 0.25, 0);
    for (const dx of [-0.46, 0.46]) {
      bFrame.addRoutedShakerDoor('wood', woodHex, '#b0834d', 0.86, 0.18, 0.026, 0.042, dx, 0.11, bd * 0.5 - 0.04);
      bBed.addCylinder('metal', brassHex, 0.008, 0.008, 0.14, 10, dx, 0.11, bd * 0.5 - 0.015, 0, 0, Math.PI * 0.5);
    }
    bBed.addBevelBox('matte', '#f3f5f8', bw - 0.18, 0.16, bd - 0.16, 0.024, 0, 0.37, 0);
    bBed.addBevelBox('matte', '#3b82f6', 0.62, 0.032, bd - 0.14, 0.012, 0.52, 0.455, 0);
    bBed.addBevelBox('matte', linenHex, 0.34, 0.11, 0.56, 0.026, -0.70, 0.50, 0);

    // Upper bunk frame (`deck y = 1.32m`, mattress top `y = 1.48m`) + full rear & partial front safety guardrails + right-end ladder (`x = +0.68`)
    bFrame.addChamferBox('wood', woodHex, bw - 0.10, 0.10, bd - 0.06, 0.008, 0, 1.30, 0);
    bBed.addBevelBox('matte', '#f3f5f8', bw - 0.18, 0.15, bd - 0.16, 0.022, 0, 1.41, 0);
    bBed.addBevelBox('matte', '#10b981', 0.62, 0.030, bd - 0.14, 0.012, 0.52, 1.49, 0);
    bBed.addBevelBox('matte', linenHex, 0.34, 0.11, 0.56, 0.026, -0.70, 1.53, 0);
    bFrame.addChamferBox('wood', woodHex, bw - 0.14, 0.048, 0.036, 0.006, 0, 1.66, -bd * 0.5 + 0.045);
    bFrame.addChamferBox('wood', woodHex, 1.24, 0.048, 0.036, 0.006, -0.28, 1.66, bd * 0.5 - 0.045);
    bFrame.addChamferBox('wood', woodHex, 1.24, 0.044, 0.036, 0.006, -0.28, 1.52, bd * 0.5 - 0.045);

    // Right-side chamfered climbing ladder (`x = +0.66`, clear of `-0.22` lower bunk seat!)
    for (const lx of [0.48, 0.82]) {
      bFrame.addChamferBox('wood', woodHex, 0.044, 1.48, 0.048, 0.006, lx, 0.86, bd * 0.5 + 0.018);
    }
    for (let r = 0; r < 4; r++) {
      bFrame.addChamferBox('wood', woodHex, 0.32, 0.034, 0.052, 0.005, 0.65, 0.42 + r * 0.31, bd * 0.5 + 0.018);
    }

    vrmAnchors.push(
      makeVrmAnchor('sit_bone', 'hips', 'Lower Twin Bunk Front Seat', [-0.22, 0.45, 0.40], [0, 0, 0]),
      makeVrmAnchor('hand_grip_l', 'leftHand', 'Lower Bunk Left Mattress Support', [-0.52, 0.46, 0.38]),
      makeVrmAnchor('hand_grip_r', 'rightHand', 'Lower Bunk Right Mattress Support', [0.08, 0.46, 0.38]),
      makeVrmAnchor('foot_rest_l', 'leftFoot', 'Floor Left Footrest', [-0.36, 0.0, 0.78]),
      makeVrmAnchor('foot_rest_r', 'rightFoot', 'Floor Right Footrest', [-0.08, 0.0, 0.78]),
      makeVrmAnchor('look_target', 'head', 'Bunk Room Forward Sightline', [-0.22, 1.12, 1.45]),
    );
  }

  sockets.push(
    makeSocket('bed_subfloor_plug', 'subfloor_joist_bay', 'plug', 'Bedroom Suite Subfloor Bearing Footprint', 'Hardwood / Carpeted Joist Bay', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
    makeSocket('bed_headboard_wall_plug', 'wall_framing_plate', 'plug', 'Headboard Wall Backing & Sconce Whip', 'Interior Bedroom Partition Studs', [0, 0.65, kind === 2 ? -0.52 : -1.02], [0, 0, -1], 'const_house_kit_v1'),
  );

  bFrame.flush(frameGroup, mats, dGeo, 'house_bed_frame');
  bBed.flush(beddingGroup, mats, dGeo, 'house_bed_linen');
  applyOptionalSkuScale(recipe, body, vrmAnchors, sockets, true);

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      beddingGroup.position.y = explodeM * 0.56;
    },
    false,
  );
}

/**
 * 7. `const_house_dresser_wardrobe_v1` — Routed Ogee-Crown Wardrobe Armoire, 6-Drawer Dresser & Mudroom Hall-Tree
 * - kind = 0: 76" Tall CNC-Routed Raised-Panel Shaker Wardrobe Armoire w/ Ogee Crown Molding & Stepped Baseboard Plinth
 * - kind = 1: 64" 6-Drawer Walnut Bedroom Dresser w/ Routed Ogee Top Slab & Chamfered Arch Vanity Mirror
 * - kind = 2: Entryway / Pantry Mudroom Hall-Tree Coat Cubbies, Brass Coat Hooks & White-Oak Boot Bench
 */
export function buildHouseDresserWardrobeAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 8161;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_dresser_wardrobe_v1';
  const body = new THREE.Group();
  const caseGroup = new THREE.Group();
  caseGroup.name = 'wardrobe_millwork_carcass_tier';
  const frontsGroup = new THREE.Group();
  frontsGroup.name = 'wardrobe_routed_doors_hardware_tier';
  body.add(caseGroup, frontsGroup);
  root.add(body);

  const bCase = new ConstructionBatcher(); // 'wood', 'masonry'
  const bFront = new ConstructionBatcher(); // 'matte', 'metal', 'glass', 'emissive'

  const woodHex = recipe.materialParams.baseColor || (kind === 1 ? '#6a452c' : kind === 2 ? '#e9e5dc' : '#f1ede4');
  const panelHex = kind === 1 ? '#533520' : '#ded9cd';
  const brassHex = recipe.materialParams.accentColor || '#c9a15b';
  const oakHex = '#b88855';

  if (kind === 0) {
    // 76" (`1.94m`) CNC-Routed Shaker Wardrobe Armoire (`1.16m × 1.94m × 0.58m`)
    const w = 1.12;
    const d = 0.56;
    // Stepped ogee baseboard plinth (`invertForBaseboard = true`) + chamfered carcass + classical ogee crown cornice
    bCase.addBox('wood', woodHex, w, 0.10, d, 0, 0.05, 0);
    bCase.addRoutedCrownMolding('wood', woodHex, w + 0.05, 0.095, 0.028, 0, 0.048, d * 0.5 + 0.008, 0, true);
    bCase.addChamferBox('wood', woodHex, w, 1.72, d - 0.04, 0.012, 0, 0.96, -0.02);
    bCase.addRoutedCrownMolding('wood', woodHex, w + 0.09, 0.088, 0.056, 0, 1.864, d * 0.5 + 0.014, 0, false);
    bCase.addRoutedOgeeSlab('wood', woodHex, w + 0.10, 0.032, d + 0.06, 0.010, 0, 1.92, 0);

    // Interior brass garment hanging rod & folded sweaters visible on explodeM
    bFront.addCylinder('metal', brassHex, 0.014, 0.014, w - 0.12, 12, 0, 1.56, -0.02, 0, 0, Math.PI * 0.5);
    for (let h = -2; h <= 2; h++) {
      bFront.addBevelBox('matte', h % 2 === 0 ? '#334155' : '#94a3b8', 0.055, 0.58, 0.36, 0.012, h * 0.17, 1.20, -0.02);
    }

    // Twin tall CNC-routed raised-panel Shaker doors + 2 lower blanket drawers
    const fz = d * 0.5 - 0.012;
    for (const dx of [-0.27, 0.27]) {
      bCase.addRoutedShakerDoor('wood', woodHex, panelHex, 0.52, 1.18, 0.036, 0.068, dx, 1.22, fz, 0, 0, 0, true);
      bFront.addCylinder('metal', brassHex, 0.009, 0.009, 0.22, 10, dx < 0 ? -0.048 : 0.048, 1.18, fz + 0.036);
    }
    for (const dy of [0.24, 0.47]) {
      bCase.addRoutedShakerDoor('wood', woodHex, panelHex, 1.06, 0.21, 0.034, 0.048, 0, dy, fz, 0, 0, 0, false);
      for (const px of [-0.28, 0.28]) {
        bFront.addCylinder('metal', brassHex, 0.009, 0.009, 0.16, 10, px, dy, fz + 0.034, 0, 0, Math.PI * 0.5);
      }
    }
  } else if (kind === 1) {
    // 64" (`1.62m`) 6-Drawer Walnut Bedroom Dresser w/ Ogee Top Slab & Chamfered Brass Arch Mirror
    const w = 1.60;
    const d = 0.50;
    for (const [lx, lz] of [
      [-w * 0.45, -d * 0.38],
      [w * 0.45, -d * 0.38],
      [-w * 0.45, d * 0.38],
      [w * 0.45, d * 0.38],
    ] as const) {
      bCase.addChamferBox('wood', woodHex, 0.055, 0.12, 0.055, 0.008, lx, 0.06, lz);
      bFront.addCylinder('metal', brassHex, 0.022, 0.018, 0.035, 10, lx, 0.018, lz);
    }
    bCase.addChamferBox('wood', woodHex, w - 0.04, 0.72, d - 0.04, 0.012, 0, 0.48, -0.01);
    bCase.addRoutedOgeeSlab('wood', woodHex, w + 0.04, 0.038, d + 0.04, 0.012, 0, 0.859, 0);

    // 2 columns × 3 rows of CNC-routed Shaker walnut drawers + chamfered brass bar pulls
    const fz = d * 0.5 - 0.01;
    for (const cx of [-0.38, 0.38]) {
      for (let r = 0; r < 3; r++) {
        const ry = 0.24 + r * 0.23;
        bCase.addRoutedShakerDoor('wood', woodHex, panelHex, 0.73, 0.21, 0.030, 0.046, cx, ry, fz, 0, 0, 0, false);
        bFront.addChamferBox('metal', brassHex, 0.18, 0.016, 0.030, 0.003, cx, ry, fz + 0.026);
      }
    }
    // Mounted Chamfered Brass Arch Vanity Mirror + ceramic jewelry tray on ogee top
    bFront.addChamferBox('metal', brassHex, 0.86, 0.78, 0.032, 0.016, 0, 1.28, -d * 0.5 + 0.04);
    bFront.addBox('glass', '#dbeafe', 0.80, 0.72, 0.012, 0, 1.28, -d * 0.5 + 0.056);
    bFront.addBevelBox('matte', '#f3efe6', 0.26, 0.022, 0.16, 0.005, -0.46, 0.888, 0.04);
  } else {
    // Mudroom Hall-Tree Coat Cubbies, Ogee Crown Cornice, Chamfered Beadboard Back, Brass Coat Hooks & White-Oak Boot Bench (`1.38m × 1.92m × 0.52m`)
    const w = 1.38;
    const d = 0.50;
    // Lower shoe-cubby base + CNC-routed white-oak ogee boot bench seat (`y = 0.46m`)
    bCase.addChamferBox('wood', woodHex, w, 0.43, d, 0.010, 0, 0.215, 0);
    for (const cx of [-0.43, 0, 0.43]) {
      bCase.addRoutedShakerDoor('wood', woodHex, panelHex, 0.40, 0.30, 0.026, 0.044, cx, 0.22, d * 0.5 - 0.005);
      bFront.addChamferBox('metal', brassHex, 0.12, 0.014, 0.026, 0.003, cx, 0.32, d * 0.5 + 0.016);
    }
    bCase.addRoutedOgeeSlab('wood', oakHex, w + 0.04, 0.040, d + 0.04, 0.011, 0, 0.45, 0.01);

    // Tall routed back wainscot wall + cheek pilasters + top storage cubbies + ogee crown molding
    bCase.addChamferBox('wood', woodHex, w, 1.38, 0.045, 0.008, 0, 1.16, -d * 0.5 + 0.025);
    for (let s = -2; s <= 2; s++) {
      bCase.addRoutedShakerDoor('wood', woodHex, panelHex, 0.24, 0.92, 0.022, 0.032, s * 0.255, 0.98, -d * 0.5 + 0.055);
      bFront.addChamferBox('metal', brassHex, 0.020, 0.075, 0.048, 0.004, s * 0.255, 1.24, -d * 0.5 + 0.082);
    }
    for (const sx of [-w * 0.5 + 0.025, w * 0.5 - 0.025]) {
      bCase.addChamferBox('wood', woodHex, 0.048, 1.38, 0.32, 0.008, sx, 1.16, -d * 0.5 + 0.16);
    }
    bCase.addChamferBox('wood', woodHex, w, 0.032, 0.34, 0.006, 0, 1.52, -d * 0.5 + 0.17);
    bCase.addRoutedCrownMolding('wood', woodHex, w + 0.08, 0.082, 0.052, 0, 1.87, -d * 0.5 + 0.34);
    bCase.addRoutedOgeeSlab('wood', woodHex, w + 0.09, 0.030, 0.38, 0.009, 0, 1.92, -d * 0.5 + 0.19);
    // Woven rattan storage baskets in upper cubbies
    for (const bx of [-0.42, 0, 0.42]) {
      bCase.addChamferBox('wood', '#a47746', 0.34, 0.22, 0.28, 0.010, bx, 1.65, -d * 0.5 + 0.18);
    }
  }

  const sockets: PartSocket[] = [
    makeSocket('wardrobe_wall_anchor_plug', 'wall_framing_plate', 'plug', 'Anti-Tip Stud Wall Restraint Strap', 'ASTM F2057 Tip-Over Anchor', [0, 1.35, -0.26], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('wardrobe_subfloor_plug', 'subfloor_joist_bay', 'plug', 'Casegood Plinth Subfloor Footprint', 'Finished Floor Bearing', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
  ];
  const vrmAnchors: VrmAnchor[] = [
    makeVrmAnchor('interact_point', 'rightHand', 'Wardrobe / Dresser Brass Pull Handle', [0, 0.86, 0.34], [0, Math.PI, 0]),
    makeVrmAnchor('look_target', 'head', 'CNC-Routed Millwork Casegood & Ogee Crown', [0, 1.18, 0]),
  ];

  bCase.flush(caseGroup, mats, dGeo, 'house_wardrobe_case');
  bFront.flush(frontsGroup, mats, dGeo, 'house_wardrobe_fronts');
  applyOptionalSkuScale(recipe, body, vrmAnchors, sockets, false);

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      frontsGroup.position.z = explodeM * 0.46;
      frontsGroup.position.y = explodeM * 0.16;
    },
    false,
  );
}

/**
 * 8. `const_house_vanity_sink_v1` — Routed Shaker Ogee-Quartz Bathroom Vanity, Undermount Sink & P-Trap Routing
 * - kind = 0: 48" Routed Navy Shaker Bathroom Vanity w/ Calacatta Ogee Quartz Top, True Undermount Sink, Halo Mirror & Supply Routing
 * - kind = 1: 60" Routed White-Oak Double-Bowl Ogee Quartz Vanity w/ Twin Widespread Brass Faucets & Sconces
 * - kind = 2: 32" Open Architectural Brass Console Sink w/ Ogee Carrara Slab, Exposed Chrome P-Trap & Quarter-Turn Angle-Stop Routing
 */
export function buildHouseVanitySinkAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 8171;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_vanity_sink_v1';
  const body = new THREE.Group();
  const cabGroup = new THREE.Group();
  cabGroup.name = 'vanity_routed_millwork_stone_tier';
  const plumbGroup = new THREE.Group();
  plumbGroup.name = 'vanity_faucet_ptrap_mirror_tier';
  body.add(cabGroup, plumbGroup);
  root.add(body);

  const bCab = new ConstructionBatcher('roundover'); // 'wood', 'masonry', 'matte'
  const bPlumb = new ConstructionBatcher('chamfer'); // 'metal', 'glass', 'emissive'

  const cabHex = recipe.materialParams.baseColor || (kind === 0 ? '#24374d' : '#b98b58');
  const brassHex = recipe.materialParams.accentColor || '#c9a15b';
  const stoneHex = '#f2efe9';

  const vw = kind === 0 ? 1.22 : kind === 1 ? 1.54 : 0.84;
  const vd = 0.56;
  const counterY = 0.86;
  const bowlXs = kind === 1 ? [-0.44, 0.44] : [0];

  if (kind === 2) {
    // 32" Open Architectural Brass Console Frame + Lower Towel Shelf + Full Exposed Chrome/Brass P-Trap & Braided Stop-Valve Routing!
    for (const sx of [-vw * 0.44, vw * 0.44]) {
      for (const sz of [-vd * 0.38, vd * 0.40]) {
        bPlumb.addCylinder('metal', brassHex, 0.018, 0.018, counterY - 0.02, 14, sx, (counterY - 0.02) * 0.5, sz);
        bPlumb.addCylinder('metal', brassHex, 0.026, 0.026, 0.024, 14, sx, 0.012, sz);
      }
      bPlumb.addCylinder('metal', brassHex, 0.013, 0.013, vd * 0.78, 12, sx, 0.26, 0.01, Math.PI * 0.5, 0, 0);
      bPlumb.addCylinder('metal', brassHex, 0.013, 0.013, vd * 0.78, 12, sx, 0.76, 0.01, Math.PI * 0.5, 0, 0);
    }
    bPlumb.addCylinder('metal', brassHex, 0.014, 0.014, vw * 0.88, 12, 0, 0.76, vd * 0.40, 0, 0, Math.PI * 0.5);
    bPlumb.addCylinder('metal', brassHex, 0.013, 0.013, vw * 0.88, 12, 0, 0.26, -vd * 0.38, 0, 0, Math.PI * 0.5);
    bPlumb.addCylinder('metal', brassHex, 0.013, 0.013, vw * 0.88, 12, 0, 0.26, vd * 0.40, 0, 0, Math.PI * 0.5);
    // Folded white spa towel on lower brass console rack
    bCab.addBevelBox('matte', '#f8fafc', 0.34, 0.055, 0.28, 0.012, 0.16, 0.295, 0.01);
  } else {
    // Recessed toe-kick + open-top carcass (`shape.holes` for undermount bowls) + CNC-routed Shaker doors & drawers
    bCab.addBox('matte', '#171c23', vw - 0.08, 0.09, vd - 0.10, 0, 0.045, -0.01);
    const carcassShape = makePlanarCutoutSlabShape(
      vw - 0.04,
      vd - 0.03,
      bowlXs.map((bx) => ({ cx: bx, cz: 0.02, w: 0.46, d: 0.33 })),
    );
    bCab.addExtrude('wood', cabHex, carcassShape, counterY - 0.11, 0, 0.09 + (counterY - 0.11) * 0.5, 0, -Math.PI * 0.5, 0, 0);

    const fz = vd * 0.5 - 0.004;
    const panelShade = kind === 0 ? '#19283a' : '#9c7143';
    if (kind === 0) {
      // Left twin Shaker under-sink doors + right 3-drawer Shaker stack
      for (const dx of [-0.43, -0.07]) {
        bCab.addRoutedShakerDoor('wood', cabHex, panelShade, 0.34, 0.68, 0.026, 0.046, dx, 0.46, fz);
        bPlumb.addCylinder('metal', brassHex, 0.008, 0.008, 0.14, 10, dx < -0.25 ? -0.29 : -0.21, 0.64, fz + 0.026);
      }
      for (let r = 0; r < 3; r++) {
        const ry = 0.22 + r * 0.235;
        bCab.addRoutedShakerDoor('wood', cabHex, panelShade, 0.44, 0.215, 0.026, 0.042, 0.35, ry, fz);
        bPlumb.addChamferBox('metal', brassHex, 0.14, 0.014, 0.026, 0.003, 0.35, ry, fz + 0.022);
      }
    } else {
      // 60" Double-bowl white-oak Shaker doors + center 3-drawer stack
      for (const bx of [-0.47, 0.47]) {
        for (const ox of [-0.12, 0.12]) {
          bCab.addRoutedShakerDoor('wood', cabHex, panelShade, 0.23, 0.68, 0.026, 0.038, bx + ox, 0.46, fz);
          bPlumb.addCylinder('metal', brassHex, 0.008, 0.008, 0.14, 10, bx + ox * 0.36, 0.64, fz + 0.026);
        }
      }
      for (let r = 0; r < 3; r++) {
        const ry = 0.22 + r * 0.235;
        bCab.addRoutedShakerDoor('wood', cabHex, panelShade, 0.42, 0.215, 0.026, 0.042, 0, ry, fz);
        bPlumb.addChamferBox('metal', brassHex, 0.15, 0.014, 0.026, 0.003, 0, ry, fz + 0.022);
      }
    }
  }

  // CNC-routed Ogee Quartz/Marble Countertop Slab with TRUE `CW` undermount sink cutouts + chamfered 4" backsplash
  bCab.addRoutedOgeeSlab(
    'masonry',
    stoneHex,
    vw,
    0.044,
    vd,
    0.012,
    0,
    counterY + 0.01,
    0,
    0,
    bowlXs.map((bx) => ({ cx: bx, cz: 0.02, w: 0.44, d: 0.31 })),
  );
  bCab.addChamferBox('masonry', stoneHex, vw, 0.10, 0.026, 0.005, 0, counterY + 0.08, -vd * 0.5 + 0.015);

  // True recessed ceramic undermount sink bowls + widespread gooseneck faucets + FULL P-Trap & Angle-Stop Braided Supply Routing!
  const wallZ = -vd * 0.5 + 0.01;
  for (const bx of bowlXs) {
    const bowlWall = makePlanarCutoutSlabShape(0.47, 0.34, [{ cx: 0, cz: 0, w: 0.42, d: 0.29 }]);
    bCab.addExtrude('matte', '#f8fafc', bowlWall, 0.16, bx, counterY - 0.09, 0.02, -Math.PI * 0.5, 0, 0);
    bCab.addBox('matte', '#eef2f6', 0.46, 0.016, 0.33, bx, counterY - 0.17, 0.02);
    bPlumb.addCylinder('metal', brassHex, 0.028, 0.028, 0.016, 16, bx, counterY - 0.158, 0.02);

    // Tubular P-Trap routing (`tailpiece -> U-bend -> sanitary wall escutcheon`) + hot/cold quarter-turn angle stops & braided stainless risers!
    bPlumb.addRoutedHookupLine(
      'metal',
      brassHex,
      '#e2e8f0',
      [
        [bx, counterY - 0.18, 0.02],
        [bx, counterY - 0.36, 0.02],
        [bx, counterY - 0.42, -0.04],
        [bx, counterY - 0.33, -0.10],
        [bx, counterY - 0.33, wallZ],
      ],
      0.017,
      20,
    );
    for (const side of [-1, 1] as const) {
      bPlumb.addCylinder('metal', '#cbd5e1', 0.026, 0.026, 0.012, 12, bx + side * 0.10, counterY - 0.30, wallZ + 0.006, Math.PI * 0.5, 0, 0);
      bPlumb.addRoutedHookupLine(
        'metal',
        '#dce3ec',
        brassHex,
        [
          [bx + side * 0.10, counterY - 0.30, wallZ + 0.02],
          [bx + side * 0.11, counterY - 0.16, -0.20],
          [bx + side * 0.09, counterY - 0.01, -0.17],
        ],
        0.0065,
        16,
      );
    }

    // Widespread 8" high-arc brass faucet + cross handles
    bPlumb.addTube(
      'metal',
      brassHex,
      [
        [bx, counterY + 0.032, -0.17],
        [bx, counterY + 0.19, -0.16],
        [bx, counterY + 0.23, -0.06],
        [bx, counterY + 0.14, -0.02],
      ],
      0.012,
      18,
      10,
    );
    bPlumb.addCylinder('metal', brassHex, 0.018, 0.022, 0.052, 12, bx - 0.09, counterY + 0.058, -0.17);
    bPlumb.addCylinder('metal', brassHex, 0.018, 0.022, 0.052, 12, bx + 0.09, counterY + 0.058, -0.17);
  }

  // Architectural wall mount backer + LED Halo Anti-Fog Mirror
  bCab.addBox('matte', '#e7e3da', vw, 0.96, 0.030, 0, 1.44, -vd * 0.5 - 0.015);
  bPlumb.addChamferBox('emissive', '#fff3d4', vw * 0.78, 0.74, 0.014, 0.010, 0, 1.46, -vd * 0.5 + 0.008);
  bPlumb.addChamferBox('metal', brassHex, vw * 0.74, 0.70, 0.020, 0.008, 0, 1.46, -vd * 0.5 + 0.020);
  bPlumb.addBox('glass', '#e0f2fe', vw * 0.70, 0.66, 0.008, 0, 1.46, -vd * 0.5 + 0.032);

  const sockets: PartSocket[] = [
    makeSocket('vanity_wet_wall_plug', 'plumbing_wet_wall', 'plug', '1/2" Hot/Cold Angle Stops & 1-1/2" P-Trap', 'IPC Bathroom Lavatory Rough-In', [0, 0.54, -vd * 0.5 - 0.02], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('vanity_gfci_plug', 'electrical_service_wall', 'plug', '20A GFCI Vanity & Halo Mirror Circuit', 'NEC 210.8(A)(1) Bathroom GFCI', [0, 1.24, -vd * 0.5 - 0.02], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('vanity_subfloor_plug', 'subfloor_joist_bay', 'plug', 'Bathroom Vanity Floor Bearing Footprint', 'Tile / Cement Backer Floor', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
  ];
  const vrmAnchors: VrmAnchor[] = [
    makeVrmAnchor('interact_point', 'rightHand', 'Bathroom Vanity Faucet & Undermount Basin', [bowlXs[0]!, 0.90, vd * 0.5 + 0.08], [0, Math.PI, 0]),
    makeVrmAnchor('look_target', 'head', 'Backlit Bathroom Vanity Mirror', [0, 1.46, -0.22]),
  ];

  bCab.flush(cabGroup, mats, dGeo, 'house_vanity_cab');
  bPlumb.flush(plumbGroup, mats, dGeo, 'house_vanity_plumb');
  applyOptionalSkuScale(recipe, body, vrmAnchors, sockets, false);

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      plumbGroup.position.y = explodeM * 0.48;
      plumbGroup.position.z = explodeM * 0.24;
    },
    false,
  );
}

/**
 * 9. `const_house_toilet_bidet_v1` — Elongated Dual-Flush Toilet & Smart Bidet w/ Braided Stop-Valve Routing
 * Exposes an ergonomic VRM 1.0 `sit_bone` at `y = 0.44m` facing `+Z` across all 3 presets.
 * - kind = 0: Two-Piece Comfort-Height Elongated Vitreous China Toilet w/ Ogee Tank Lid & Braided Stop-Valve Routing
 * - kind = 1: Skirted One-Piece Smart Heated Bidet Toilet w/ Side Remote Control, Nightlight & Dual Supply Routing
 * - kind = 2: Architectural Matte-Obsidian & Brushed-Brass Designer Water Closet w/ Ogee Tank Crown
 */
export function buildHouseToiletBidetAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 8181;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_toilet_bidet_v1';
  const body = new THREE.Group();
  const chinaGroup = new THREE.Group();
  chinaGroup.name = 'toilet_vitreous_china_tier';
  const trimGroup = new THREE.Group();
  trimGroup.name = 'toilet_valve_seat_routing_tier';
  body.add(chinaGroup, trimGroup);
  root.add(body);

  const bChina = new ConstructionBatcher('roundover'); // 'matte', 'masonry'
  const bTrim = new ConstructionBatcher('chamfer'); // 'metal', 'glass', 'emissive'

  const chinaHex = recipe.materialParams.baseColor || (kind === 2 ? '#1e232b' : '#f8fafc');
  const accentHex = recipe.materialParams.accentColor || (kind === 2 ? '#c9a15b' : '#cbd5e1');

  // Subtle tile base pad + wet-wall supply escutcheon plate at rear `z = -0.34` so braided stop-valve routing connects realistically!
  bChina.addChamferBox('masonry', '#dfd9ce', 0.52, 0.018, 0.76, 0.006, 0, 0.009, 0.01);

  // Sculpted comfort-height pedestal & elongated hollow rim bowl (`top of seat at exact y = 0.44m`)
  bChina.addChamferBox('matte', chinaHex, 0.31, 0.39, 0.52, 0.045, 0, 0.21, 0.02);
  const bowlRing = makeStadiumToiletSeatShape(0.38, 0.50, 0.055);
  bChina.addExtrude('matte', chinaHex, bowlRing, 0.14, 0, 0.34, 0.10, -Math.PI * 0.5, 0, 0, 0.012);
  bChina.addBox('matte', chinaHex, 0.28, 0.04, 0.38, 0, 0.26, 0.10);
  // Water seal inside bowl + contoured soft-close seat ring (`top y = 0.44m`)
  bTrim.addBox('glass', '#bae6fd', 0.22, 0.012, 0.28, 0, 0.29, 0.10);
  const seatRing = makeStadiumToiletSeatShape(0.385, 0.505, 0.058);
  bChina.addExtrude('matte', kind === 2 ? '#252b34' : '#ffffff', seatRing, 0.024, 0, 0.428, 0.10, -Math.PI * 0.5, 0, 0, 0.005);

  if (kind === 1) {
    // Low-profile skirted smart bidet rear housing + glowing blue bowl nightlight + side stainless bidet control wand
    bChina.addChamferBox('matte', chinaHex, 0.40, 0.56, 0.24, 0.024, 0, 0.298, -0.20);
    bChina.addRoutedOgeeSlab('matte', '#ffffff', 0.41, 0.032, 0.25, 0.009, 0, 0.59, -0.20);
    bTrim.addBox('emissive', '#38bdf8', 0.16, 0.010, 0.020, 0, 0.412, -0.06);
    bTrim.addChamferBox('metal', '#cbd5e1', 0.042, 0.018, 0.15, 0.004, 0.22, 0.435, 0.02);
    bTrim.addBox('emissive', '#34d399', 0.022, 0.006, 0.08, 0.22, 0.446, 0.02);
  } else {
    // Classic / Designer Close-Coupled Cistern Tank (`z = -0.22`) with CNC-routed Ogee Tank Lid & side trip lever / dual-flush button
    bChina.addChamferBox('matte', chinaHex, 0.43, 0.36, 0.20, 0.016, 0, 0.59, -0.22);
    bChina.addRoutedOgeeSlab('matte', chinaHex, 0.455, 0.038, 0.225, 0.011, 0, 0.788, -0.22);
    bTrim.addCylinder('metal', accentHex, 0.026, 0.026, 0.014, 16, 0, 0.812, -0.22);
    bTrim.addChamferBox('metal', accentHex, 0.065, 0.018, 0.022, 0.003, -0.20, 0.72, -0.115);
  }

  // Quarter-turn wall angle stop valve + escutcheon flange + 3/8" braided stainless flexible toilet connector hose!
  bTrim.addCylinder('metal', accentHex, 0.028, 0.028, 0.012, 14, -0.16, 0.18, -0.35, Math.PI * 0.5, 0, 0);
  bTrim.addCylinder('metal', accentHex, 0.012, 0.012, 0.045, 10, -0.16, 0.18, -0.325, Math.PI * 0.5, 0, 0);
  bTrim.addRoutedHookupLine(
    'metal',
    '#dce3ec',
    accentHex,
    [
      [-0.16, 0.18, -0.305],
      [-0.19, 0.26, -0.27],
      [-0.15, 0.40, -0.23],
    ],
    0.007,
    16,
  );

  const sockets: PartSocket[] = [
    makeSocket('toilet_closet_flange_plug', 'subfloor_joist_bay', 'plug', '12" Rough-In 3"/4" PVC Closet Flange & Wax Ring', 'IPC 405.3.1 Water Closet Flange', [0, 0, 0.02], [0, -1, 0], 'const_house_kit_v1'),
    makeSocket('toilet_stop_valve_plug', 'plumbing_wet_wall', 'plug', '3/8" Compression Quarter-Turn Toilet Stop Valve', 'PEX-A Cold Supply Stub-Out', [-0.16, 0.18, -0.35], [0, 0, -1], 'const_house_kit_v1'),
  ];
  const vrmAnchors: VrmAnchor[] = [
    makeVrmAnchor('sit_bone', 'hips', 'Comfort-Height Elongated Toilet Seat', [0, 0.44, 0.10], [0, 0, 0]),
    makeVrmAnchor('hand_grip_l', 'leftHand', 'Left Seated Thigh Rest', [-0.16, 0.48, 0.16]),
    makeVrmAnchor('hand_grip_r', 'rightHand', 'Right Seated Thigh Rest / Bidet Control', [0.18, 0.48, 0.16]),
    makeVrmAnchor('foot_rest_l', 'leftFoot', 'Bath Tile Left Foot', [-0.13, 0.018, 0.42]),
    makeVrmAnchor('foot_rest_r', 'rightFoot', 'Bath Tile Right Foot', [0.13, 0.018, 0.42]),
    makeVrmAnchor('look_target', 'head', 'Bathroom Forward Sightline', [0, 1.12, 1.25]),
  ];

  bChina.flush(chinaGroup, mats, dGeo, 'house_toilet_china');
  bTrim.flush(trimGroup, mats, dGeo, 'house_toilet_trim');
  applyOptionalSkuScale(recipe, body, vrmAnchors, sockets, true);

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      trimGroup.position.y = explodeM * 0.42;
    },
    false,
  );
}

function makeStadiumToiletSeatShape(outerW: number, outerD: number, rimW: number): THREE.Shape {
  const buildOval = (w: number, d: number, cw: boolean): THREE.Vector2[] => {
    const pts: THREE.Vector2[] = [];
    const segs = 24;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector2(Math.cos(a) * (w * 0.5), Math.sin(a) * (d * 0.5)));
    }
    if (cw) pts.reverse();
    return pts;
  };
  const s = new THREE.Shape(buildOval(outerW, outerD, false));
  const hole = new THREE.Path(buildOval(Math.max(0.10, outerW - rimW * 2), Math.max(0.12, outerD - rimW * 2), true));
  hole.closePath();
  s.holes.push(hole);
  return s;
}

/**
 * 10. `const_house_office_bookcase_v1` — Ogee-Top Architect Desk w/ Cable Routing, Routed-Crown Bookcase & OLED Credenza
 * - kind = 0: 66" Ogee-Top Walnut Dual-Monitor Architect Desk w/ True Grommet Aperture & Under-Desk J-Channel Cable Routing
 * - kind = 1: 80" Built-In Routed Ogee-Crown Library Bookcase w/ Shaker Lower Doors, Brass Picture Light & Books
 * - kind = 2: 72" Chamfered Walnut Slat Media Credenza, 65" 4K OLED Display, Soundbar & Recessed Conduit Routing
 */
export function buildHouseOfficeBookcaseAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 8191;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_office_bookcase_v1';
  const body = new THREE.Group();
  const woodGroup = new THREE.Group();
  woodGroup.name = 'office_routed_millwork_tier';
  const techGroup = new THREE.Group();
  techGroup.name = 'office_displays_cable_routing_tier';
  body.add(woodGroup, techGroup);
  root.add(body);

  const bWood = new ConstructionBatcher(); // 'wood', 'masonry', 'matte'
  const bTech = new ConstructionBatcher(); // 'metal', 'glass', 'emissive'

  const woodHex = recipe.materialParams.baseColor || '#68432b';
  const brassHex = recipe.materialParams.accentColor || '#c9a15b';

  if (kind === 0) {
    // 66" (`1.68m`) Walnut Architect Desk w/ CNC-Routed Ogee Top Slab, True Cable Grommet Hole & Under-Desk J-Channel Power/Data Routing!
    const dw = 1.68;
    const dd = 0.78;
    const deskY = 0.75;
    // Left 3-drawer routed Shaker pedestal + right chamfered trestle A-leg
    bWood.addChamferBox('wood', woodHex, 0.44, 0.71, dd - 0.08, 0.010, -0.58, 0.355, 0);
    for (let r = 0; r < 3; r++) {
      const ry = 0.16 + r * 0.22;
      bWood.addRoutedShakerDoor('wood', woodHex, '#51331f', 0.39, 0.19, 0.024, 0.038, -0.58, ry, dd * 0.5 - 0.035);
      bTech.addChamferBox('metal', brassHex, 0.13, 0.014, 0.024, 0.003, -0.58, ry, dd * 0.5 - 0.012);
    }
    for (const lz of [-dd * 0.38, dd * 0.38]) {
      bWood.addChamferBox('wood', woodHex, 0.062, 0.71, 0.062, 0.010, 0.68, 0.355, lz);
    }
    bWood.addChamferBox('wood', woodHex, 0.055, 0.055, dd - 0.10, 0.008, 0.68, 0.12, 0);

    // Ogee walnut desktop slab (`y = 0.75m`) with TRUE `CW` cable-pass grommet hole at `(0.08, -0.24)`
    bWood.addRoutedOgeeSlab('wood', woodHex, dw, 0.042, dd, 0.012, 0, deskY, 0, 0, [
      { cx: 0.08, cz: -0.24, w: 0.09, d: 0.055 },
    ]);
    bTech.addChamferBox('metal', brassHex, 0.11, 0.008, 0.072, 0.004, 0.08, deskY + 0.022, -0.24);

    // Under-desk powder-coated steel J-channel cable management tray + surge strip + braided DisplayPort/power cable routing!
    bTech.addChamferBox('metal', '#1f252e', 0.88, 0.065, 0.11, 0.006, 0.10, 0.66, -0.26);
    bTech.addRoutedHookupLine(
      'metal',
      '#1e293b',
      brassHex,
      [
        [0.08, 0.88, -0.22],
        [0.08, 0.74, -0.24],
        [0.08, 0.66, -0.26],
        [0.44, 0.64, -0.28],
        [0.54, 0.28, -0.34],
      ],
      0.0085,
      20,
    );

    // Dual 27" 5K CAD Monitors on Articulated Dual-Arm Clamp + Mechanical Keyboard + Architect Task Lamp
    bTech.addCylinder('metal', '#222831', 0.024, 0.028, 0.34, 12, 0.08, deskY + 0.18, -0.28);
    for (const [mx, rot] of [
      [-0.24, 0.14],
      [0.36, -0.14],
    ] as const) {
      bTech.addChamferBox('metal', '#181d24', 0.58, 0.35, 0.024, 0.005, mx, deskY + 0.34, -0.19, 0, rot, 0);
      bTech.addBox('emissive', '#1d4ed8', 0.55, 0.32, 0.008, mx, deskY + 0.34, -0.175, 0, rot, 0);
      bTech.addBox('emissive', '#38bdf8', 0.42, 0.20, 0.006, mx, deskY + 0.34, -0.170, 0, rot, 0);
    }
    bWood.addBevelBox('matte', '#232933', 0.74, 0.006, 0.32, 0.004, 0.06, deskY + 0.024, 0.12);
    bTech.addChamferBox('metal', '#2b323d', 0.34, 0.018, 0.12, 0.004, 0.02, deskY + 0.034, 0.12);
    // Brass articulated task lamp on left corner
    bTech.addCylinder('metal', brassHex, 0.065, 0.072, 0.018, 14, -0.66, deskY + 0.030, -0.20);
    bTech.addTube(
      'metal',
      brassHex,
      [
        [-0.66, deskY + 0.04, -0.20],
        [-0.68, deskY + 0.34, -0.22],
        [-0.54, deskY + 0.46, -0.08],
      ],
      0.009,
      16,
      8,
    );
    bTech.addCone('metal', brassHex, 0.065, 0.09, 14, -0.52, deskY + 0.43, -0.06, 0.3, 0, -0.25);
  } else if (kind === 1) {
    // 80" (`2.04m`) Built-In Routed Ogee-Crown Library Bookcase (`1.26m × 2.04m × 0.42m`)
    const bw = 1.24;
    const bd = 0.40;
    bWood.addBox('wood', woodHex, bw, 0.10, bd, 0, 0.05, 0);
    bWood.addRoutedCrownMolding('wood', woodHex, bw + 0.04, 0.09, 0.026, 0, 0.046, bd * 0.5 + 0.008, 0, true);
    bWood.addChamferBox('wood', woodHex, bw, 1.84, 0.036, 0.006, 0, 1.00, -bd * 0.5 + 0.02);
    for (const sx of [-bw * 0.5 + 0.024, 0, bw * 0.5 - 0.024]) {
      bWood.addChamferBox('wood', woodHex, 0.046, 1.84, bd - 0.02, 0.006, sx, 1.00, 0);
    }
    // Lower enclosed cabinet w/ twin CNC-routed raised-panel Shaker doors + ogee waist counter ledge (`y = 0.68m`)
    bWood.addRoutedOgeeSlab('wood', woodHex, bw + 0.05, 0.034, bd + 0.04, 0.010, 0, 0.68, 0.01);
    for (const dx of [-0.30, 0.30]) {
      bWood.addRoutedShakerDoor('wood', woodHex, '#4e311d', 0.56, 0.52, 0.028, 0.054, dx, 0.38, bd * 0.5 - 0.004, 0, 0, 0, true);
      bTech.addCylinder('metal', brassHex, 0.009, 0.009, 0.14, 10, dx < 0 ? -0.055 : 0.055, 0.44, bd * 0.5 + 0.024);
    }
    // 3 open library shelves (`y = 1.02, 1.36, 1.70`) stocked with clothbound hardcover books + top ogee crown cornice + brass picture light
    const bookPalette = ['#7f1d1d', '#1e3a8a', '#14532d', '#78350f', '#334155', '#92400e'];
    for (let s = 0; s < 3; s++) {
      const sy = 1.00 + s * 0.34;
      bWood.addChamferBox('wood', woodHex, bw - 0.04, 0.028, bd - 0.04, 0.005, 0, sy, 0);
      bTech.addBox('emissive', '#fff1c9', bw - 0.16, 0.008, 0.018, 0, sy - 0.016, 0.08);
      for (const bayX of [-0.30, 0.30]) {
        for (let b = 0; b < 7; b++) {
          const bh = 0.19 + hash01(s * 17 + b + (bayX > 0 ? 50 : 0), seed) * 0.07;
          const bCol = bookPalette[(s * 3 + b + (bayX > 0 ? 2 : 0)) % bookPalette.length]!;
          bWood.addBevelBox('matte', bCol, 0.036, bh, 0.22, 0.003, bayX - 0.18 + b * 0.044, sy + 0.014 + bh * 0.5, -0.02);
        }
      }
    }
    bWood.addRoutedCrownMolding('wood', woodHex, bw + 0.09, 0.085, 0.054, 0, 1.95, bd * 0.5 + 0.012);
    bWood.addRoutedOgeeSlab('wood', woodHex, bw + 0.10, 0.032, bd + 0.06, 0.010, 0, 2.01, 0.01);
    bTech.addCylinder('metal', brassHex, 0.014, 0.014, 0.42, 12, 0, 2.00, bd * 0.5 + 0.12, 0, 0, Math.PI * 0.5);
    bTech.addBox('emissive', '#fff2c6', 0.38, 0.012, 0.022, 0, 1.985, bd * 0.5 + 0.12);
  } else {
    // 72" (`1.84m`) Chamfered Walnut Slat Media Credenza, 65" 4K OLED Display, Atmos Soundbar & Recessed Conduit Routing
    const cw = 1.84;
    const cd = 0.44;
    for (const [lx, lz] of [
      [-0.78, -0.15],
      [0.78, -0.15],
      [-0.78, 0.15],
      [0.78, 0.15],
    ] as const) {
      bTech.addChamferBox('metal', brassHex, 0.034, 0.14, 0.034, 0.005, lx, 0.07, lz);
    }
    bWood.addChamferBox('wood', woodHex, cw, 0.38, cd, 0.012, 0, 0.33, 0);
    bWood.addRoutedOgeeSlab('wood', woodHex, cw + 0.03, 0.034, cd + 0.03, 0.010, 0, 0.535, 0);
    // 3 chamfered vertical-slat walnut credenza doors
    for (const dx of [-0.58, 0, 0.58]) {
      bWood.addRoutedShakerDoor('wood', woodHex, '#4d311d', 0.56, 0.31, 0.024, 0.036, dx, 0.33, cd * 0.5 + 0.004);
      for (let sl = -3; sl <= 3; sl++) {
        bWood.addChamferBox('wood', woodHex, 0.018, 0.25, 0.016, 0.003, dx + sl * 0.062, 0.33, cd * 0.5 + 0.014);
      }
    }
    // 65" Ultra-Thin 4K OLED Display on Center Pedestal + Dolby Atmos Soundbar + Rear Braided HDMI/Power Conduit Routing
    bTech.addChamferBox('metal', '#1f252e', 0.38, 0.018, 0.22, 0.004, 0, 0.56, -0.04);
    bTech.addChamferBox('metal', '#262d38', 0.08, 0.18, 0.04, 0.006, 0, 0.65, -0.08);
    bTech.addChamferBox('metal', '#14181f', 1.45, 0.84, 0.026, 0.005, 0, 1.11, -0.06);
    bTech.addBox('emissive', '#1e3a5f', 1.41, 0.80, 0.008, 0, 1.11, -0.044);
    bTech.addBox('emissive', '#38bdf8', 1.28, 0.52, 0.006, 0, 1.11, -0.040);
    bTech.addChamferBox('metal', '#1c222b', 1.04, 0.056, 0.088, 0.008, 0, 0.58, 0.10);
    bTech.addRoutedHookupLine(
      'metal',
      '#1e293b',
      brassHex,
      [
        [0, 0.84, -0.08],
        [0, 0.58, -0.16],
        [0.14, 0.36, -cd * 0.5 - 0.02],
      ],
      0.010,
      16,
    );
  }

  const sockets: PartSocket[] = [
    makeSocket('office_data_power_plug', 'electrical_service_wall', 'plug', '120V 20A & Cat-6A Office/Media Conduit', 'Recessed Brush Plate & Duplex', [0.16, 0.34, -0.36], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('office_subfloor_plug', 'subfloor_joist_bay', 'plug', 'Home Office / Media Millwork Footprint', 'Finished Floor Bearing', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
  ];
  const vrmAnchors: VrmAnchor[] = [
    makeVrmAnchor('interact_point', 'rightHand', 'Architect Desk / Bookcase / OLED Media Controls', [0, 0.78, 0.44], [0, Math.PI, 0]),
    makeVrmAnchor('look_target', 'head', 'Dual 5K Monitors / Library Shelves / 65" OLED', [0, 1.12, -0.08]),
  ];

  bWood.flush(woodGroup, mats, dGeo, 'house_office_wood');
  bTech.flush(techGroup, mats, dGeo, 'house_office_tech');
  applyOptionalSkuScale(recipe, body, vrmAnchors, sockets, false);

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      techGroup.position.y = explodeM * 0.44;
      techGroup.position.z = explodeM * 0.22;
    },
    false,
  );
}

/**
 * 11. `const_house_gym_equipment_v1` — Home Gym Power Squat Rack + 315-lb Barbell, Motorized Treadmill & Dumbbell Rack
 * - kind = 0: Chamfered 3×3" 11-Gauge Steel Power Squat Rack, 45-lb Olympic Barbell w/ 315-lb Bumper Plates & Flat/Incline Bench
 * - kind = 1: Commercial Motorized Incline Treadmill w/ Cushioned Running Deck, Safety Key & LED Workout Console
 * - kind = 2: 3-Tier Angled Steel Hex Dumbbell Rack, Cast-Iron Kettlebells & Chamfered Wall Gym Mirror
 */
export function buildHouseGymEquipmentAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 8201;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_gym_equipment_v1';
  const body = new THREE.Group();
  const baseGroup = new THREE.Group();
  baseGroup.name = 'gym_rubber_floor_upholstery_tier';
  const steelGroup = new THREE.Group();
  steelGroup.name = 'gym_chamfered_steel_weights_tier';
  body.add(baseGroup, steelGroup);
  root.add(body);

  const bBase = new ConstructionBatcher('chamfer'); // 'matte', 'wood', 'masonry'
  const bSteel = new ConstructionBatcher('chamfer'); // 'metal', 'glass', 'emissive'

  const rackHex = recipe.materialParams.baseColor || '#1e242d';
  const accentHex = recipe.materialParams.accentColor || '#dc2626';
  const chromeHex = '#d5dde6';

  if (kind === 0) {
    // Interlocking EPDM rubber shock-absorbing gym platform + oak deadlift insert (`1.96m × 1.62m`)
    bBase.addChamferBox('matte', '#171a20', 1.96, 0.032, 1.62, 0.008, 0, 0.016, 0.04);
    bBase.addBox('wood', '#b98956', 0.98, 0.034, 1.54, 0, 0.017, 0.04);

    // 4 Chamfered 3×3" (`0.076m`) Steel Power Cage Uprights + Laser-Cut Gusset Crossmembers + Knurled Pull-Up Bar (`h = 2.16m`)
    const rw = 1.22;
    const rd = 1.12;
    for (const sx of [-rw * 0.5, rw * 0.5]) {
      for (const sz of [-rd * 0.5, rd * 0.5]) {
        bSteel.addChamferBox('metal', rackHex, 0.076, 2.12, 0.076, 0.010, sx, 1.09, sz - 0.12);
      }
      bSteel.addChamferBox('metal', rackHex, 0.076, 0.076, rd + 0.08, 0.010, sx, 0.07, -0.12);
      bSteel.addChamferBox('metal', rackHex, 0.076, 0.076, rd + 0.08, 0.010, sx, 2.11, -0.12);
      // Spotter safety arms + UHMW-lined J-cups
      bSteel.addChamferBox('metal', accentHex, 0.056, 0.056, rd - 0.08, 0.008, sx, 0.78, -0.12);
      bSteel.addChamferBox('metal', accentHex, 0.084, 0.15, 0.12, 0.008, sx, 1.30, rd * 0.5 - 0.05);
    }
    bSteel.addChamferBox('metal', accentHex, rw + 0.08, 0.076, 0.076, 0.010, 0, 2.11, -rd * 0.5 - 0.12);
    bSteel.addCylinder('metal', '#38414e', 0.017, 0.017, rw, 14, 0, 2.08, rd * 0.5 - 0.12, 0, 0, Math.PI * 0.5);

    // 7-ft (`2.14m`) Chrome Olympic 45-lb Barbell racked on J-cups at `y = 1.32m` w/ Competition 45-lb Red, 35-lb Blue & 25-lb Yellow Bumper Plates
    const barY = 1.32;
    const barZ = rd * 0.5 - 0.02;
    bSteel.addCylinder('metal', chromeHex, 0.014, 0.014, 1.32, 14, 0, barY, barZ, 0, 0, Math.PI * 0.5);
    for (const side of [-1, 1] as const) {
      bSteel.addCylinder('metal', chromeHex, 0.025, 0.025, 0.40, 14, side * 0.86, barY, barZ, 0, 0, Math.PI * 0.5);
      for (const [off, rad, thick, col] of [
        [0.73, 0.225, 0.052, '#dc2626'],
        [0.79, 0.205, 0.044, '#2563eb'],
        [0.84, 0.185, 0.036, '#eab308'],
      ] as const) {
        bBase.addCylinder('matte', col, rad, rad, thick, 24, side * off, barY, barZ, 0, 0, Math.PI * 0.5);
        bSteel.addCylinder('metal', chromeHex, 0.048, 0.048, thick + 0.004, 14, side * off, barY, barZ, 0, 0, Math.PI * 0.5);
      }
    }

    // Adjustable Chamfered Steel Weight Bench centered inside/in-front of power rack (`seat y = 0.44m`)
    bSteel.addChamferBox('metal', rackHex, 0.12, 0.36, 1.16, 0.010, 0, 0.21, 0.16);
    bSteel.addChamferBox('metal', rackHex, 0.52, 0.055, 0.075, 0.008, 0, 0.06, 0.68);
    bBase.addBevelBox('matte', '#20242c', 0.30, 0.068, 0.34, 0.014, 0, 0.42, 0.54);
    bBase.addBevelBox('matte', '#20242c', 0.30, 0.068, 0.76, 0.014, 0, 0.42, -0.04);
  } else if (kind === 1) {
    // Commercial Motorized Incline Treadmill (`0.94m × 1.46m × 1.92m`) w/ Cushioned Belt Deck, LED Console & Power Cord Routing
    bBase.addChamferBox('matte', '#171b22', 0.96, 0.022, 1.98, 0.006, 0, 0.011, 0);
    // Motor hood + chamfered aluminum side foot rails + textured running belt (`3 deg` incline)
    bBase.addChamferBox('matte', '#232933', 0.86, 0.22, 0.44, 0.018, 0, 0.15, -0.72);
    bSteel.addChamferBox('metal', rackHex, 0.86, 0.11, 1.48, 0.012, 0, 0.12, 0.20, -0.035, 0, 0);
    bBase.addBox('matte', '#12151b', 0.56, 0.022, 1.40, 0, 0.175, 0.20, -0.035, 0, 0);
    for (const sx of [-0.36, 0.36]) {
      bSteel.addChamferBox('metal', '#64748b', 0.11, 0.026, 1.44, 0.005, sx, 0.178, 0.20, -0.035, 0, 0);
      // Angled chamfered console uprights + ergonomic heart-rate handrails
      bSteel.addChamferBox('metal', rackHex, 0.065, 1.24, 0.085, 0.010, sx, 0.74, -0.56, 0.18, 0, 0);
      bSteel.addTube(
        'metal',
        rackHex,
        [
          [sx, 1.20, -0.44],
          [sx, 1.12, -0.10],
          [sx, 0.98, 0.02],
        ],
        0.022,
        14,
        10,
      );
    }
    // Tilted LED Performance Console + Red Magnetic Safety Clip + Rear Dedicated 20A Power Whip Routing
    bSteel.addChamferBox('metal', '#1a2029', 0.84, 0.34, 0.10, 0.014, 0, 1.32, -0.44, -0.48, 0, 0);
    bSteel.addBox('emissive', '#38bdf8', 0.44, 0.18, 0.010, 0, 1.34, -0.40, -0.48, 0, 0);
    bSteel.addBox('emissive', accentHex, 0.055, 0.028, 0.014, 0, 1.22, -0.34, -0.48, 0, 0);
    bSteel.addRoutedHookupLine(
      'metal',
      '#1c2128',
      '#94a3b8',
      [
        [0, 0.10, -0.94],
        [0.14, 0.06, -1.04],
        [0.24, 0.16, -1.02],
      ],
      0.009,
      14,
    );
  } else {
    // 3-Tier Angled Chamfered Steel Hex Dumbbell Rack (`1.48m wide`), 6 Pairs of Rubber Hex Dumbbells, Kettlebells & Gym Mirror
    bBase.addChamferBox('matte', '#171a20', 1.64, 0.028, 0.86, 0.008, 0, 0.014, 0.04);
    for (const sx of [-0.68, 0.68]) {
      bSteel.addChamferBox('metal', rackHex, 0.065, 0.88, 0.54, 0.010, sx, 0.46, 0.02);
    }
    for (let t = 0; t < 3; t++) {
      const ty = 0.24 + t * 0.28;
      const tz = 0.14 - t * 0.07;
      bSteel.addChamferBox('metal', rackHex, 1.36, 0.036, 0.26, 0.006, 0, ty, tz, 0.18, 0, 0);
      if (t === 0) {
        // 4 color-coded competition cast-iron kettlebells on bottom shelf
        const kbCols = ['#eab308', '#10b981', '#2563eb', '#dc2626'];
        for (let k = 0; k < 4; k++) {
          const kx = -0.45 + k * 0.30;
          bBase.addSphere('matte', kbCols[k]!, 0.088, 14, 12, kx, ty + 0.10, tz);
          bSteel.addTorus('metal', '#1f242d', 0.062, 0.014, 8, 14, kx, ty + 0.19, tz);
        }
      } else {
        // 4 pairs of 6-sided chamfered rubber hex dumbbells w/ knurled chrome handles!
        for (let d = 0; d < 4; d++) {
          const dx = -0.48 + d * 0.32;
          const rHex = 0.052 + (t - 1) * 0.012 + d * 0.005;
          bSteel.addCylinder('metal', chromeHex, 0.014, 0.014, 0.14, 10, dx, ty + 0.07, tz, Math.PI * 0.5, 0, 0);
          for (const hz of [-0.085, 0.085]) {
            bBase.addCylinder('matte', '#1c2026', rHex, rHex, 0.052, 6, dx, ty + 0.07, tz + hz, Math.PI * 0.5, 0, 0);
          }
        }
      }
    }
    // Framed home-gym wall mirror behind dumbbell rack
    bBase.addBox('matte', '#e4e0d8', 1.54, 1.12, 0.030, 0, 1.42, -0.34);
    bSteel.addChamferBox('metal', rackHex, 1.44, 1.02, 0.022, 0.008, 0, 1.42, -0.315);
    bSteel.addBox('glass', '#dbeafe', 1.38, 0.96, 0.008, 0, 1.42, -0.30);
  }

  const sockets: PartSocket[] = [
    makeSocket('gym_subfloor_plug', 'subfloor_joist_bay', 'plug', 'Reinforced Home Gym Live-Load Joist Bay', 'IRC 40-PSF / EPDM Shock Mat Bearing', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
    makeSocket('gym_ac_plug', 'electrical_service_wall', 'plug', 'Dedicated 120V 20A Treadmill & Gym Circuit', 'NEMA 5-20R', [0.20, 0.28, -0.40], [0, 0, -1], 'const_house_kit_v1'),
  ];
  const vrmAnchors: VrmAnchor[] = [
    makeVrmAnchor('interact_point', 'rightHand', 'Olympic Barbell / Treadmill Console / Hex Dumbbell Grip', [0, 1.16, 0.54], [0, Math.PI, 0]),
    makeVrmAnchor('look_target', 'head', 'Home Gym Power Rack & Form Mirror', [0, 1.34, -0.10]),
  ];

  bBase.flush(baseGroup, mats, dGeo, 'house_gym_base');
  bSteel.flush(steelGroup, mats, dGeo, 'house_gym_steel');
  applyOptionalSkuScale(recipe, body, vrmAnchors, sockets, false);

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      steelGroup.position.y = explodeM * 0.48;
    },
    false,
  );
}

/**
 * 12. `const_house_laundry_station_v1` — Shaker Laundry Utility Sink, Ogee Folding Counter, Washer Box & 4" Dryer Vent Routing
 * - kind = 0: Routed Shaker Laundry Folding Counter, Deep Undermount Stainless Utility Sink, P-Trap & 4" Rigid Dryer Vent Elbow Routing
 * - kind = 1: Recessed Brass Washer Outlet Box w/ Red-Blue Braided Hoses, 4" Aluminum Dryer Periscope Duct & Upper Shaker Cabinets
 * - kind = 2: 60" Ogee Maple Butcher-Block Linen Sorting & Folding Island w/ Pull-Out Canvas Hamper Bays
 */
export function buildHouseLaundryStationAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const seed = recipe.seed ?? 8211;
  const mats = createConstructionMaterials(seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_house_laundry_station_v1';
  const body = new THREE.Group();
  const millGroup = new THREE.Group();
  millGroup.name = 'laundry_routed_millwork_stone_tier';
  const mepGroup = new THREE.Group();
  mepGroup.name = 'laundry_sink_hoses_dryer_duct_tier';
  body.add(millGroup, mepGroup);
  root.add(body);

  const bMill = new ConstructionBatcher('roundover'); // 'wood', 'masonry', 'matte'
  const bMep = new ConstructionBatcher('roundover'); // 'metal', 'glass', 'emissive'

  const cabHex = recipe.materialParams.baseColor || '#2b4257';
  const brassHex = recipe.materialParams.accentColor || '#c9a15b';
  const stainlessHex = '#cfd6de';

  if (kind === 0) {
    // 54" (`1.38m`) Routed Shaker Laundry Folding Counter + Deep 12" Undermount Stainless Scrub Sink + Exposed 4" Rigid Aluminum Dryer Vent Routing!
    const lw = 1.38;
    const ld = 0.66;
    bMill.addBox('matte', '#171c23', lw - 0.06, 0.09, ld - 0.08, 0, 0.045, -0.01);
    const carcass = makePlanarCutoutSlabShape(lw - 0.04, ld - 0.04, [{ cx: -0.32, cz: 0, w: 0.54, d: 0.44 }]);
    bMill.addExtrude('wood', cabHex, carcass, 0.77, 0, 0.475, 0, -Math.PI * 0.5, 0, 0);

    // Routed Shaker cabinet doors + brass pulls
    const fz = ld * 0.5 - 0.004;
    for (const [dx, dw] of [
      [-0.47, 0.28],
      [-0.17, 0.28],
      [0.34, 0.62],
    ] as const) {
      bMill.addRoutedShakerDoor('wood', cabHex, '#1e3040', dw, 0.68, 0.026, 0.044, dx, 0.46, fz);
      bMep.addCylinder('metal', brassHex, 0.008, 0.008, 0.14, 10, dx < 0 ? (dx < -0.3 ? -0.35 : -0.29) : 0.08, 0.64, fz + 0.026);
    }

    // CNC-Routed Ogee Quartz Folding Countertop w/ TRUE utility sink cutout + deep stainless scrub tub
    bMill.addRoutedOgeeSlab('masonry', '#f2efe9', lw, 0.042, ld, 0.012, 0, 0.881, 0, 0, [
      { cx: -0.32, cz: 0, w: 0.50, d: 0.40 },
    ]);
    bMill.addChamferBox('masonry', '#f2efe9', lw, 0.11, 0.026, 0.005, 0, 0.955, -ld * 0.5 + 0.015);
    const sinkWalls = makePlanarCutoutSlabShape(0.54, 0.44, [{ cx: 0, cz: 0, w: 0.48, d: 0.38 }]);
    bMep.addExtrude('metal', stainlessHex, sinkWalls, 0.28, -0.32, 0.72, 0, -Math.PI * 0.5, 0, 0);
    bMep.addBox('metal', '#b6c0ca', 0.52, 0.016, 0.42, -0.32, 0.58, 0);
    bMep.addTube(
      'metal',
      stainlessHex,
      [
        [-0.32, 0.902, -0.24],
        [-0.32, 1.16, -0.23],
        [-0.32, 1.24, -0.10],
        [-0.32, 1.10, -0.01],
      ],
      0.015,
      18,
      10,
    );
    // Folded towels on right ogee counter + Rear 4" (`r = 0.052m`) Rigid Galvanized Aluminum Dryer Exhaust Duct Elbow Routing!
    for (let t = 0; t < 3; t++) {
      bMill.addBevelBox('matte', t === 0 ? '#94a3b8' : t === 1 ? '#cbd5e1' : '#f8fafc', 0.32, 0.044, 0.36, 0.010, 0.36, 0.924 + t * 0.046, 0.02);
    }
    bMep.addRoutedHookupLine(
      'metal',
      '#c8d0d8',
      '#94a3b8',
      [
        [0.44, 0.22, -ld * 0.5 - 0.05],
        [0.52, 0.34, -ld * 0.5 - 0.08],
        [0.52, 0.92, -ld * 0.5 - 0.07],
        [0.52, 1.28, -ld * 0.5 - 0.02],
      ],
      0.051,
      20,
    );
  } else if (kind === 1) {
    // Laundry Wet-Wall Rough-In & Upper Shaker Cabinet Station: Recessed Washer Outlet Box (Red/Blue Braided PEX Hoses + Standpipe) + 4" Rigid Dryer Vent + NEMA 14-30R!
    const ww = 1.48;
    bMill.addBox('wood', '#e8e4db', ww, 1.96, 0.12, 0, 0.98, -0.18);
    bMill.addRoutedCrownMolding('wood', '#f8fafc', ww + 0.02, 0.095, 0.024, 0, 0.048, -0.11, 0, true);

    // True `CW` `shape.holes` Recessed Washer Outlet Box at `(-0.26, 1.04)` w/ Red & Blue Quarter-Turn Brass Hammer-Arrestor Valves & Braided Supply Hoses!
    const boxFrame = makeFrontAperturePanelShape(0.28, 0.24, { kind: 'rect', cx: 0, cy: 0, w: 0.21, h: 0.17 }, 0.008);
    bMill.addExtrude('matte', '#f8fafc', boxFrame, 0.026, -0.26, 1.04, -0.112, 0, 0, 0, 0.004);
    bMill.addBox('matte', '#cbd5e1', 0.23, 0.19, 0.02, -0.26, 1.04, -0.16);
    // Hot (Red) & Cold (Blue) braided hoses + 2" black EPDM standpipe drain hook!
    bMep.addRoutedHookupLine(
      'metal',
      '#ef4444',
      brassHex,
      [
        [-0.32, 1.08, -0.13],
        [-0.36, 0.74, -0.02],
        [-0.30, 0.44, 0.08],
      ],
      0.009,
      18,
    );
    bMep.addRoutedHookupLine(
      'metal',
      '#3b82f6',
      brassHex,
      [
        [-0.24, 1.08, -0.13],
        [-0.25, 0.72, -0.01],
        [-0.20, 0.44, 0.08],
      ],
      0.009,
      18,
    );
    bMep.addRoutedHookupLine(
      'metal',
      '#1e293b',
      '#64748b',
      [
        [-0.18, 0.98, -0.13],
        [-0.15, 1.12, -0.07],
        [-0.12, 0.62, 0.04],
      ],
      0.014,
      18,
    );

    // Right Dryer Bay: 30A 240V NEMA 14-30R Receptacle + 4" Rigid Galvanized Dryer Exhaust Periscope Duct & Worm-Gear Clamps!
    bMill.addChamferBox('matte', '#1e242d', 0.12, 0.14, 0.036, 0.005, 0.16, 0.64, -0.105);
    bMep.addRoutedHookupLine(
      'metal',
      '#cfd6de',
      '#94a3b8',
      [
        [0.36, 0.24, 0.08],
        [0.38, 0.28, -0.06],
        [0.38, 0.78, -0.08],
        [0.38, 1.12, -0.12],
      ],
      0.051,
      20,
    );

    // Twin Upper CNC-Routed Shaker Detergent Wall Cabinets + Ogee Crown Molding + Under-Cabinet Task LED + Brushed Brass Hanging Rod
    bMill.addChamferBox('wood', cabHex, ww - 0.04, 0.56, 0.34, 0.010, 0, 1.62, -0.01);
    bMill.addRoutedCrownMolding('wood', cabHex, ww + 0.04, 0.072, 0.046, 0, 1.93, 0.17);
    for (const cx of [-0.52, -0.16, 0.50]) {
      const dw = cx > 0 ? 0.44 : 0.33;
      bMill.addRoutedShakerDoor('wood', cabHex, '#1e3040', dw, 0.50, 0.024, 0.042, cx, 1.62, 0.165);
      bMep.addCylinder('metal', brassHex, 0.008, 0.008, 0.12, 10, cx > 0 ? 0.32 : cx + 0.11, 1.48, 0.19);
    }
    bMep.addCylinder('metal', brassHex, 0.013, 0.013, 0.44, 12, 0.22, 1.38, 0.04, 0, 0, Math.PI * 0.5);
    bMep.addBox('emissive', '#fff3cf', ww - 0.18, 0.010, 0.024, 0, 1.335, 0.06);
  } else {
    // 60" (`1.52m`) Ogee Maple Butcher-Block Linen Sorting & Folding Island w/ 3 Pull-Out Canvas Hamper Bays
    const iw = 1.52;
    const id = 0.78;
    bMill.addBox('wood', '#1c2b3a', iw - 0.10, 0.09, id - 0.12, 0, 0.045, 0);
    bMill.addChamferBox('wood', cabHex, iw - 0.04, 0.77, id - 0.06, 0.012, 0, 0.475, 0);
    bMill.addRoutedOgeeSlab('wood', '#c99860', iw + 0.04, 0.048, id + 0.04, 0.013, 0, 0.884, 0);
    for (const hx of [-0.47, 0, 0.47]) {
      // Tilt-out Shaker hamper frame w/ natural canvas liner bag & brass cup pull
      bMill.addRoutedShakerDoor('wood', cabHex, '#efeae0', 0.44, 0.66, 0.030, 0.052, hx, 0.46, id * 0.5 - 0.015, 0.08, 0, 0);
      bMep.addChamferBox('metal', brassHex, 0.13, 0.020, 0.028, 0.004, hx, 0.73, id * 0.5 + 0.028);
    }
    // Steam iron & folded linen stack on ogee butcher-block top
    for (let t = 0; t < 3; t++) {
      bMill.addBevelBox('matte', t % 2 === 0 ? '#e2e8f0' : '#f8fafc', 0.34, 0.042, 0.38, 0.010, -0.36, 0.93 + t * 0.044, 0);
    }
    bMep.addChamferBox('metal', '#cbd5e1', 0.13, 0.016, 0.26, 0.016, 0.34, 0.918, 0.02);
    bMill.addBevelBox('matte', '#2563eb', 0.11, 0.085, 0.22, 0.018, 0.34, 0.968, 0.03);
  }

  const sockets: PartSocket[] = [
    makeSocket('laundry_wet_wall_plug', 'plumbing_wet_wall', 'plug', 'Washer Outlet Box PEX Stops & 2" Standpipe', 'IPC 406.2 Laundry Standpipe & 4" Exhaust', [0, 0.78, -0.24], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('laundry_240v_plug', 'electrical_service_wall', 'plug', '30A 240V Dryer & 20A GFCI Laundry Branch', 'NEMA 14-30R + NEC 210.11(C)(2)', [0.18, 0.58, -0.24], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('laundry_subfloor_plug', 'subfloor_joist_bay', 'plug', 'Laundry Utility Station Subfloor Footprint', 'Waterproofed Tile / Pan Floor', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
  ];
  const vrmAnchors: VrmAnchor[] = [
    makeVrmAnchor('interact_point', 'rightHand', 'Laundry Scrub Sink, Folding Counter & Hose Valves', [0, 0.92, 0.42], [0, Math.PI, 0]),
    makeVrmAnchor('look_target', 'head', 'Laundry Utility Counter & 4" Dryer Exhaust Routing', [0, 1.05, -0.05]),
  ];

  bMill.flush(millGroup, mats, dGeo, 'house_laundry_mill');
  bMep.flush(mepGroup, mats, dGeo, 'house_laundry_mep');
  applyOptionalSkuScale(recipe, body, vrmAnchors, sockets, false);

  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    sockets,
    vrmAnchors,
    (_dt, _elapsed, explodeM) => {
      mepGroup.position.z = explodeM * 0.42;
      mepGroup.position.y = explodeM * 0.24;
    },
    false,
  );
}
