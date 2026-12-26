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

/** 17. 12" Sliding Compound Miter Saw, Table Saw & Circular Saw Station */
export function buildMiterSawAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=Sliding Miter Saw, 1=Contractor Table Saw, 2=7-1/4" Circular Saw
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_miter_saw_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('chamfer');
  let bladeGroup: THREE.Group | null = null;

  if (kind === 1) {
    // 10" Contractor Jobsite Table Saw on Folding Stand
    for (const [lx, lz] of [
      [-0.36, -0.32],
      [0.36, -0.32],
      [-0.36, 0.32],
      [0.36, 0.32],
    ]) {
      b.addCylinder('metal', '#2a3038', 0.018, 0.018, 0.78, 8, lx, 0.39, lz);
    }
    b.addBox('matte', '#f97316', 0.66, 0.24, 0.58, 0, 0.68, 0); // saw cabinet
    b.addBox('metal', '#c8d0d8', 0.78, 0.032, 0.66, 0, 0.816, 0); // cast aluminum table
    b.addBox('matte', '#1e242c', 0.14, 0.036, 0.34, 0, 0.817, 0); // throat plate
    b.addBox('metal', '#f97316', 0.045, 0.06, 0.68, 0.18, 0.86, 0); // rip fence
    b.addCylinder('metal', '#3a424c', 0.075, 0.075, 0.025, 16, 0, 0.66, 0.30, Math.PI * 0.5, 0, 0); // blade height wheel
    b.addBox('matte', '#16a34a', 0.06, 0.08, 0.03, -0.22, 0.68, 0.305); // safety paddle switch
    // Spinning 10" carbide blade
    const bg = new THREE.Group();
    bg.position.set(0, 0.80, 0);
    const bb = new ConstructionBatcher('chamfer');
    bb.addCylinder('metal', '#dce2e8', 0.125, 0.125, 0.005, 24, 0, 0, 0, 0, 0, Math.PI * 0.5);
    bb.addCylinder('metal', '#f97316', 0.026, 0.026, 0.012, 12, 0, 0, 0, 0, 0, Math.PI * 0.5);
    bb.flush(bg, mats, dGeo, 'table_saw_blade');
    body.add(bg);
    bladeGroup = bg;
  } else if (kind === 2) {
    // 7-1/4" Heavy-Duty Circular Saw (Sidewinder) with curved swept blade guard
    b.addBox('metal', '#b0b8c0', 0.19, 0.014, 0.31, 0, 0.007, 0); // bevel shoe plate
    b.addBox('metal', '#8e98a4', 0.14, 0.036, 0.02, -0.01, 0.03, 0.135, 0.25, 0, 0); // bevel quadrant arc
    const cGuardShape = new THREE.Shape();
    cGuardShape.absarc(0, 0, 0.106, -0.1, Math.PI + 0.18, false);
    cGuardShape.absarc(0, 0, 0.088, Math.PI + 0.18, -0.1, true);
    cGuardShape.closePath();
    b.addExtrude('metal', '#c8d0d8', cGuardShape, 0.032, -0.055, 0.13, 0, 0, -Math.PI * 0.5, 0, 0.004);
    b.addCylinder('matte', '#eab308', 0.056, 0.056, 0.135, 18, 0.04, 0.14, 0.015, 0, 0, Math.PI * 0.5); // motor housing
    b.addCylinder('matte', '#1e242c', 0.050, 0.054, 0.025, 16, 0.112, 0.14, 0.015, 0, 0, Math.PI * 0.5); // cooling end cap
    b.addBox('matte', '#1e242c', 0.046, 0.042, 0.16, 0.042, 0.215, -0.04, -0.18, 0, 0); // D-handle top grip
    b.addBox('matte', '#1e242c', 0.042, 0.095, 0.042, 0.042, 0.165, -0.10); // D-handle rear strut
    b.addBox('matte', '#dc2626', 0.022, 0.028, 0.048, 0.042, 0.185, -0.03); // safety trigger
    const bg = new THREE.Group();
    bg.position.set(-0.055, 0.13, 0);
    const bb = new ConstructionBatcher('chamfer');
    bb.addCylinder('metal', '#dfe5ec', 0.086, 0.086, 0.005, 24, 0, 0, 0, 0, 0, Math.PI * 0.5);
    bb.addCylinder('metal', '#eab308', 0.022, 0.022, 0.012, 12, 0, 0, 0, 0, 0, Math.PI * 0.5);
    bb.flush(bg, mats, dGeo, 'circ_saw_blade');
    body.add(bg);
    bladeGroup = bg;
  } else {
    // 12" Dual-Bevel Sliding Compound Miter Saw — workshop-grade industrial silhouette!
    // Ribbed die-cast aluminum base & side extension wings
    b.addBox('metal', '#6d7782', 0.68, 0.048, 0.42, 0, 0.024, 0);
    b.addBox('metal', '#7e8894', 0.14, 0.026, 0.34, -0.36, 0.045, -0.02); // left wing
    b.addBox('metal', '#7e8894', 0.14, 0.026, 0.34, 0.36, 0.045, -0.02); // right wing
    // Rubberized leveling feet
    for (const [fx, fz] of [[-0.31, -0.18], [0.31, -0.18], [-0.31, 0.18], [0.31, 0.18]]) {
      b.addCylinder('matte', '#161b22', 0.026, 0.030, 0.016, 12, fx, 0.008, fz);
    }
    // Rotating machined aluminum turntable + painted miter detent degree plate + locking arm
    b.addCylinder('metal', '#a6b0bc', 0.195, 0.205, 0.032, 32, 0, 0.062, 0.02);
    b.addTorus('matte', '#1e242c', 0.188, 0.009, 8, 28, 0, 0.072, 0.02, Math.PI * 0.5, 0, 0);
    b.addBox('matte', '#eab308', 0.065, 0.016, 0.34, 0, 0.077, 0.02); // zero-clearance kerf plate
    b.addBox('matte', '#1e242c', 0.014, 0.018, 0.31, 0, 0.078, 0.02); // blade slot
    b.addBox('metal', '#94a0ac', 0.068, 0.028, 0.24, 0, 0.064, 0.16); // miter extension arm
    b.addCylinder('matte', '#161b22', 0.024, 0.020, 0.065, 14, 0, 0.072, 0.29, Math.PI * 0.5, 0, 0); // miter lock T-knob
    b.addBox('matte', '#eab308', 0.048, 0.018, 0.028, 0, 0.082, 0.22); // detent thumb lever

    // Tall split cast-aluminum dual sliding fence + lock knobs
    b.addBox('metal', '#cfd6de', 0.27, 0.095, 0.024, -0.19, 0.122, -0.09);
    b.addBox('metal', '#cfd6de', 0.27, 0.095, 0.024, 0.19, 0.122, -0.09);
    b.addBox('metal', '#8e98a4', 0.68, 0.044, 0.028, 0, 0.092, -0.105);
    b.addCylinder('matte', '#1e242c', 0.016, 0.016, 0.032, 10, -0.26, 0.135, -0.115, Math.PI * 0.5, 0, 0);
    b.addCylinder('matte', '#1e242c', 0.016, 0.016, 0.032, 10, 0.26, 0.135, -0.115, Math.PI * 0.5, 0, 0);

    // Workpiece screw hold-down clamp on left rear boss
    b.addCylinder('metal', '#c8d0d8', 0.009, 0.009, 0.22, 8, -0.24, 0.17, -0.13);
    b.addBox('metal', '#646e78', 0.022, 0.018, 0.14, -0.24, 0.25, -0.06);
    b.addCylinder('matte', '#1e242c', 0.022, 0.022, 0.022, 10, -0.24, 0.285, 0.0);

    // Rear dual-bevel pivot trunnion + bevel scale knuckle
    b.addBox('metal', '#4e5864', 0.12, 0.19, 0.13, 0, 0.165, -0.21, -0.12, 0, 0);
    b.addCylinder('metal', '#9aa4b0', 0.056, 0.056, 0.14, 18, 0, 0.23, -0.21, Math.PI * 0.5, 0, 0);

    // Twin polished chrome linear slide rails + black bearing sleeve housing
    b.addCylinder('metal', '#eef3f8', 0.016, 0.016, 0.44, 12, -0.048, 0.265, -0.09, Math.PI * 0.5, 0, 0);
    b.addCylinder('metal', '#eef3f8', 0.016, 0.016, 0.44, 12, 0.048, 0.265, -0.09, Math.PI * 0.5, 0, 0);
    b.addBox('matte', '#20262e', 0.145, 0.062, 0.088, 0, 0.265, 0.03);
    b.addBox('metal', '#3a424c', 0.135, 0.075, 0.048, 0, 0.265, -0.31); // rear rail end cap

    // Swept curved yellow die-cast UPPER BLADE GUARD (exact ExtrudeGeometry arc matching 12" blade!)
    const guardShape = new THREE.Shape();
    guardShape.absarc(0, 0, 0.174, -0.12, Math.PI * 0.88, false);
    guardShape.absarc(0, 0, 0.146, Math.PI * 0.88, -0.12, true);
    guardShape.closePath();
    b.addExtrude('matte', '#eab308', guardShape, 0.056, 0, 0.258, 0.04, 0, -Math.PI * 0.5, 0, 0.005);
    // Solid guard inner side plate covering arbor side
    b.addCylinder('matte', '#d9a406', 0.162, 0.162, 0.018, 22, -0.022, 0.258, 0.04, 0, 0, Math.PI * 0.5);
    // Translucent smoked polycarbonate LOWER safety guard
    const lowGuard = new THREE.Shape();
    lowGuard.absarc(0, 0, 0.168, Math.PI * 0.86, Math.PI * 1.48, false);
    lowGuard.absarc(0, 0, 0.072, Math.PI * 1.48, Math.PI * 0.86, true);
    lowGuard.closePath();
    b.addExtrude('glass', '#dbe6f0', lowGuard, 0.046, 0, 0.258, 0.04, 0, -Math.PI * 0.5, 0);

    // Ribbed cylindrical brushed motor housing + cooling vents + gearbox snout
    b.addBox('metal', '#8e98a4', 0.088, 0.082, 0.095, 0.045, 0.315, 0.04);
    b.addCylinder('matte', '#eab308', 0.064, 0.068, 0.14, 20, 0.115, 0.325, 0.025, 0, 0, Math.PI * 0.5);
    b.addCylinder('matte', '#1e242c', 0.058, 0.064, 0.036, 18, 0.195, 0.325, 0.025, 0, 0, Math.PI * 0.5);
    for (let vr = 0; vr < 3; vr++) {
      b.addTorus('matte', '#1e242c', 0.066, 0.004, 6, 18, 0.085 + vr * 0.032, 0.325, 0.025, 0, Math.PI * 0.5, 0);
    }

    // Ergonomic angled D-handle with black rubber overmold & red trigger switch
    b.addBox('matte', '#1e242c', 0.052, 0.044, 0.16, 0, 0.42, 0.195, 0.22, 0, 0); // top grip
    b.addBox('matte', '#eab308', 0.054, 0.11, 0.048, 0, 0.36, 0.13, -0.35, 0, 0); // front neck
    b.addBox('matte', '#1e242c', 0.046, 0.095, 0.042, 0, 0.36, 0.25, 0.28, 0, 0); // rear arch
    b.addBox('matte', '#dc2626', 0.024, 0.024, 0.058, 0, 0.39, 0.185, 0.22, 0, 0); // safety trigger

    // Tapered fabric dust chute & zippered collection bag behind saw
    b.addCylinder('matte', '#2a3038', 0.024, 0.028, 0.09, 10, 0, 0.31, -0.17, Math.PI * 0.44, 0, 0);
    b.addCylinder('matte', '#1e242c', 0.052, 0.026, 0.19, 12, 0.01, 0.325, -0.295, Math.PI * 0.42, 0, 0);

    // Spinning 12" carbide-tipped blade (silver disc + dark carbide tooth rim + arbor flange)
    const bg = new THREE.Group();
    bg.position.set(0, 0.258, 0.04);
    const bb = new ConstructionBatcher('chamfer');
    bb.addCylinder('metal', '#e2e8f0', 0.152, 0.152, 0.005, 32, 0, 0, 0, 0, 0, Math.PI * 0.5);
    bb.addTorus('metal', '#3a424c', 0.151, 0.0045, 6, 32, 0, 0, 0, 0, Math.PI * 0.5, 0);
    bb.addCylinder('metal', '#eab308', 0.036, 0.036, 0.012, 16, 0, 0, 0, 0, 0, Math.PI * 0.5);
    bb.addCylinder('metal', '#9aa4b0', 0.014, 0.014, 0.024, 6, 0, 0, 0, 0, 0, Math.PI * 0.5);
    bb.flush(bg, mats, dGeo, 'miter_blade');
    body.add(bg);
    bladeGroup = bg;
  }

  b.flush(body, mats, dGeo, 'miter_saw');
  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'miter_grip_hand',
      role: kind === 2 ? 'hand_grip_r' : 'interact_point',
      label: kind === 2 ? 'Saw Trigger Grip' : 'Saw Operator Handle',
      position: [0, kind === 1 ? 0.86 : 0.34, kind === 1 ? 0.34 : 0.20],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint(kind === 2 ? 'hand_grip_r' : 'interact_point'),
    },
  ];
  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    [
      makeSocket('miter_plug', 'workbench_clamp_rail', 'plug', 'Bench Mount Rail Foot', 'Heavy Jobsite Bench Surface', [0, 0, 0], [0, -1, 0], 'const_workbench_sawhorse_v1'),
    ],
    vrmAnchors,
    bladeGroup ? (dt) => { bladeGroup!.rotation.x += dt * 16.0; } : undefined,
    Boolean(bladeGroup),
  );
}

