import * as THREE from 'three';
import { getDefaultKinematicConstraint } from '../../config/vrmKinematics';
import { GeneratedAssetHandle } from '../../families/types';
import { ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import {
  ConstructionBatcher,
  createConstructionMaterials,
  finalizeConstructionAsset,
  makeSocket,
} from './constructionCommon';

/** Helper: rectangular panel with true CW aperture holes (`det = +1`). */
function makePanelWithHolesGeo(
  width: number,
  height: number,
  thickness: number,
  openings: Array<{ cx: number; cy: number; w: number; h: number }>,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.5, -height * 0.5);
  shape.lineTo(width * 0.5, -height * 0.5);
  shape.lineTo(width * 0.5, height * 0.5);
  shape.lineTo(-width * 0.5, height * 0.5);
  shape.closePath();

  for (const op of openings) {
    const hole = new THREE.Path();
    hole.moveTo(op.cx - op.w * 0.5, op.cy - op.h * 0.5);
    hole.lineTo(op.cx - op.w * 0.5, op.cy + op.h * 0.5);
    hole.lineTo(op.cx + op.w * 0.5, op.cy + op.h * 0.5);
    hole.lineTo(op.cx + op.w * 0.5, op.cy - op.h * 0.5);
    hole.closePath();
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.translate(0, 0, -thickness * 0.5);
  return geo;
}

/**
 * 28. Home Depot Kitchen Appliances Aisle (`const_kitchen_appliances_v1`)
 *   - kind = 0: 36" French-Door Stainless Refrigerator w/ Recessed Water/Ice Dispenser & Freezer Drawer
 *   - kind = 1: 36" 5-Burner Pro Stainless Gas Range & Convection Oven w/ See-Through Door & Cast-Iron Grates
 *   - kind = 2: 24" Built-In Stainless Dishwasher w/ Top LED Cycle Bar & Acoustic Blanket
 */
export function buildKitchenAppliancesAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_kitchen_appliances_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('roundover');

  if (kind === 1) {
    // 36" 5-Burner Pro Gas Range & Convection Oven
    const rw = 0.914;
    const rd = 0.68;
    const rh = 0.915;
    // 4 heavy adjustable stainless leveling legs
    for (const [lx, lz] of [
      [-rw * 0.43, -rd * 0.41],
      [rw * 0.43, -rd * 0.41],
      [-rw * 0.43, rd * 0.41],
      [rw * 0.43, rd * 0.41],
    ]) {
      b.addCylinder('metal', '#b8c0c8', 0.028, 0.024, 0.09, 12, lx, 0.045, lz);
    }
    // Lower chassis & hollow oven cavity (visible through true window aperture!)
    b.addBox('metal', '#8e98a4', rw, 0.72, rd - 0.06, 0, 0.45, -0.02);
    b.addBox('matte', '#161b22', rw - 0.14, 0.44, 0.46, 0, 0.44, 0.04); // dark porcelain interior liner
    // Two chrome wire oven racks + warm convection cavity light inside!
    for (const ry of [0.36, 0.49]) {
      b.addBox('metal', '#dce3ea', rw - 0.18, 0.008, 0.38, 0, ry, 0.05);
      for (let bar = -4; bar <= 4; bar++) {
        b.addCylinder('metal', '#cfd6de', 0.003, 0.003, 0.38, 6, bar * 0.075, ry + 0.004, 0.05, Math.PI * 0.5, 0, 0);
      }
    }
    b.addCylinder('emissive', '#ffe4a3', 0.032, 0.032, 0.018, 12, 0, 0.62, -0.08, Math.PI * 0.5, 0, 0);

    // Oven door with TRUE rectangular viewing window hole + double-pane glass + pro tubular handle
    const doorGeo = makePanelWithHolesGeo(rw - 0.02, 0.54, 0.046, [
      { cx: 0, cy: 0.02, w: 0.58, h: 0.30 },
    ]);
    b.addGeo('metal', doorGeo, '#cfd6de', new THREE.Matrix4().makeTranslation(0, 0.44, rd * 0.5 - 0.015));
    b.addBox('matte', '#1e242c', 0.61, 0.33, 0.012, 0, 0.46, rd * 0.5 + 0.004);
    b.addBox('glass', '#dbeafe', 0.57, 0.29, 0.016, 0, 0.46, rd * 0.5 + 0.006);
    b.addCylinder('metal', '#e4eaf0', 0.016, 0.016, rw - 0.12, 14, 0, 0.65, rd * 0.5 + 0.055, 0, 0, Math.PI * 0.5);
    for (const sx of [-rw * 0.38, rw * 0.38]) {
      b.addCylinder('metal', '#9aa4b0', 0.014, 0.014, 0.055, 10, sx, 0.65, rd * 0.5 + 0.028, Math.PI * 0.5, 0, 0);
    }
    // Lower storage/warming drawer
    b.addBevelBox('metal', '#c4ccd4', rw - 0.02, 0.13, 0.036, 0.005, 0, 0.115, rd * 0.5 - 0.015);

    // Angled pro bullnose control manifold + 6 heavy die-cast metal knobs w/ red indicator bezels
    b.addBevelBox('metal', '#d4dce4', rw, 0.135, 0.08, 0.008, 0, 0.805, rd * 0.5 - 0.005, -0.16, 0, 0);
    for (let k = 0; k < 6; k++) {
      const kx = -0.35 + k * 0.14;
      b.addCylinder('matte', '#dc2626', 0.025, 0.025, 0.01, 14, kx, 0.805, rd * 0.5 + 0.038, Math.PI * 0.5 - 0.16, 0, 0);
      b.addCylinder('metal', '#dce3ea', 0.022, 0.022, 0.026, 16, kx, 0.805, rd * 0.5 + 0.052, Math.PI * 0.5 - 0.16, 0, 0);
      b.addBox('metal', '#475569', 0.006, 0.032, 0.012, kx, 0.808, rd * 0.5 + 0.064, -0.16, 0, 0);
    }

    // Recessed black porcelain cooktop pan + 5 brass sealed burners + continuous cast-iron grates
    b.addBox('matte', '#181d24', rw - 0.04, 0.03, rd - 0.10, 0, rh - 0.02, -0.02);
    const burners: Array<[number, number, number]> = [
      [-0.27, -0.16, 0.046],
      [-0.27, 0.13, 0.052],
      [0, -0.015, 0.066], // center 20,000 BTU dual-ring power wok burner
      [0.27, -0.16, 0.046],
      [0.27, 0.13, 0.052],
    ];
    for (const [bx, bz, br] of burners) {
      b.addCylinder('metal', '#d4a64a', br, br * 0.92, 0.022, 18, bx, rh, bz);
      b.addCylinder('matte', '#1f242c', br * 1.04, br * 1.04, 0.008, 18, bx, rh + 0.013, bz);
      b.addTorus('emissive', '#38bdf8', br * 0.96, 0.0035, 6, 18, bx, rh + 0.006, bz, Math.PI * 0.5, 0, 0);
    }
    // 3 continuous matte cast-iron grate sections
    for (const gx of [-0.28, 0, 0.28]) {
      const gw = 0.265;
      const gd = rd - 0.13;
      b.addBox('matte', '#232830', gw, 0.022, 0.02, gx, rh + 0.032, -0.02 - gd * 0.5 + 0.01);
      b.addBox('matte', '#232830', gw, 0.022, 0.02, gx, rh + 0.032, -0.02 + gd * 0.5 - 0.01);
      b.addBox('matte', '#232830', 0.02, 0.022, gd, gx - gw * 0.5 + 0.01, rh + 0.032, -0.02);
      b.addBox('matte', '#232830', 0.02, 0.022, gd, gx + gw * 0.5 - 0.01, rh + 0.032, -0.02);
      b.addBox('matte', '#232830', gw, 0.018, 0.016, gx, rh + 0.032, -0.02);
      b.addBox('matte', '#232830', 0.016, 0.018, gd, gx, rh + 0.032, -0.02);
    }
    // Stainless island trim riser backguard with vent slots
    b.addBevelBox('metal', '#cbd2d9', rw, 0.15, 0.055, 0.006, 0, rh + 0.065, -rd * 0.5 + 0.035);
    for (let v = -5; v <= 5; v++) {
      b.addBox('matte', '#1e242c', 0.048, 0.012, 0.06, v * 0.074, rh + 0.105, -rd * 0.5 + 0.035);
    }
  } else if (kind === 2) {
    // 24" Built-In Stainless Dishwasher
    const dw = 0.608;
    const dd = 0.61;
    const dh = 0.86;
    // Recessed dark acoustic bitumen insulation blanket around tub + stainless collar
    b.addBox('matte', '#262b33', dw - 0.03, dh - 0.12, dd - 0.08, 0, 0.46, -0.02);
    b.addBox('metal', '#94a0ac', dw - 0.04, dh - 0.14, 0.04, 0, 0.46, dd * 0.5 - 0.06);
    // Recessed toe-kick & leveling feet
    b.addBox('matte', '#181d24', dw - 0.02, 0.10, dd - 0.10, 0, 0.05, -0.03);
    // Brushed stainless front door + top touch control fascia + recessed pocket/bar handle
    b.addBevelBox('metal', '#d0d7df', dw, dh - 0.115, 0.042, 0.006, 0, 0.475, dd * 0.5 - 0.02);
    b.addBox('matte', '#1e242c', dw - 0.01, 0.038, 0.044, 0, dh - 0.022, dd * 0.5 - 0.02);
    // Glowing top-edge cycle indicator LEDs
    for (let i = 0; i < 4; i++) {
      b.addBox('emissive', i === 0 ? '#34d399' : '#38bdf8', 0.022, 0.006, 0.048, -0.14 + i * 0.042, dh - 0.022, dd * 0.5 - 0.02);
    }
    // Sleek pro tubular bar handle
    b.addCylinder('metal', '#e4eaf0', 0.013, 0.013, dw - 0.10, 12, 0, dh - 0.11, dd * 0.5 + 0.036, 0, 0, Math.PI * 0.5);
    b.addCylinder('metal', '#9aa4b0', 0.011, 0.011, 0.04, 10, -dw * 0.36, dh - 0.11, dd * 0.5 + 0.015, Math.PI * 0.5, 0, 0);
    b.addCylinder('metal', '#9aa4b0', 0.011, 0.011, 0.04, 10, dw * 0.36, dh - 0.11, dd * 0.5 + 0.015, Math.PI * 0.5, 0, 0);
    // Rear corrugated grey drain hose loop + braided stainless supply line
    b.addTube(
      'matte',
      '#64748b',
      [
        [-0.18, 0.12, -dd * 0.5 + 0.04],
        [-0.22, 0.68, -dd * 0.5 - 0.03],
        [-0.08, 0.72, -dd * 0.5 - 0.03],
        [-0.04, 0.24, -dd * 0.5 - 0.02],
      ],
      0.014,
      18,
      8,
    );
  } else {
    // 36" French-Door Stainless Refrigerator w/ Recessed Ice/Water Dispenser & Freezer Drawer
    const fw = 0.914;
    const fd = 0.78;
    const fh = 1.78;
    // Charcoal steel cabinet carcass & louvered base grille
    b.addBox('matte', '#2a3038', fw - 0.012, fh - 0.05, fd - 0.09, 0, (fh - 0.05) * 0.5 + 0.03, -0.045);
    b.addBox('matte', '#161b22', fw - 0.03, 0.06, fd - 0.10, 0, 0.03, -0.03);
    // Top hinge caps
    b.addBevelBox('matte', '#2a3038', 0.11, 0.032, 0.18, 0.006, -fw * 0.42, fh - 0.01, fd * 0.5 - 0.12);
    b.addBevelBox('matte', '#2a3038', 0.11, 0.032, 0.18, 0.006, fw * 0.42, fh - 0.01, fd * 0.5 - 0.12);

    // Lower pull-out brushed-stainless freezer drawer
    const fzH = 0.54;
    b.addBevelBox('metal', '#cfd6de', fw - 0.008, fzH, 0.068, 0.008, 0, 0.065 + fzH * 0.5, fd * 0.5 - 0.035);
    b.addCylinder('metal', '#e6ecf2', 0.015, 0.015, fw - 0.16, 14, 0, 0.065 + fzH - 0.085, fd * 0.5 + 0.042, 0, 0, Math.PI * 0.5);
    for (const sx of [-fw * 0.36, fw * 0.36]) {
      b.addCylinder('metal', '#94a0ac', 0.012, 0.012, 0.048, 10, sx, 0.065 + fzH - 0.085, fd * 0.5 + 0.015, Math.PI * 0.5, 0, 0);
    }

    // Right French door (solid beveled brushed stainless)
    const upH = 1.11;
    const upY = 0.63 + upH * 0.5;
    const doorW = fw * 0.5 - 0.008;
    b.addBevelBox('metal', '#cfd6de', doorW, upH, 0.068, 0.008, fw * 0.25 + 0.002, upY, fd * 0.5 - 0.035);

    // Left French door with TRUE recessed ice & filtered water dispenser cutout!
    const leftDoorGeo = makePanelWithHolesGeo(doorW, upH, 0.068, [
      { cx: -0.02, cy: -0.05, w: 0.22, h: 0.32 },
    ]);
    b.addGeo('metal', leftDoorGeo, '#cfd6de', new THREE.Matrix4().makeTranslation(-fw * 0.25 - 0.002, upY, fd * 0.5 - 0.035));
    // Recessed charcoal dispenser alcove, stainless paddle lever, ice chute, drip grate & LED readout
    const dx = -fw * 0.25 - 0.022;
    const dy = upY - 0.05;
    b.addBox('matte', '#181d24', 0.23, 0.33, 0.024, dx, dy, fd * 0.5 - 0.062);
    b.addBox('matte', '#222830', 0.22, 0.048, 0.05, dx, dy + 0.135, fd * 0.5 - 0.026);
    b.addBox('emissive', '#7dd3fc', 0.12, 0.014, 0.008, dx, dy + 0.135, fd * 0.5 + 0.001); // 37°F / 0°F digital display
    b.addCylinder('metal', '#cbd2d9', 0.028, 0.022, 0.035, 12, dx, dy + 0.085, fd * 0.5 - 0.035); // ice/water chute nozzle
    b.addBox('metal', '#aeb6be', 0.085, 0.12, 0.01, dx, dy - 0.01, fd * 0.5 - 0.044, -0.14, 0, 0); // push paddle
    b.addBox('metal', '#94a0ac', 0.21, 0.014, 0.052, dx, dy - 0.15, fd * 0.5 - 0.028); // stainless drip grate

    // Twin vertical brushed-stainless French-door handles
    for (const hx of [-0.046, 0.046]) {
      b.addCylinder('metal', '#e6ecf2', 0.015, 0.015, 0.78, 14, hx, upY - 0.02, fd * 0.5 + 0.044);
      b.addCylinder('metal', '#94a0ac', 0.012, 0.012, 0.048, 10, hx, upY + 0.31, fd * 0.5 + 0.016, Math.PI * 0.5, 0, 0);
      b.addCylinder('metal', '#94a0ac', 0.012, 0.012, 0.048, 10, hx, upY - 0.35, fd * 0.5 + 0.016, Math.PI * 0.5, 0, 0);
    }
  }

  b.flush(body, mats, dGeo, 'kitchen_appliances');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('appliance_wet_plug', 'plumbing_wet_wall', 'plug', 'Ice-Maker / Dishwasher Supply & Gas Line', '3" PVC DWV + PEX-A Manifold Bay', [0, 0.35, -0.34], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('appliance_elec_plug', 'electrical_service_wall', 'plug', '120V/240V Dedicated Appliance Branch', 'NEC 200A Load Center & Romex Bay', [0.22, 0.25, -0.34], [0, 0, -1], 'const_house_kit_v1'),
  ]);
}