/** 18. 11-Drawer Rolling Tool Chest & Carpenter Hand-Tool Tote */
export function buildToolChestAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=Red Rolling Chest, 1=Black Matte Chest, 2=Carpenter Tote
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_tool_chest_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('chamfer');

  if (kind === 2) {
    // Open-top carpenter hand-tool tote with hammer, speed square, 4ft level & pry bar
    b.addBox('matte', '#1e242c', 0.48, 0.22, 0.26, 0, 0.11, 0);
    b.addBox('matte', '#f97316', 0.44, 0.04, 0.025, 0, 0.34, 0);
    b.addCylinder('metal', '#cbd2d9', 0.014, 0.014, 0.16, 8, -0.20, 0.27, 0);
    b.addCylinder('metal', '#cbd2d9', 0.014, 0.014, 0.16, 8, 0.20, 0.27, 0);
    // Framing hammer leaning up
    b.addBox('wood', '#cfa56d', 0.028, 0.38, 0.036, -0.10, 0.26, 0.05, 0.14, 0, -0.18);
    b.addBox('metal', '#8e98a4', 0.13, 0.034, 0.032, -0.06, 0.44, 0.08, 0.14, 0, -0.18);
    // Aluminum speed square & 24" yellow torpedo/box level
    b.addBox('metal', '#d0d7df', 0.18, 0.18, 0.014, 0.12, 0.25, -0.05, 0, 0, 0.25);
    b.addBox('matte', '#eab308', 0.62, 0.06, 0.026, 0.04, 0.03, 0.22);
    b.addBox('matte', '#16a34a', 0.035, 0.022, 0.03, 0.04, 0.03, 0.22); // bubble vial
  } else {
    const bodyCol = kind === 1 ? '#22272f' : '#c81e1e';
    const trimCol = kind === 1 ? '#b0b8c0' : '#dce2e8';
    // 4 heavy-duty locking swivel casters
    for (const [cx, cz] of [
      [-0.48, -0.20],
      [0.48, -0.20],
      [-0.48, 0.20],
      [0.48, 0.20],
    ]) {
      b.addCylinder('matte', '#161a20', 0.062, 0.062, 0.04, 14, cx, 0.062, cz, 0, 0, Math.PI * 0.5);
    }
    // Main lower rolling cabinet (6 recessed full-width drawers + tubular lock + corner bumpers)
    const drawerCol = kind === 1 ? '#2b313b' : '#b91c1c';
    b.addBox('metal', bodyCol, 1.12, 0.88, 0.50, 0, 0.56, 0);
    for (const [bx, bz] of [[-0.56, 0.25], [0.56, 0.25], [-0.56, -0.25], [0.56, -0.25]]) {
      b.addBox('matte', '#161a20', 0.024, 0.88, 0.024, bx, 0.56, bz);
    }
    // Solid butcher-block wood worktop
    b.addBevelBox('wood', '#c49662', 1.16, 0.044, 0.54, 0.006, 0, 1.022, 0);
    // Individual recessed drawer fronts + brushed aluminum full-width pulls
    for (let i = 0; i < 6; i++) {
      const y = 0.21 + i * 0.132;
      b.addBox('metal', drawerCol, 1.02, 0.114, 0.018, 0, y, 0.254);
      b.addBox('metal', trimCol, 0.98, 0.022, 0.024, 0, y + 0.036, 0.268);
    }
    // Chrome tubular barrel key lock
    b.addCylinder('metal', '#e2e8f0', 0.016, 0.016, 0.018, 12, 0.46, 0.955, 0.258, Math.PI * 0.5, 0, 0);
    // Side tubular push handle w/ end standoffs
    b.addCylinder('metal', trimCol, 0.015, 0.015, 0.42, 10, 0.61, 0.90, 0, Math.PI * 0.5, 0, 0);
    b.addBox('metal', '#2a3038', 0.06, 0.03, 0.03, 0.58, 0.90, -0.19);
    b.addBox('metal', '#2a3038', 0.06, 0.03, 0.03, 0.58, 0.90, 0.19);
  }

  b.flush(body, mats, dGeo, 'tool_chest');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('chest_plug', 'workbench_clamp_rail', 'plug', 'Shop Bench Dock Edge', 'Heavy Jobsite Bench Surface', [0, 0, 0], [0, -1, 0], 'const_workbench_sawhorse_v1'),
  ]);
}