/**
 * 29. Home Depot Ceiling Fan, Chandelier & Security Lighting Aisle (`const_lighting_ceiling_fan_v1`)
 *   - kind = 0: 52" 5-Blade Craftsman Ceiling Fan w/ Live Spinning Walnut Blades & Warm LED Bowl (on display gantry)
 *   - kind = 1: 5-Light Brushed-Brass & Frosted-Glass Dining Chandelier (on showroom stand)
 *   - kind = 2: Twin-Head Motion-Sensor Outdoor LED Security Floodlight & Craftsman Coach Lantern Display
 */
export function buildLightingCeilingFanAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_lighting_ceiling_fan_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('roundover');
  let rotorGroup: THREE.Group | null = null;

  if (kind === 1) {
    // Showroom Timber & Steel Overhead Display Arch holding a 5-Light Brushed-Brass Chandelier
    b.addBevelBox('matte', '#222830', 0.68, 0.045, 0.56, 0.008, 0, 0.0225, 0);
    b.addBox('metal', '#2a3038', 0.055, 1.56, 0.055, -0.28, 0.80, -0.20);
    b.addBox('metal', '#2a3038', 0.055, 1.56, 0.055, 0.28, 0.80, -0.20);
    b.addBox('wood', '#a57c50', 0.68, 0.06, 0.36, 0, 1.58, -0.06); // ceiling canopy beam

    // Brushed-brass ceiling canopy, hanging chain & Lathe center spindle column
    const cy = 1.55;
    b.addCylinder('metal', '#d4a64a', 0.075, 0.065, 0.032, 18, 0, cy - 0.016, 0);
    for (let c = 0; c < 4; c++) {
      b.addTorus('metal', '#d4a64a', 0.016, 0.004, 6, 12, 0, cy - 0.055 - c * 0.028, 0, 0, (c % 2) * Math.PI * 0.5, 0);
    }
    b.addLathe(
      'metal',
      '#d4a64a',
      [
        [0.012, 0],
        [0.044, 0.04],
        [0.022, 0.14],
        [0.034, 0.24],
        [0.016, 0.34],
      ],
      18,
      0,
      1.06,
      0,
    );
    // 5 curved TubeGeometry brass arms + glowing frosted glass cylinder shades
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      b.addTube(
        'metal',
        '#d4a64a',
        [
          [cos * 0.03, 1.11, sin * 0.03],
          [cos * 0.15, 1.03, sin * 0.15],
          [cos * 0.27, 1.08, sin * 0.27],
          [cos * 0.29, 1.16, sin * 0.29],
        ],
        0.008,
        14,
        8,
      );
      b.addCylinder('metal', '#c89b3c', 0.032, 0.024, 0.028, 14, cos * 0.29, 1.17, sin * 0.29);
      b.addCylinder('emissive', '#fff3cc', 0.046, 0.042, 0.125, 16, cos * 0.29, 1.245, sin * 0.29);
      b.addCylinder('glass', '#ffffff', 0.052, 0.048, 0.135, 16, cos * 0.29, 1.248, sin * 0.29);
    }
  } else if (kind === 2) {
    // Exterior Lighting Showroom Kiosk: Twin-Head PIR LED Security Floodlight + Craftsman Coach Sconce
    b.addBevelBox('matte', '#222830', 0.72, 0.05, 0.34, 0.008, 0, 0.025, 0);
    b.addBox('wood', '#4d6473', 0.68, 1.18, 0.075, 0, 0.64, -0.02); // clapboard siding display wall
    b.addBox('matte', '#f8f6f2', 0.72, 0.05, 0.11, 0, 1.24, -0.02); // display crown trim

    // Top: Twin-head architectural bronze motion-sensor LED security floodlight
    b.addCylinder('metal', '#2c2623', 0.068, 0.068, 0.034, 16, 0, 1.00, 0.035, Math.PI * 0.5, 0, 0);
    // 180° PIR motion detector pod below junction plate
    b.addBox('metal', '#2c2623', 0.052, 0.04, 0.07, 0, 0.91, 0.07);
    b.addCylinder('matte', '#f8fafc', 0.024, 0.020, 0.026, 12, 0, 0.905, 0.105, Math.PI * 0.4, 0, 0);
    for (const sx of [-1, 1]) {
      b.addCylinder('metal', '#38302c', 0.012, 0.012, 0.09, 8, sx * 0.07, 1.02, 0.075, 0.3, sx * 0.45, 0);
      b.addBevelBox('metal', '#2c2623', 0.135, 0.095, 0.062, 0.008, sx * 0.13, 1.03, 0.115, 0.25, -sx * 0.28, 0);
      b.addBox('emissive', '#f8fafc', 0.11, 0.07, 0.012, sx * 0.135, 1.025, 0.145, 0.25, -sx * 0.28, 0);
    }

    // Bottom: Warm Craftsman Seeded-Glass Coach Wall Lantern + House Number Plaque
    const lx = -0.15;
    const ly = 0.56;
    b.addBox('metal', '#1e242c', 0.12, 0.19, 0.024, lx, ly, 0.03);
    b.addBox('metal', '#1e242c', 0.03, 0.03, 0.09, lx, ly + 0.06, 0.075);
    b.addCone('metal', '#1e242c', 0.115, 0.065, 4, lx, ly + 0.10, 0.11, 0, Math.PI * 0.25, 0);
    b.addBox('emissive', '#ffe59e', 0.082, 0.14, 0.082, lx, ly - 0.005, 0.11);
    b.addBox('glass', '#fef3c7', 0.11, 0.16, 0.11, lx, ly - 0.005, 0.11);
    b.addBox('metal', '#1e242c', 0.12, 0.022, 0.12, lx, ly - 0.09, 0.11);
    // Brushed brass address plaque beside lantern
    b.addBevelBox('matte', '#f8f6f2', 0.20, 0.11, 0.02, 0.004, 0.16, 0.56, 0.028);
    b.addBox('metal', '#d4a64a', 0.14, 0.036, 0.008, 0.16, 0.56, 0.04);
  } else {
    // 52" 5-Blade Craftsman Brushed-Nickel & Walnut Ceiling Fan w/ Live Spinning Blades!
    // Grounded showroom ceiling-beam gantry so the full 1.32m blade sweep spins cleanly above y = 0
    b.addBevelBox('matte', '#222830', 0.62, 0.045, 0.52, 0.008, 0, 0.0225, 0);
    b.addCylinder('metal', '#2a3038', 0.026, 0.026, 1.54, 12, 0, 0.79, -0.21);
    b.addBox('metal', '#2a3038', 0.05, 0.34, 0.05, 0, 0.18, -0.14, 0.48, 0, 0);
    b.addBox('wood', '#a57c50', 0.42, 0.055, 0.44, 0, 1.56, -0.05); // overhead joist mount block

    // Ceiling canopy bell, downrod, motor collar & frosted warm-LED glass bowl
    const fanY = 1.30;
    b.addLathe(
      'metal',
      '#c8d0d8',
      [
        [0.082, 0.06],
        [0.072, 0.03],
        [0.032, 0.0],
      ],
      20,
      0,
      1.47,
      0,
    );
    b.addCylinder('metal', '#b8c0c8', 0.014, 0.014, 0.16, 10, 0, 1.40, 0); // downrod
    b.addCylinder('metal', '#cfd6de', 0.135, 0.142, 0.082, 24, 0, fanY + 0.02, 0); // motor drum
    b.addTorus('matte', '#2a3038', 0.138, 0.007, 8, 24, 0, fanY + 0.045, 0, Math.PI * 0.5, 0, 0);
    // Frosted alabaster Lathe light bowl + warm 2700K LED glow + twin beaded pull chains
    b.addLathe(
      'emissive',
      '#ffebb3',
      [
        [0.005, -0.095],
        [0.068, -0.082],
        [0.105, -0.045],
        [0.112, 0.0],
      ],
      22,
      0,
      fanY - 0.02,
      0,
    );
    b.addCylinder('metal', '#cfd6de', 0.022, 0.016, 0.022, 12, 0, fanY - 0.12, 0); // finial nut
    for (const px of [-0.038, 0.038]) {
      b.addCylinder('metal', '#cbd2d9', 0.0025, 0.0025, 0.18, 6, px, fanY - 0.18, 0.02);
      b.addLathe('wood', '#6d452a', [[0.001, 0], [0.011, 0.018], [0.006, 0.038]], 10, px, fanY - 0.29, 0.02);
    }

    // Live spinning 5-blade rotor assembly (52" = 1.32m diameter)
    const rg = new THREE.Group();
    rg.name = 'ceiling_fan_rotor';
    rg.position.set(0, fanY + 0.005, 0);
    const rb = new ConstructionBatcher('roundover');
    rb.addCylinder('metal', '#bcc4cc', 0.11, 0.11, 0.022, 20, 0, 0, 0);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const rArm = 0.165;
      const rBlade = 0.41;
      // Die-cast nickel blade iron bracket
      rb.addBox(
        'metal',
        '#cfd6de',
        0.11,
        0.012,
        0.048,
        Math.cos(a) * rArm,
        0,
        Math.sin(a) * rArm,
        0.18,
        -a,
        0,
      );
      // Tapered reversible walnut paddle blade (pitched 12° for authentic airflow!)
      rb.addBevelBox(
        'wood',
        '#7a4e2d',
        0.48,
        0.012,
        0.135,
        0.004,
        Math.cos(a) * rBlade,
        0.004,
        Math.sin(a) * rBlade,
        0.21,
        -a,
        0,
      );
    }
    rb.flush(rg, mats, dGeo, 'fan_blades');
    body.add(rg);
    rotorGroup = rg;
  }

  b.flush(body, mats, dGeo, 'lighting_ceiling_fan');
  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    [
      makeSocket('fan_elec_plug', 'electrical_service_wall', 'plug', 'Ceiling Fan Rated Junction Box Lead', 'NEC 200A Load Center & Romex Bay', [0, 1.48, 0], [0, 1, 0], 'const_house_kit_v1'),
      makeSocket('fan_truss_plug', 'roof_truss_bearing', 'plug', 'Ceiling Joist Fan Brace Mount', 'Hurricane-Tie Timber Truss Rail', [0, 1.56, -0.05], [0, 1, 0], 'const_house_kit_v1'),
    ],
    [],
    rotorGroup ? (dt) => { rotorGroup!.rotation.y += dt * 4.2; } : undefined,
    Boolean(rotorGroup),
  );
}