/** 19. Heavy-Duty Jobsite Workbench & Twin Folding Sawhorses (RECEPTACLE HUB for Tools!) */
export function buildWorkbenchSawhorseAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=Butcher-block Workbench, 1=Twin Sawhorses, 2=Outfeed Roll Table
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_workbench_sawhorse_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('chamfer');

  if (kind === 1) {
    // Pair of galvanized orange/black A-frame folding sawhorses + sacrificial 2x4 planks
    for (const sx of [-0.62, 0.62]) {
      b.addBox('metal', '#2a3038', 0.12, 0.08, 1.04, sx, 0.78, 0);
      b.addBox('matte', '#f97316', 0.06, 0.03, 0.96, sx, 0.825, 0);
      for (const sz of [-0.42, 0.42]) {
        b.addBox('metal', '#3a424c', 0.04, 0.82, 0.04, sx - 0.18, 0.40, sz, 0, 0, -0.22);
        b.addBox('metal', '#3a424c', 0.04, 0.82, 0.04, sx + 0.18, 0.40, sz, 0, 0, 0.22);
      }
    }
    b.addBox('wood', '#d4ad75', 1.68, 0.038, 0.14, 0, 0.855, -0.22);
    b.addBox('wood', '#d4ad75', 1.68, 0.038, 0.14, 0, 0.855, 0.22);
  } else {
    const w = 1.84;
    const d = 0.76;
    const topH = 0.90;
    // Heavy black powder-coated steel frame + lower shelf
    for (const [lx, lz] of [
      [-w * 0.46, -d * 0.44],
      [w * 0.46, -d * 0.44],
      [-w * 0.46, d * 0.44],
      [w * 0.46, d * 0.44],
    ]) {
      b.addBox('metal', '#242932', 0.06, topH - 0.04, 0.06, lx, (topH - 0.04) * 0.5, lz);
    }
    b.addBox('metal', '#343c48', w * 0.92, 0.035, d * 0.88, 0, 0.24, 0);
    // Solid 1.75" maple butcher-block top
    b.addBevelBox('wood', '#c99c66', w, 0.050, d, 0.006, 0, topH, 0);
    // Detailed cast-iron bench vise + perforated pegboard riser + hanging wrench rack on preset 0
    if (kind === 0) {
      const vx = -w * 0.35;
      const vz = d * 0.42;
      b.addBox('metal', '#ea580c', 0.15, 0.11, 0.14, vx, topH + 0.075, vz - 0.03); // fixed anvil jaw body
      b.addBox('metal', '#f97316', 0.15, 0.11, 0.07, vx, topH + 0.075, vz + 0.09); // sliding front jaw
      b.addBox('metal', '#cbd2d9', 0.15, 0.024, 0.014, vx, topH + 0.125, vz + 0.042); // serrated jaw insert
      b.addBox('metal', '#cbd2d9', 0.15, 0.024, 0.014, vx, topH + 0.125, vz + 0.058);
      b.addCylinder('metal', '#cbd2d9', 0.014, 0.014, 0.09, 10, vx, topH + 0.075, vz + 0.14, Math.PI * 0.5, 0, 0);
      b.addCylinder('metal', '#e2e8f0', 0.009, 0.009, 0.24, 8, vx, topH + 0.075, vz + 0.175, 0, 0, Math.PI * 0.5);
      // Steel pegboard riser & upper tray mounted on rear edge
      b.addBox('metal', '#242932', 0.04, 0.68, 0.04, -w * 0.46, topH + 0.34, -d * 0.46);
      b.addBox('metal', '#242932', 0.04, 0.68, 0.04, w * 0.46, topH + 0.34, -d * 0.46);
      b.addBox('metal', '#3a424c', w * 0.90, 0.56, 0.016, 0, topH + 0.36, -d * 0.46);
      b.addBox('metal', '#242932', w * 0.94, 0.03, 0.18, 0, topH + 0.68, -d * 0.39); // top organizer shelf
      // Hanging steel wrench set silhouettes on pegboard
      for (let wi = 0; wi < 5; wi++) {
        b.addBox('metal', '#cfd6de', 0.022, 0.14 + wi * 0.035, 0.01, -0.42 + wi * 0.11, topH + 0.38, -d * 0.44);
      }
      // Power strip bar on front rail
      b.addBox('matte', '#eab308', 0.62, 0.048, 0.038, 0.28, topH - 0.08, d * 0.48);
    }
  }

  b.flush(body, mats, dGeo, 'workbench_sawhorse');
  const sockY = kind === 1 ? 0.87 : 0.924;
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('bench_clamp_receptacle', 'workbench_clamp_rail', 'receptacle', 'Heavy Jobsite Bench Surface', 'Heavy Jobsite Bench Surface', [0, sockY, 0], [0, 1, 0], 'const_miter_saw_v1'),
    makeSocket('bench_tool_mat_receptacle', 'workbench_esd_mat', 'receptacle', 'Cordless Drill & Tool Deck', 'Upright Tool Bench Footprint', [0.45, sockY, 0.1], [0, 1, 0], 'tool_cordless_drill_v1'),
  ]);
}

/** 20. 8ft Orange Fiberglass Stepladder, 24ft Extension Ladder & Baker Rolling Scaffold */
export function buildLadderScaffoldAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=8ft A-Frame, 1=24ft Extension, 2=6ft Baker Scaffold
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_ladder_scaffold_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('chamfer');

  if (kind === 2) {
    // 6ft Yellow Steel Baker Rolling Utility Scaffold w/ Locking Casters, Diagonal Braces, Toe-Boards & OSHA Top Guardrail!
    const sw = 1.84;
    const sd = 0.74;
    const sh = 1.84;
    for (const [cx, cz] of [
      [-sw * 0.5, -sd * 0.5],
      [sw * 0.5, -sd * 0.5],
      [-sw * 0.5, sd * 0.5],
      [sw * 0.5, sd * 0.5],
    ]) {
      b.addBox('metal', '#eab308', 0.044, sh, 0.044, cx, sh * 0.5 + 0.12, cz);
      // Heavy-duty caster fork + locking brake lever + 5" polyurethane wheel
      b.addBox('metal', '#94a0ac', 0.048, 0.065, 0.056, cx, 0.092, cz);
      b.addBox('matte', '#dc2626', 0.022, 0.014, 0.048, cx, 0.088, cz + 0.036);
      b.addCylinder('matte', '#161a20', 0.062, 0.062, 0.036, 16, cx, 0.062, cz, 0, 0, Math.PI * 0.5);
      b.addCylinder('metal', '#cbd2d9', 0.032, 0.032, 0.040, 12, cx, 0.062, cz, 0, 0, Math.PI * 0.5);
    }
    for (let r = 0; r < 5; r++) {
      b.addBox('metal', '#eab308', 0.030, 0.030, sd, -sw * 0.5, 0.36 + r * 0.34, 0);
      b.addBox('metal', '#eab308', 0.030, 0.030, sd, sw * 0.5, 0.36 + r * 0.34, 0);
    }
    // Side trusses, diagonal steel X-brace & anti-slip plywood deck w/ yellow OSHA toe-boards & upper guardrail!
    b.addBox('metal', '#ca8a04', sw, 0.040, 0.030, 0, 1.46, sd * 0.5);
    b.addBox('metal', '#ca8a04', sw, 0.040, 0.030, 0, 1.46, -sd * 0.5);
    b.addBox('metal', '#94a0ac', 1.98, 0.020, 0.012, 0, 0.92, -sd * 0.5, 0, 0, 0.52);
    b.addBox('metal', '#94a0ac', 1.98, 0.020, 0.012, 0, 0.92, -sd * 0.5, 0, 0, -0.52);
    b.addBox('wood', '#a88352', sw - 0.06, 0.034, sd - 0.06, 0, 1.50, 0);
    b.addBox('matte', '#eab308', sw - 0.06, 0.11, 0.018, 0, 1.57, sd * 0.5 - 0.035);
    b.addBox('matte', '#eab308', sw - 0.06, 0.11, 0.018, 0, 1.57, -sd * 0.5 + 0.035);
    // Top perimeter safety guardrail (y = 2.42m)
    for (const [cx, cz] of [[-sw * 0.5, -sd * 0.5], [sw * 0.5, -sd * 0.5], [-sw * 0.5, sd * 0.5], [sw * 0.5, sd * 0.5]]) {
      b.addBox('metal', '#eab308', 0.036, 0.54, 0.036, cx, 2.23, cz);
    }
    b.addBox('metal', '#eab308', sw + 0.04, 0.034, 0.034, 0, 2.48, sd * 0.5);
    b.addBox('metal', '#eab308', sw + 0.04, 0.034, 0.034, 0, 2.48, -sd * 0.5);
    b.addBox('metal', '#eab308', 0.034, 0.034, sd + 0.04, -sw * 0.5, 2.48, 0);
    b.addBox('metal', '#eab308', 0.034, 0.034, sd + 0.04, sw * 0.5, 2.48, 0);
  } else if (kind === 1) {
    // 2-Section Type-IA Orange Fiberglass Extension Ladder w/ Base + Overlapping Fly Section, Rung Locks, Rope/Pulley & Swivel Shoes!
    const lh = 2.65;
    for (const sx of [-0.24, 0.24]) {
      // Base section side rails + pivoting rubber safety shoes
      b.addBox('matte', '#f97316', 0.040, lh, 0.082, sx, lh * 0.5 + 0.03, -0.025);
      b.addBox('metal', '#94a0ac', 0.056, 0.055, 0.11, sx, 0.035, -0.025);
      b.addBox('matte', '#161a20', 0.062, 0.018, 0.125, sx, 0.009, -0.025);
      // Overlapping fly section rails + black molded end-caps & aluminum guide brackets
      b.addBox('matte', '#ea580c', 0.038, lh, 0.076, sx * 0.92, lh * 0.5 + 0.62, 0.045);
      b.addBox('matte', '#1e242c', 0.048, 0.07, 0.088, sx * 0.92, lh + 0.62, 0.045);
      b.addBox('metal', '#cbd2d9', 0.058, 0.05, 0.16, sx, 2.38, 0.01);
      b.addBox('metal', '#94a0ac', 0.022, 0.11, 0.09, sx * 0.86, 0.86, 0.02, 0.35, 0, 0); // gravity rung lock flipper
    }
    for (let r = 0; r < 9; r++) {
      b.addCylinder('metal', '#cfd6de', 0.016, 0.016, 0.46, 10, 0, 0.28 + r * 0.28, -0.025, 0, 0, Math.PI * 0.5);
      b.addCylinder('metal', '#dce2e8', 0.016, 0.016, 0.42, 10, 0, 0.86 + r * 0.28, 0.045, 0, 0, Math.PI * 0.5);
    }
    // Top pulley block & braided halyard rope
    b.addCylinder('metal', '#64748b', 0.032, 0.032, 0.024, 12, 0, 2.52, 0.01, 0, 0, Math.PI * 0.5);
    b.addCylinder('matte', '#e2e8f0', 0.006, 0.006, 2.15, 8, 0.035, 1.44, 0.015);
  } else {
    // Iconic 8ft Type-IA Orange Fiberglass A-Frame Stepladder w/ Rubber Boots, Rear Cross-Struts & Flip-Down Paint Tray
    const lh = 2.42;
    for (const sx of [-0.26, 0.26]) {
      b.addBox('matte', '#f97316', 0.042, lh, 0.076, sx, lh * 0.49 + 0.02, 0.28, -0.22, 0, 0);
      b.addBox('matte', '#ea580c', 0.038, lh, 0.062, sx, lh * 0.49 + 0.02, -0.28, 0.22, 0, 0);
      // Molded slip-resistant black rubber boots at all 4 feet
      b.addBox('matte', '#161a20', 0.056, 0.048, 0.096, sx, 0.024, 0.54);
      b.addBox('matte', '#161a20', 0.052, 0.048, 0.084, sx, 0.024, -0.54);
    }
    // Aluminum grooved steps ascending front rails + corner knee gussets
    for (let s = 0; s < 6; s++) {
      const y = 0.34 + s * 0.32;
      const z = 0.48 - s * 0.075;
      const w = 0.48 - s * 0.012;
      b.addBox('metal', '#cfd6de', w, 0.024, 0.096, 0, y, z);
    }
    // Rear horizontal fiberglass braces
    for (let rb = 0; rb < 4; rb++) {
      const y = 0.44 + rb * 0.46;
      const z = -0.46 + rb * 0.105;
      b.addBox('matte', '#1e242c', 0.48, 0.028, 0.028, 0, y, z);
    }
    // Molded multi-tool top cap, fold-out paint bucket shelf & galvanized pinch-proof spreader bars
    b.addBevelBox('matte', '#1e242c', 0.45, 0.064, 0.22, 0.01, 0, lh, 0);
    b.addBox('matte', '#1e242c', 0.36, 0.022, 0.22, 0, 1.48, -0.08); // fold-down pail shelf
    b.addBox('metal', '#b0b8c0', 0.014, 0.024, 0.64, -0.255, 1.08, 0);
    b.addBox('metal', '#b0b8c0', 0.014, 0.024, 0.64, 0.255, 1.08, 0);
  }

  b.flush(body, mats, dGeo, 'ladder_scaffold');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('ladder_plug', 'roof_truss_bearing', 'plug', 'Attic Access Top Rail', 'Hurricane-Tie Timber Truss Rail', [0, kind === 2 ? 1.5 : 2.38, 0], [0, -1, 0], 'const_house_kit_v1'),
  ]);
}