/**
 * 30. Home Depot 72" Heavy-Duty Garage Rack, Black/Yellow Totes & Closet Organizer (`const_garage_rack_shelving_v1`)
 *   - kind = 0: 72" Welded Black/Orange 4-Tier Steel Garage Rack loaded w/ Black & Yellow Snap-Lid Storage Totes
 *   - kind = 1: Walk-In White Shaker Closet Organizer Tower, Cubbies & Chrome Garment Rods
 *   - kind = 2: Modular Garage Slatwall Track, Hanging Cord/Hose J-Hooks & Parts Bins
 */
export function buildGarageRackShelvingAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_garage_rack_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('chamfer');

  if (kind === 1) {
    // Walk-In White Shaker Closet Organizer System (1.82m wide × 1.98m tall)
    const cw = 0.62;
    const cd = 0.42;
    const ch = 1.98;
    // Central floor-standing Shaker tower
    b.addBox('wood', '#f4f3ef', 0.024, ch, cd, -cw * 0.5, ch * 0.5, 0);
    b.addBox('wood', '#f4f3ef', 0.024, ch, cd, cw * 0.5, ch * 0.5, 0);
    b.addBox('wood', '#eae8e1', cw, ch, 0.018, 0, ch * 0.5, -cd * 0.5 + 0.009);
    b.addBox('wood', '#e8e6df', cw, 0.075, cd - 0.03, 0, 0.0375, -0.01); // toe kick
    // 2 lower Shaker drawers w/ brushed brass pulls + 4 upper cubby shelves
    for (let dr = 0; dr < 2; dr++) {
      const dy = 0.19 + dr * 0.23;
      b.addBevelBox('wood', '#f8f7f3', cw - 0.03, 0.21, 0.024, 0.004, 0, dy, cd * 0.5 + 0.008);
      b.addCylinder('metal', '#d4a64a', 0.007, 0.007, 0.14, 8, 0, dy, cd * 0.5 + 0.034, 0, 0, Math.PI * 0.5);
    }
    for (const sy of [0.54, 0.89, 1.24, 1.59, 1.968]) {
      b.addBox('wood', '#f4f3ef', cw, 0.024, cd, 0, sy, 0);
    }
    // Folded sweaters/linens & storage basket inside tower cubbies
    b.addBevelBox('wood', '#b88b55', 0.44, 0.22, 0.34, 0.012, 0, 0.67, 0.01); // woven rattan basket
    b.addBevelBox('matte', '#475569', 0.38, 0.075, 0.30, 0.014, 0, 0.94, 0.02);
    b.addBevelBox('matte', '#cbd5e1', 0.38, 0.075, 0.30, 0.014, 0, 1.02, 0.02);

    // Flanking left & right top shelves, side end panels & chrome garment hanging rods!
    const wingW = 0.56;
    for (const side of [-1, 1]) {
      const wx = side * (cw * 0.5 + wingW * 0.5);
      const endX = side * (cw * 0.5 + wingW);
      b.addBox('wood', '#f4f3ef', 0.024, ch, cd, endX, ch * 0.5, 0);
      b.addBox('wood', '#f4f3ef', wingW, 0.024, cd, wx, 1.72, 0);
      b.addBox('wood', '#f4f3ef', wingW, 0.024, cd, wx, 0.09, 0); // lower shoe shelf
      b.addCylinder('metal', '#dfe5ec', 0.015, 0.015, wingW, 12, wx, 1.62, 0.02, 0, 0, Math.PI * 0.5);
      if (side === -1) {
        // Double-hang lower chrome rod on left side
        b.addBox('wood', '#f4f3ef', wingW, 0.022, cd, wx, 0.94, 0);
        b.addCylinder('metal', '#dfe5ec', 0.015, 0.015, wingW, 12, wx, 0.85, 0.02, 0, 0, Math.PI * 0.5);
      }
      // Wooden coat hangers on upper rod
      for (let h = -1; h <= 1; h++) {
        const hx = wx + h * 0.14;
        b.addTorus('metal', '#cfd6de', 0.022, 0.003, 6, 12, hx, 1.625, 0.02, 0, Math.PI * 0.5, 0);
        b.addBox('wood', '#cfa56d', 0.014, 0.02, 0.36, hx, 1.56, 0.02);
      }
    }
  } else if (kind === 2) {
    // Pro Garage Wall Slatwall Track, J-Hooks, Coiled Hose/Cord & Clip-On Hardware Bins
    b.addBevelBox('matte', '#1e242c', 1.44, 0.045, 0.44, 0.008, 0, 0.0225, 0);
    for (const sx of [-0.64, 0.64]) {
      b.addBox('metal', '#242932', 0.05, 1.62, 0.05, sx, 0.83, -0.14);
    }
    // Extruded grey PVC/aluminum slatwall channels
    for (let r = 0; r < 6; r++) {
      const ry = 0.52 + r * 0.185;
      b.addBox('matte', '#64707d', 1.34, 0.155, 0.026, 0, ry, -0.11);
      b.addBox('metal', '#2a3038', 1.34, 0.018, 0.032, 0, ry + 0.08, -0.11);
    }
    // Orange rubber-dipped heavy J-hooks holding coiled green garden hose & orange extension cord
    for (const [hx, col] of [[-0.40, '#16a34a'], [0.0, '#f97316']] as const) {
      b.addBox('metal', '#1e242c', 0.06, 0.14, 0.02, hx, 1.24, -0.09);
      b.addTube('matte', '#ea580c', [[hx, 1.20, -0.08], [hx, 1.18, 0.08], [hx, 1.27, 0.11]], 0.012, 10, 8);
      b.addTorus('matte', col, 0.16, 0.024, 10, 24, hx, 1.05, 0.01);
      b.addTorus('matte', col, 0.14, 0.022, 10, 22, hx, 1.05, 0.045);
    }
    // 4 clip-on yellow & red open-front hardware parts bins
    for (let bi = 0; bi < 4; bi++) {
      const bx = 0.30 + (bi % 2) * 0.19;
      const by = 0.88 + Math.floor(bi / 2) * 0.24;
      b.addBevelBox('matte', bi % 2 === 0 ? '#facc15' : '#dc2626', 0.16, 0.13, 0.19, 0.008, bx, by, 0.0);
      b.addBox('metal', '#b8c0c8', 0.11, 0.04, 0.12, bx, by + 0.02, 0.0); // fasteners inside bin
    }
  } else {
    // Iconic 72" (1.83m wide × 1.83m tall × 0.61m deep) Welded Black/Orange 4-Tier Steel Garage Rack
    // Loaded with 6 Signature Black & Yellow Heavy-Duty Snap-Lid Storage Totes!
    const rw = 1.83;
    const rd = 0.61;
    const rh = 1.83;
    // 4 heavy perforated steel upright posts + floor anchor footplates + diagonal welded end-frame trusses
    for (const sx of [-rw * 0.5 + 0.03, rw * 0.5 - 0.03]) {
      for (const sz of [-rd * 0.5 + 0.03, rd * 0.5 - 0.03]) {
        b.addBox('metal', '#1f242c', 0.052, rh, 0.052, sx, rh * 0.5, sz);
        b.addBox('metal', '#2c333d', 0.095, 0.014, 0.095, sx, 0.007, sz);
      }
      for (const hy of [0.22, 0.92, 1.66]) {
        b.addBox('metal', '#1f242c', 0.032, 0.032, rd - 0.06, sx, hy, 0);
      }
      b.addBox('metal', '#262c36', 0.026, 0.86, 0.026, sx, 0.56, 0, 0.58, 0, 0);
      b.addBox('metal', '#262c36', 0.026, 0.86, 0.026, sx, 1.28, 0, -0.58, 0, 0);
    }

    const shelfYs = [0.18, 0.72, 1.26, 1.78];
    for (const sy of shelfYs) {
      // Safety-orange stepped Z-beams front & back + galvanized wire-grid deck
      b.addBox('matte', '#f97316', rw - 0.06, 0.072, 0.036, 0, sy, rd * 0.5 - 0.026);
      b.addBox('matte', '#f97316', rw - 0.06, 0.072, 0.036, 0, sy, -rd * 0.5 + 0.026);
      b.addBox('metal', '#94a0ac', rw - 0.12, 0.016, rd - 0.08, 0, sy + 0.028, 0);
    }

    // Helper: Iconic Home Depot 27-Gallon Black Ribbed Tote w/ Yellow Recessed Snap-On Lid!
    const addBlackYellowTote = (tx: number, ty: number, tz: number) => {
      b.addBevelBox('matte', '#171b21', 0.48, 0.31, 0.48, 0.016, tx, ty + 0.155, tz);
      // Exterior vertical reinforcement ribs on black tote walls
      for (const rx of [-0.14, 0, 0.14]) {
        b.addBox('matte', '#222830', 0.024, 0.26, 0.495, tx + rx, ty + 0.15, tz);
      }
      // Iconic bright yellow snap-on lid with molded tie-down channels
      b.addBevelBox('matte', '#facc15', 0.52, 0.044, 0.52, 0.01, tx, ty + 0.32, tz);
      b.addBox('matte', '#eab308', 0.42, 0.014, 0.11, tx, ty + 0.345, tz - 0.11);
      b.addBox('matte', '#eab308', 0.42, 0.014, 0.11, tx, ty + 0.345, tz + 0.11);
    };

    // Shelf 1 (bottom): 3 Black & Yellow Totes side-by-side
    for (const tx of [-0.56, 0, 0.56]) {
      addBlackYellowTote(tx, shelfYs[0] + 0.036, 0);
    }
    // Shelf 2 (mid-lower): 2 Black & Yellow Totes + Red Mechanic Tool Box
    addBlackYellowTote(-0.56, shelfYs[1] + 0.036, 0);
    addBlackYellowTote(0, shelfYs[1] + 0.036, 0);
    b.addBevelBox('metal', '#dc2626', 0.46, 0.24, 0.28, 0.01, 0.56, shelfYs[1] + 0.156, 0.04);
    b.addCylinder('metal', '#cfd6de', 0.01, 0.01, 0.22, 8, 0.56, shelfYs[1] + 0.295, 0.04, 0, 0, Math.PI * 0.5);

    // Shelf 3 (mid-upper): 1 Black & Yellow Tote + 2 Paint Cans + Cardboard Moving Box
    addBlackYellowTote(-0.56, shelfYs[2] + 0.036, 0);
    b.addCylinder('metal', '#cfd6de', 0.088, 0.088, 0.195, 16, -0.08, shelfYs[2] + 0.135, 0.06);
    b.addCylinder('metal', '#cfd6de', 0.088, 0.088, 0.195, 16, 0.13, shelfYs[2] + 0.135, 0.06);
    b.addBevelBox('wood', '#b9935e', 0.44, 0.34, 0.44, 0.008, 0.56, shelfYs[2] + 0.206, 0);
    b.addBox('matte', '#f97316', 0.442, 0.048, 0.008, 0.56, shelfYs[2] + 0.22, 0.221); // flush Home Depot box stripe
  }

  b.flush(body, mats, dGeo, 'garage_rack_shelving');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('rack_floor_plug', 'subfloor_joist_bay', 'plug', 'Floor Footplate Anchor Bolts', '3/4" Tongue-and-Groove Deck', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
    makeSocket('rack_wall_plug', 'wall_framing_plate', 'plug', 'Anti-Tip Stud Wall Lag Tie', 'IRC 2x4 @ 16" OC Stud Plate', [0, 1.45, -0.28], [0, 0, -1], 'const_house_kit_v1'),
  ]);
}

/**
 * 31. Home Depot Outdoor Power, Pressure Washer & Lawn Care Aisle (`const_lawn_pressure_washer_v1`)
 *   - kind = 0: 3200 PSI Wheeled Gas/Pro Pressure Washer w/ Brass Triplex Pump, 5 Quick-Nozzles, Coiled Hose & Trigger Wand
 *   - kind = 1: 21" Cordless Brushless Self-Propelled Walk-Behind Lawn Mower w/ Grass Catcher Bag
 *   - kind = 2: 40V Cordless String Trimmer & Jet Axial Leaf Blower Kit
 */
export function buildLawnPressureWasherAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_lawn_pressure_washer_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('chamfer');

  if (kind === 1) {
    // 21" Cordless Self-Propelled Brushless Lawn Mower w/ Rear Catcher Bag
    // Sculpted circular 21" (0.54m) steel mulching deck + front battery bay + side chute
    b.addCylinder('matte', '#16a34a', 0.285, 0.295, 0.115, 28, 0, 0.105, 0.08);
    b.addBevelBox('matte', '#1e242c', 0.44, 0.085, 0.78, 0.014, 0, 0.095, -0.02);
    // Brushless battery powerhead w/ tinted clear battery lid
    b.addBevelBox('matte', '#15803d', 0.28, 0.15, 0.30, 0.018, 0, 0.21, 0.06);
    b.addBevelBox('glass', '#d9f99d', 0.22, 0.065, 0.20, 0.01, 0, 0.265, 0.08, 0.15, 0, 0);
    b.addBox('matte', '#84cc16', 0.08, 0.075, 0.14, -0.05, 0.22, 0.08); // visible 56V battery pack
    b.addBox('matte', '#84cc16', 0.08, 0.075, 0.14, 0.05, 0.22, 0.08);

    // 4 treaded mower wheels (8" front, 10" high-wheel rear drive)
    for (const sx of [-0.255, 0.255]) {
      b.addTorus('matte', '#161a20', 0.078, 0.024, 10, 20, sx, 0.102, 0.31, 0, Math.PI * 0.5, 0);
      b.addCylinder('matte', '#84cc16', 0.058, 0.058, 0.036, 14, sx, 0.102, 0.31, 0, 0, Math.PI * 0.5);
      b.addTorus('matte', '#161a20', 0.102, 0.028, 10, 22, sx, 0.130, -0.28, 0, Math.PI * 0.5, 0);
      b.addCylinder('matte', '#84cc16', 0.076, 0.076, 0.04, 16, sx, 0.130, -0.28, 0, 0, Math.PI * 0.5);
    }

    // Rear fabric grass catcher bag with rigid black top handle
    b.addBevelBox('matte', '#1f242c', 0.36, 0.28, 0.42, 0.024, 0, 0.26, -0.48, -0.10, 0, 0);
    b.addBox('matte', '#111827', 0.14, 0.03, 0.18, 0, 0.415, -0.46);

    // Angled tubular push handle rails + foam upper grip + green self-propel bail bar
    for (const sx of [-0.21, 0.21]) {
      b.addCylinder('metal', '#2a3038', 0.014, 0.014, 1.08, 10, sx, 0.60, -0.58, -0.68, 0, 0);
    }
    b.addCylinder('matte', '#161a20', 0.017, 0.017, 0.44, 12, 0, 1.02, -0.92, 0, 0, Math.PI * 0.5);
    b.addCylinder('matte', '#84cc16', 0.011, 0.011, 0.40, 10, 0, 1.05, -0.89, 0, 0, Math.PI * 0.5); // bail lever
  } else if (kind === 2) {
    // 40V Cordless String Trimmer & Jet Axial Leaf Blower Kit on Garage Display Pad
    b.addBevelBox('matte', '#1e242c', 0.76, 0.036, 0.48, 0.008, 0, 0.018, 0);

    // Left: 40V Straight-Shaft Brushless String Trimmer resting on angled stand cradle
    b.addBox('metal', '#2c333d', 0.04, 0.34, 0.04, -0.18, 0.19, -0.06);
    b.addCylinder('metal', '#cfd6de', 0.014, 0.014, 1.38, 10, -0.18, 0.44, 0.02, 1.04, 0, 0);
    // Rear battery motor housing + D-loop front handle + bump-feed trimmer head & safety guard
    b.addBevelBox('matte', '#dc2626', 0.13, 0.15, 0.22, 0.014, -0.18, 0.78, -0.56, 1.04, 0, 0);
    b.addBox('matte', '#181d24', 0.11, 0.08, 0.13, -0.18, 0.84, -0.64, 1.04, 0, 0); // 40V battery
    b.addTorus('matte', '#181d24', 0.065, 0.014, 8, 16, -0.18, 0.54, -0.16, 0.5, 0, 0); // D-loop grip
    b.addCylinder('matte', '#181d24', 0.062, 0.056, 0.055, 16, -0.18, 0.10, 0.58); // bump spool head
    b.addCylinder('matte', '#dc2626', 0.026, 0.026, 0.02, 12, -0.18, 0.07, 0.58); // bump knob
    const shield = new THREE.Shape();
    shield.absarc(0, 0, 0.15, Math.PI * 0.85, Math.PI * 1.95, false);
    shield.absarc(0, 0, 0.05, Math.PI * 1.95, Math.PI * 0.85, true);
    shield.closePath();
    b.addExtrude('matte', '#dc2626', shield, 0.022, -0.18, 0.125, 0.56, Math.PI * 0.5, 0, 0);

    // Right: 650-CFM Jet Axial Cordless Leaf Blower standing on battery/intake base
    b.addBevelBox('matte', '#dc2626', 0.17, 0.21, 0.28, 0.018, 0.20, 0.19, -0.12);
    b.addBox('matte', '#181d24', 0.13, 0.11, 0.14, 0.20, 0.11, -0.22); // rear battery foot
    b.addCylinder('matte', '#1f242c', 0.072, 0.054, 0.48, 18, 0.20, 0.16, 0.22, Math.PI * 0.46, 0, 0); // axial jet tube
    b.addCylinder('metal', '#94a0ac', 0.048, 0.054, 0.06, 16, 0.20, 0.13, 0.47, Math.PI * 0.46, 0, 0); // turbo nozzle tip
    b.addBox('matte', '#181d24', 0.042, 0.042, 0.18, 0.20, 0.32, -0.08, 0.1, 0, 0); // top trigger handle
  } else {
    // 3200 PSI Wheeled High-Pressure Washer w/ OHV Engine, Brass Triplex Pump, 5 Nozzles, Coiled Hose & Wand!
    // Welded powder-coated black steel base plate, rear axle, 10" pneumatic wheels & front rubber anti-vibe feet
    b.addBox('metal', '#1f242c', 0.44, 0.032, 0.48, 0, 0.125, 0.02);
    for (const wx of [-0.25, 0.25]) {
      b.addTorus('matte', '#151920', 0.10, 0.034, 10, 22, wx, 0.134, -0.15, 0, Math.PI * 0.5, 0);
      b.addCylinder('matte', '#eab308', 0.072, 0.072, 0.04, 14, wx, 0.134, -0.15, 0, 0, Math.PI * 0.5);
    }
    for (const fx of [-0.16, 0.16]) {
      b.addCylinder('matte', '#151920', 0.028, 0.034, 0.11, 10, fx, 0.055, 0.20);
    }

    // OHV Horizontal Engine Block, Orange Recoil Shroud, Top Fuel Tank, Exhaust Muffler & Brass Triplex Pump!
    b.addBox('metal', '#646e78', 0.25, 0.24, 0.24, -0.02, 0.26, 0.02);
    b.addCylinder('matte', '#f97316', 0.115, 0.115, 0.068, 18, -0.02, 0.25, 0.16, Math.PI * 0.5, 0, 0); // recoil starter
    b.addCylinder('matte', '#181d24', 0.055, 0.055, 0.015, 14, -0.02, 0.25, 0.198, Math.PI * 0.5, 0, 0);
    b.addBevelBox('matte', '#181d24', 0.24, 0.11, 0.20, 0.014, -0.02, 0.43, 0.0); // fuel tank
    b.addCylinder('matte', '#dc2626', 0.028, 0.028, 0.022, 12, 0.04, 0.495, 0.02); // fuel cap
    b.addBevelBox('metal', '#2a3038', 0.12, 0.13, 0.14, 0.01, 0.14, 0.34, -0.06); // muffler guard
    // Forged brass triplex pump manifold & unloader valve
    b.addBox('metal', '#d4a64a', 0.14, 0.11, 0.12, -0.02, 0.20, -0.15);
    b.addCylinder('metal', '#cbd2d9', 0.018, 0.018, 0.07, 10, 0.07, 0.20, -0.15, 0, 0, Math.PI * 0.5); // garden hose inlet
    // Translucent onboard soap detergent tank
    b.addBevelBox('matte', '#e2e8f0', 0.14, 0.18, 0.10, 0.012, -0.15, 0.23, -0.14);
    b.addCylinder('matte', '#2563eb', 0.022, 0.022, 0.018, 10, -0.15, 0.33, -0.14);

    // Upright tubular cart frame, foam push handle & 5 color-coded quick-connect nozzle dashboard!
    for (const sx of [-0.21, 0.21]) {
      b.addCylinder('metal', '#1f242c', 0.016, 0.016, 0.78, 10, sx, 0.52, -0.19, -0.12, 0, 0);
    }
    b.addCylinder('matte', '#151920', 0.019, 0.019, 0.44, 12, 0, 0.90, -0.24, 0, 0, Math.PI * 0.5);
    // Dashboard panel with 5 iconic front-mounted quick-connect spray tips (0° Red, 15° Yellow, 25° Green, 40° White, Soap Black)
    b.addBevelBox('matte', '#f97316', 0.40, 0.13, 0.032, 0.006, 0, 0.76, -0.21, -0.18, 0, 0);
    const tipColors = ['#dc2626', '#facc15', '#16a34a', '#f8fafc', '#181d24'];
    for (let t = 0; t < 5; t++) {
      const tx = -0.128 + t * 0.064;
      b.addCylinder('matte', '#181d24', 0.015, 0.015, 0.01, 12, tx, 0.76, -0.191, Math.PI * 0.5 - 0.18, 0, 0);
      b.addCylinder('matte', tipColors[t], 0.012, 0.010, 0.024, 12, tx, 0.763, -0.178, Math.PI * 0.5 - 0.18, 0, 0);
      b.addCylinder('metal', '#d4a64a', 0.006, 0.006, 0.014, 10, tx, 0.766, -0.165, Math.PI * 0.5 - 0.18, 0, 0);
    }

    // Coiled high-pressure braided hose hung on rear cradle + coaxially aligned pistol-grip trigger gun & stainless lance!
    b.addTorus('matte', '#272e38', 0.145, 0.016, 10, 24, 0, 0.56, -0.25);
    b.addTorus('matte', '#1f242c', 0.13, 0.015, 10, 22, 0, 0.56, -0.28);
    // Holster clip + sculpted pistol-grip trigger spray gun + coaxial 32" stainless lance & brass quick-coupler nozzle
    const wandRx = -0.34; // tilts top toward -Z (-0.13) and bottom nozzle forward toward +Z (+0.07)
    const sinW = Math.sin(-wandRx);
    const cosW = Math.cos(-wandRx);
    const wandCx = 0.242;
    const wandCy = 0.43;
    const wandCz = -0.02;
    b.addBox('metal', '#1f242c', 0.055, 0.032, 0.06, 0.225, 0.64, -0.14); // side holster bracket
    // Pistol grip + upper barrel + red trigger guard
    b.addBevelBox('matte', '#181d24', 0.034, 0.048, 0.19, 0.008, wandCx, 0.69, -0.12, 0.22, 0, 0);
    b.addBevelBox('matte', '#181d24', 0.032, 0.125, 0.044, 0.008, wandCx, 0.625, -0.155, -0.28, 0, 0);
    b.addBox('matte', '#dc2626', 0.016, 0.058, 0.022, wandCx, 0.64, -0.12, -0.22, 0, 0);
    // Coaxial stainless steel lance + brass quick-connect collar at exact bottom endpoint
    const lanceLen = 0.52;
    b.addCylinder('metal', '#dfe5ec', 0.008, 0.008, lanceLen, 10, wandCx, wandCy, wandCz, wandRx, 0, 0);
    const tipY = wandCy - (lanceLen * 0.5 + 0.016) * cosW;
    const tipZ = wandCz + (lanceLen * 0.5 + 0.016) * sinW;
    b.addCylinder('metal', '#d4a64a', 0.013, 0.011, 0.036, 12, wandCx, tipY, tipZ, wandRx, 0, 0);
  }

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'outdoor_power_handle',
      role: 'hand_grip_r',
      label: kind === 1 ? 'Mower Self-Propel Handle' : kind === 2 ? 'Trimmer Loop Handle' : 'Pressure Washer Push Handle',
      position: [0, kind === 1 ? 1.02 : kind === 2 ? 0.54 : 0.90, kind === 1 ? -0.92 : -0.24],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('hand_grip_r'),
    },
  ];

  b.flush(body, mats, dGeo, 'lawn_pressure_washer');
  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    [
      makeSocket('yard_equip_plug', 'foundation_slab_anchor', 'plug', 'Exterior Driveway / Slab Wash Station', 'ASTM C33 Slab & J-Bolt Grid', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
    ],
    vrmAnchors,
  );
}