/** 21. Electric Concrete Mixer (Spinning Drum), Contractor Wheelbarrow & Plate Compactor */
export function buildCementMixerAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=Concrete Mixer, 1=Wheelbarrow, 2=Plate Compactor
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_cement_mixer_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('chamfer');
  let drumGroup: THREE.Group | null = null;

  if (kind === 1) {
    // 6 cu. ft. Flared Steel Contractor Wheelbarrow w/ Hollow Open Hopper, Curved Nose Guard & Pneumatic Tire
    b.addBox('metal', '#1d4ed8', 0.52, 0.018, 0.66, 0, 0.34, 0.06); // hopper floor
    b.addBox('metal', '#2563eb', 0.018, 0.28, 0.84, -0.30, 0.46, 0.08, 0, 0, 0.24); // flared left wall
    b.addBox('metal', '#2563eb', 0.018, 0.28, 0.84, 0.30, 0.46, 0.08, 0, 0, -0.24); // flared right wall
    b.addBox('metal', '#2563eb', 0.66, 0.28, 0.018, 0, 0.47, -0.30, -0.34, 0, 0); // angled rear wall
    b.addBox('metal', '#2563eb', 0.66, 0.32, 0.018, 0, 0.48, 0.46, 0.42, 0, 0); // sloped front chute
    // Rolled lip rim + hardwood handles + red rubber grips
    b.addBox('wood', '#cfa56d', 0.048, 0.048, 1.52, -0.24, 0.33, -0.18, 0.14, 0, 0);
    b.addBox('wood', '#cfa56d', 0.048, 0.048, 1.52, 0.24, 0.33, -0.18, 0.14, 0, 0);
    b.addCylinder('matte', '#dc2626', 0.028, 0.028, 0.16, 10, -0.24, 0.43, -0.88, Math.PI * 0.5 + 0.14, 0, 0);
    b.addCylinder('matte', '#dc2626', 0.028, 0.028, 0.16, 10, 0.24, 0.43, -0.88, Math.PI * 0.5 + 0.14, 0, 0);
    // Curved tubular front dump nose guard
    b.addTube('metal', '#2a3038', [[-0.24, 0.24, 0.56], [-0.18, 0.38, 0.72], [0.18, 0.38, 0.72], [0.24, 0.24, 0.56]], 0.014, 14, 8);
    // Pneumatic tire + steel rim + braced rear legs
    b.addTorus('matte', '#161a20', 0.155, 0.052, 12, 22, 0, 0.207, 0.56, 0, Math.PI * 0.5, 0);
    b.addCylinder('metal', '#cbd2d9', 0.115, 0.115, 0.075, 16, 0, 0.207, 0.56, 0, 0, Math.PI * 0.5);
    b.addBox('metal', '#2a3038', 0.034, 0.34, 0.034, -0.24, 0.17, -0.34);
    b.addBox('metal', '#2a3038', 0.034, 0.34, 0.034, 0.24, 0.17, -0.34);
    b.addBox('metal', '#2a3038', 0.50, 0.024, 0.024, 0, 0.12, -0.34);
  } else if (kind === 2) {
    // Vibratory Asphalt/Gravel Plate Compactor
    b.addBox('metal', '#3c444e', 0.48, 0.055, 0.64, 0, 0.028, 0);
    b.addBevelBox('matte', '#eab308', 0.36, 0.32, 0.38, 0.015, 0, 0.28, 0);
    b.addBevelBox('metal', '#1e242c', 0.26, 0.14, 0.22, 0.014, 0, 0.50, 0); // fuel tank
    b.addBox('metal', '#2a3038', 0.036, 0.88, 0.036, -0.18, 0.58, -0.34, -0.45, 0, 0);
    b.addBox('metal', '#2a3038', 0.036, 0.88, 0.036, 0.18, 0.58, -0.34, -0.45, 0, 0);
    b.addBox('metal', '#1e242c', 0.42, 0.038, 0.038, 0, 0.94, -0.54);
  } else {
    // Open welded tubular steel chassis rails + rear axle + front stabilizer foot
    for (const sx of [-0.34, 0.34]) {
      b.addBox('metal', '#2a3038', 0.048, 0.048, 0.90, sx, 0.146, -0.02); // longitudinal side rail
      b.addBox('metal', '#2a3038', 0.044, 0.42, 0.044, sx, 0.32, 0.14, -0.52, 0, 0); // rear gusset brace
    }
    b.addBox('metal', '#2a3038', 0.72, 0.048, 0.048, 0, 0.146, -0.44); // front crossbar
    b.addBox('metal', '#2a3038', 0.72, 0.048, 0.048, 0, 0.146, 0.02); // mid trunnion crossbar
    b.addCylinder('metal', '#525b66', 0.016, 0.016, 0.86, 12, 0, 0.146, 0.28, 0, 0, Math.PI * 0.5); // rear wheel axle
    b.addBox('metal', '#2a3038', 0.052, 0.135, 0.052, 0, 0.072, -0.44); // front stabilizer foot post
    b.addBox('metal', '#2a3038', 0.38, 0.032, 0.055, 0, 0.016, -0.44); // stabilizer foot pad
    for (const wx of [-0.40, 0.40]) {
      b.addTorus('matte', '#161a20', 0.11, 0.036, 10, 20, wx, 0.146, 0.28, 0, Math.PI * 0.5, 0);
      b.addCylinder('metal', '#cbd2d9', 0.08, 0.08, 0.045, 14, wx, 0.146, 0.28, 0, 0, Math.PI * 0.5);
    }
    b.addBox('metal', '#2a3038', 0.055, 0.74, 0.055, -0.34, 0.52, -0.02);
    b.addBox('metal', '#2a3038', 0.055, 0.74, 0.055, 0.34, 0.52, -0.02);
    b.addBevelBox('matte', '#1e242c', 0.24, 0.28, 0.26, 0.014, 0.49, 0.50, -0.02); // electric motor housing
    // Large spoked manual dump tilt wheel on left trunnion!
    b.addTorus('metal', '#2a3038', 0.22, 0.014, 8, 22, -0.44, 0.80, -0.02, 0, Math.PI * 0.5, 0);
    b.addCylinder('metal', '#cbd2d9', 0.022, 0.022, 0.16, 10, -0.40, 0.80, -0.02, 0, 0, Math.PI * 0.5);
    b.addBox('metal', '#2a3038', 0.018, 0.44, 0.018, -0.44, 0.80, -0.02);
    b.addBox('metal', '#2a3038', 0.018, 0.018, 0.44, -0.44, 0.80, -0.02);
    // Spinning hollow open-mouth tapered Lathe mixer drum + internal mixing fins!
    const dg = new THREE.Group();
    dg.position.set(0, 0.82, 0);
    dg.rotation.x = 0.52;
    const db = new ConstructionBatcher('chamfer');
    db.addLathe(
      'metal',
      '#f97316',
      [
        [0.0, -0.28],
        [0.24, -0.28],
        [0.33, -0.14],
        [0.33, 0.04],
        [0.20, 0.36],
        [0.185, 0.36],
        [0.31, 0.04],
        [0.31, -0.13],
        [0.22, -0.25],
        [0.0, -0.25],
      ],
      28,
      0,
      0,
      0,
    );
    // Internal mixing paddles visible inside hollow drum mouth
    db.addBox('metal', '#c2410c', 0.025, 0.36, 0.08, -0.20, 0.02, 0, 0, 0, 0.28);
    db.addBox('metal', '#c2410c', 0.025, 0.36, 0.08, 0.20, 0.02, 0, 0, 0, -0.28);
    db.addTorus('metal', '#2a3038', 0.336, 0.018, 8, 28, 0, -0.08, 0, Math.PI * 0.5, 0, 0); // cast-iron drive gear ring
    db.flush(dg, mats, dGeo, 'mixer_drum');
    body.add(dg);
    drumGroup = dg;
  }

  b.flush(body, mats, dGeo, 'cement_mixer');
  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    [
      makeSocket('mixer_plug', 'foundation_slab_anchor', 'plug', 'Concrete Pour Station', 'ASTM C33 Slab & J-Bolt Grid', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
    ],
    [],
    drumGroup ? (dt) => { drumGroup!.rotation.y += dt * 2.2; } : undefined,
    Boolean(drumGroup),
  );
}

/** 22. Dual-LED Tripod Work Light, 7500W Jobsite Generator & OSHA Safety Gear Kit */
export function buildJobsiteSafetyAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=LED Work Light, 1=7500W Generator, 2=Hard Hat/Cones/Vest
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_jobsite_safety_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('chamfer');

  if (kind === 1) {
    // 7500W Open-Frame Wheeled Jobsite Generator — full 3D tubular roll cage, OHV engine & alternator!
    b.addBox('metal', '#1e242c', 0.72, 0.04, 0.52, 0, 0.14, 0);
    for (const wx of [-0.36, 0.36]) {
      b.addTorus('matte', '#161a20', 0.10, 0.035, 10, 20, wx, 0.135, -0.22, 0, Math.PI * 0.5, 0);
      b.addCylinder('metal', '#cbd2d9', 0.072, 0.072, 0.04, 14, wx, 0.135, -0.22, 0, 0, Math.PI * 0.5);
    }
    // Front rubber vibration-mount feet
    b.addCylinder('matte', '#161a20', 0.028, 0.032, 0.12, 10, -0.30, 0.06, 0.20);
    b.addCylinder('matte', '#161a20', 0.028, 0.032, 0.12, 10, 0.30, 0.06, 0.20);
    // Cylindrical brushless alternator + ribbed OHV engine block + recoil shroud
    b.addCylinder('metal', '#94a0ac', 0.13, 0.13, 0.26, 18, -0.14, 0.32, 0, 0, 0, Math.PI * 0.5);
    b.addBox('metal', '#525b66', 0.24, 0.26, 0.24, 0.14, 0.32, 0);
    b.addCylinder('matte', '#dc2626', 0.11, 0.11, 0.07, 16, 0.14, 0.32, 0.14, Math.PI * 0.5, 0, 0); // red pull-start fan shroud
    b.addBox('metal', '#2a3038', 0.16, 0.14, 0.18, 0.18, 0.34, -0.16); // spark-arrestor muffler
    // Overhead steel fuel tank w/ red cap + 240V/120V duplex breaker control panel
    b.addBevelBox('metal', '#f97316', 0.58, 0.14, 0.42, 0.018, 0, 0.62, 0);
    b.addCylinder('matte', '#161a20', 0.032, 0.032, 0.024, 12, 0.16, 0.70, 0.04);
    b.addBox('metal', '#20262e', 0.28, 0.24, 0.035, -0.14, 0.42, 0.24);
    b.addBox('matte', '#eab308', 0.045, 0.075, 0.012, -0.22, 0.42, 0.26); // 120V GFCI duplex
    b.addCylinder('matte', '#161a20', 0.032, 0.032, 0.018, 12, -0.08, 0.42, 0.26, Math.PI * 0.5, 0, 0); // 240V L14-30 twist-lock
    // Complete 3D tubular steel roll cage (4 vertical posts + top/bottom perimeter rails + pull handle)
    for (const [cx, cz] of [[-0.36, -0.26], [0.36, -0.26], [-0.36, 0.26], [0.36, 0.26]]) {
      b.addCylinder('metal', '#1f242c', 0.017, 0.017, 0.60, 8, cx, 0.44, cz);
    }
    for (const ry of [0.15, 0.73]) {
      b.addCylinder('metal', '#1f242c', 0.017, 0.017, 0.72, 8, 0, ry, -0.26, 0, 0, Math.PI * 0.5);
      b.addCylinder('metal', '#1f242c', 0.017, 0.017, 0.72, 8, 0, ry, 0.26, 0, 0, Math.PI * 0.5);
      b.addCylinder('metal', '#1f242c', 0.017, 0.017, 0.52, 8, -0.36, ry, 0, Math.PI * 0.5, 0, 0);
      b.addCylinder('metal', '#1f242c', 0.017, 0.017, 0.52, 8, 0.36, ry, 0, Math.PI * 0.5, 0, 0);
    }
  } else if (kind === 2) {
    // Pair of 28" orange safety cones + Sculpted LatheGeometry ANSI Hard Hat!
    for (const cx of [-0.36, 0.36]) {
      b.addBevelBox('matte', '#1e242c', 0.34, 0.038, 0.34, 0.008, cx, 0.019, 0);
      b.addCone('matte', '#f97316', 0.13, 0.68, 18, cx, 0.37, 0);
      b.addCylinder('emissive', '#f8fafc', 0.068, 0.088, 0.10, 18, cx, 0.48, 0);
      b.addCylinder('emissive', '#f8fafc', 0.095, 0.108, 0.065, 18, cx, 0.31, 0);
    }
    // Sculpted yellow ANSI Type-1 Hard Hat dome + visor brim + reinforcing crown ridge
    b.addLathe(
      'matte',
      '#facc15',
      [
        [0.135, 0.0],
        [0.142, 0.016],
        [0.118, 0.024],
        [0.114, 0.085],
        [0.092, 0.135],
        [0.052, 0.162],
        [0.0, 0.170],
      ],
      24,
      0,
      0,
      0,
    );
    b.addBevelBox('matte', '#facc15', 0.17, 0.018, 0.09, 0.005, 0, 0.014, 0.145); // front visor bill
    b.addBox('matte', '#eab308', 0.036, 0.032, 0.18, 0, 0.162, 0); // top structural crown ridge
  } else {
    // Dual-Head 5000-Lumen Tripod LED Jobsite Work Light
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3;
      b.addCylinder('metal', '#eab308', 0.014, 0.014, 0.72, 8, Math.cos(a) * 0.26, 0.26, Math.sin(a) * 0.26, Math.sin(a) * 0.65, 0, -Math.cos(a) * 0.65);
    }
    b.addCylinder('metal', '#1e242c', 0.022, 0.022, 1.48, 10, 0, 1.06, 0);
    b.addBox('metal', '#eab308', 0.44, 0.04, 0.04, 0, 1.80, 0);
    for (const lx of [-0.16, 0.16]) {
      b.addBox('matte', '#1e242c', 0.19, 0.15, 0.06, lx, 1.90, 0);
      b.addBox('emissive', '#fff7e0', 0.16, 0.12, 0.016, lx, 1.90, 0.032);
    }
  }

  b.flush(body, mats, dGeo, 'jobsite_safety');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('safety_elec_plug', 'electrical_service_wall', 'plug', 'Jobsite Temporary Power Lead', 'NEC 200A Load Center & Romex Bay', [0, 0.42, 0.23], [0, 0, 1], 'const_house_kit_v1'),
  ]);
}
