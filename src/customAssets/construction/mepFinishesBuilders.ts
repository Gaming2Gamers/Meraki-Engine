import * as THREE from 'three';
import { GeneratedAssetHandle } from '../../families/types';
import { ProceduralRecipe } from '../../types/recipe';
import {
  ConstructionBatcher,
  createConstructionMaterials,
  finalizeConstructionAsset,
  makeSocket,
} from './constructionCommon';

/** 10. PVC Drain (DWV), Copper Supply & PEX-A Manifold Plumbing Kit */
export function buildPlumbingPipesAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=PVC DWV, 1=Copper Type-L, 2=PEX Manifold
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_plumbing_pipes_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('chamfer');

  if (kind === 1) {
    // 3/4" Type-L Copper supply risers + soldered tee hubs, quarter-turn brass ball valves & air chambers
    b.addBox('wood', '#9c7850', 0.78, 0.045, 0.28, 0, 0.0225, 0);
    b.addBox('wood', '#c49d68', 0.74, 1.38, 0.024, 0, 0.71, -0.07);
    for (let i = 0; i < 4; i++) {
      const x = -0.24 + i * 0.16;
      b.addCylinder('metal', '#b87342', 0.017, 0.017, 1.46, 12, x, 0.75, 0);
      b.addCylinder('metal', '#c78352', 0.024, 0.024, 0.07, 12, x, 1.18, 0);
      b.addCylinder('metal', '#cbd2d9', 0.021, 0.021, 0.016, 10, x, 0.42, 0); // solder joint ring
      b.addBox('metal', '#aeb6be', 0.072, 0.022, 0.036, x, 0.82, -0.038); // copper-plated 2-hole strap
    }
    b.addCylinder('metal', '#b87342', 0.021, 0.021, 0.64, 12, 0, 1.18, 0.04, 0, 0, Math.PI * 0.5);
    // Brass ball valve bodies + red/blue vinyl lever handles
    b.addCylinder('metal', '#d4a64a', 0.026, 0.026, 0.068, 10, -0.24, 0.96, 0);
    b.addCylinder('metal', '#d4a64a', 0.026, 0.026, 0.068, 10, 0.24, 0.96, 0);
    b.addBox('matte', '#dc2626', 0.095, 0.02, 0.016, -0.19, 0.98, 0.036);
    b.addBox('matte', '#2563eb', 0.095, 0.02, 0.016, 0.29, 0.98, 0.036);
  } else if (kind === 2) {
    // PEX-A Red/Blue Home-Run Manifold mounted on OSB utility board with mini ball-valves & curved PEX loops
    b.addBox('wood', '#a07a4e', 0.78, 0.04, 0.26, 0, 0.02, 0);
    b.addBox('wood', '#c9a471', 0.76, 0.96, 0.024, 0, 0.50, -0.06);
    // Hot (left) & Cold (right) brass manifold headers + 3/4" main supply shutoffs
    b.addBox('metal', '#d4a64a', 0.058, 0.56, 0.058, -0.13, 0.54, 0.0);
    b.addBox('metal', '#d4a64a', 0.058, 0.56, 0.058, 0.13, 0.54, 0.0);
    b.addCylinder('matte', '#dc2626', 0.018, 0.018, 0.22, 10, -0.13, 0.92, 0);
    b.addCylinder('matte', '#2563eb', 0.018, 0.018, 0.22, 10, 0.13, 0.92, 0);
    for (let p = 0; p < 5; p++) {
      const y = 0.32 + p * 0.098;
      // Brass port nipple + mini quarter-turn shutoff T-handle + curved PEX-A home-run sweep
      b.addCylinder('metal', '#e0b354', 0.015, 0.015, 0.042, 8, -0.175, y, 0, 0, 0, Math.PI * 0.5);
      b.addCylinder('metal', '#e0b354', 0.015, 0.015, 0.042, 8, 0.175, y, 0, 0, 0, Math.PI * 0.5);
      b.addBox('matte', '#dc2626', 0.018, 0.038, 0.014, -0.175, y + 0.022, 0.02);
      b.addBox('matte', '#2563eb', 0.018, 0.038, 0.014, 0.175, y + 0.022, 0.02);
      b.addTube(
        'matte',
        '#dc2626',
        [
          [-0.195, y, 0],
          [-0.29, y, 0.01],
          [-0.34, y - 0.05, 0.02],
          [-0.35, 0.06, 0.02 + p * 0.012],
        ],
        0.011,
        14,
        8,
      );
      b.addTube(
        'matte',
        '#2563eb',
        [
          [0.195, y, 0],
          [0.29, y, 0.01],
          [0.34, y - 0.05, 0.02],
          [0.35, 0.06, 0.02 + p * 0.012],
        ],
        0.011,
        14,
        8,
      );
    }
  } else {
    // 3" Schedule-40 White PVC DWV drain stack, purple primer bands, sanitary tee, cleanout & curved P-trap!
    b.addBox('wood', '#a07a4e', 0.76, 0.04, 0.26, 0.02, 0.02, 0);
    b.addBox('wood', '#c9a471', 0.74, 1.50, 0.024, 0.02, 0.77, -0.08);
    // Main 3" vertical waste & vent stack + galvanized pipe straps
    b.addCylinder('matte', '#f1f5f9', 0.046, 0.046, 1.66, 18, -0.18, 0.85, 0);
    b.addCylinder('matte', '#e2e8f0', 0.058, 0.058, 0.19, 18, -0.18, 0.64, 0); // sanitary tee hub
    b.addCylinder('matte', '#e2e8f0', 0.058, 0.058, 0.14, 18, -0.18, 0.24, 0); // base cleanout wye
    b.addBox('matte', '#e2e8f0', 0.042, 0.042, 0.036, -0.18, 0.24, 0.062); // square cleanout plug
    // Authentic purple PVC primer rings at solvent-welded joints!
    for (const py of [0.315, 0.542, 0.74]) {
      b.addCylinder('matte', '#7e22ce', 0.0475, 0.0475, 0.018, 16, -0.18, py, 0);
    }
    b.addBox('metal', '#aeb6be', 0.15, 0.028, 0.055, -0.18, 1.24, -0.04);
    b.addBox('metal', '#aeb6be', 0.15, 0.028, 0.055, -0.18, 0.42, -0.04);
    // 1-1/2" trap arm + true smooth curved P-trap U-bend & sink tailpiece riser!
    b.addCylinder('matte', '#7e22ce', 0.030, 0.030, 0.018, 14, -0.115, 0.64, 0, 0, 0, Math.PI * 0.5);
    b.addTube(
      'matte',
      '#f8fafc',
      [
        [-0.12, 0.64, 0],
        [0.10, 0.64, 0],
        [0.16, 0.61, 0],
        [0.17, 0.50, 0.02],
        [0.23, 0.45, 0.04],
        [0.29, 0.50, 0.05],
        [0.30, 0.78, 0.05],
      ],
      0.026,
      24,
      12,
    );
    b.addCylinder('matte', '#e2e8f0', 0.036, 0.036, 0.032, 14, 0.165, 0.55, 0.015); // slip-joint union nut
    b.addCylinder('matte', '#e2e8f0', 0.036, 0.036, 0.032, 14, 0.30, 0.64, 0.05); // tailpiece slip nut
  }
  b.flush(body, mats, dGeo, 'plumbing_pipes');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('plumb_plug', 'plumbing_wet_wall', 'plug', 'Wet Wall Pipe Stub-Out', '3" PVC DWV + PEX-A Manifold Bay', [0, 0.62, -0.06], [0, 0, -1], 'const_house_kit_v1'),
  ]);
}

/** 11. Bathroom Fixture Set (Two-Piece Toilet, Quartz Vanity Sink & Alcove Tub) */
export function buildBathroomFixtureAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=Toilet, 1=Vanity Sink, 2=Alcove Tub
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_bathroom_fixture_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('roundover');

  if (kind === 1) {
    // 36" Quartz Vanity Cabinet, True Cutout Under-Mount Basin & Gooseneck Faucet
    b.addBox('wood', '#3d4856', 0.92, 0.72, 0.54, 0, 0.44, 0);
    b.addBox('wood', '#2d3642', 0.86, 0.08, 0.48, 0, 0.04, -0.02); // recessed toe-kick
    // Shaker recessed cabinet doors + brushed nickel bar pulls
    for (const sx of [-0.215, 0.215]) {
      b.addBox('wood', '#4b5768', 0.40, 0.62, 0.022, sx, 0.45, 0.275);
      b.addBox('wood', '#36404e', 0.30, 0.50, 0.016, sx, 0.45, 0.282);
      b.addCylinder('metal', '#cbd2d9', 0.008, 0.008, 0.15, 8, sx > 0 ? 0.065 : -0.065, 0.54, 0.302);
    }
    // Quartz slab with TRUE CW cutout hole for oval under-mount sink!
    const topShape = new THREE.Shape();
    topShape.moveTo(-0.48, -0.29);
    topShape.lineTo(0.48, -0.29);
    topShape.lineTo(0.48, 0.29);
    topShape.lineTo(-0.48, 0.29);
    topShape.closePath();
    const basinHole = new THREE.Path();
    basinHole.absellipse(0, -0.02, 0.23, 0.15, 0, Math.PI * 2, true, 0);
    topShape.holes.push(basinHole);
    const topGeo = new THREE.ExtrudeGeometry(topShape, { depth: 0.042, bevelEnabled: false });
    topGeo.rotateX(-Math.PI * 0.5);
    b.addGeo('masonry', topGeo, '#eef2f5', new THREE.Matrix4().makeTranslation(0, 0.80, 0));
    b.addBox('masonry', '#e6ebef', 0.96, 0.10, 0.022, 0, 0.89, -0.278); // quartz backsplash
    // Recessed porcelain sink bowl under the cutout + chrome drain
    b.addCylinder('matte', '#ffffff', 0.24, 0.16, 0.15, 22, 0, 0.725, 0.02);
    b.addCylinder('metal', '#b0b8c0', 0.028, 0.028, 0.012, 14, 0, 0.655, 0.02);
    // Curved gooseneck brushed-nickel faucet + hot/cold lever handles
    b.addTube(
      'metal',
      '#d4dce4',
      [
        [0, 0.84, -0.19],
        [0, 1.00, -0.19],
        [0, 1.06, -0.11],
        [0, 0.99, -0.04],
      ],
      0.012,
      16,
      10,
    );
    b.addCylinder('metal', '#cbd2d9', 0.022, 0.024, 0.03, 12, -0.10, 0.855, -0.19);
    b.addCylinder('metal', '#cbd2d9', 0.022, 0.024, 0.03, 12, 0.10, 0.855, -0.19);
    b.addBox('metal', '#d4dce4', 0.06, 0.012, 0.014, -0.13, 0.87, -0.19);
    b.addBox('metal', '#d4dce4', 0.06, 0.012, 0.014, 0.13, 0.87, -0.19);
  } else if (kind === 2) {
    // 60" Alcove Soaking Bathtub — TRUE extruded basin cavity + chrome overflow, drain & filler!
    const tubOuter = new THREE.Shape();
    tubOuter.moveTo(-0.76, -0.39);
    tubOuter.lineTo(0.76, -0.39);
    tubOuter.lineTo(0.76, 0.39);
    tubOuter.lineTo(-0.76, 0.39);
    tubOuter.closePath();
    const tubHole = new THREE.Path();
    tubHole.moveTo(-0.66, -0.29);
    tubHole.lineTo(-0.66, 0.29);
    tubHole.lineTo(0.66, 0.29);
    tubHole.lineTo(0.66, -0.29);
    tubHole.closePath();
    tubOuter.holes.push(tubHole);
    const tubWallGeo = new THREE.ExtrudeGeometry(tubOuter, { depth: 0.42, bevelEnabled: false });
    tubWallGeo.rotateX(-Math.PI * 0.5);
    b.addGeo('matte', tubWallGeo, '#f8fafc', new THREE.Matrix4().makeTranslation(0, 0.08, 0));
    b.addBox('matte', '#f1f5f9', 1.48, 0.085, 0.74, 0, 0.0425, 0); // recessed tub floor
    b.addBevelBox('matte', '#ffffff', 1.54, 0.035, 0.80, 0.008, 0, 0.495, 0); // top apron lip
    // Drain, overflow plate, curved tub spout & pressure-balanced mixer valve
    b.addCylinder('metal', '#cbd2d9', 0.038, 0.038, 0.014, 16, -0.56, 0.088, 0);
    b.addCylinder('metal', '#cbd2d9', 0.036, 0.036, 0.016, 14, -0.665, 0.36, 0, 0, 0, Math.PI * 0.5);
    b.addTube(
      'metal',
      '#d4dce4',
      [
        [-0.73, 0.54, 0],
        [-0.64, 0.56, 0],
        [-0.58, 0.51, 0],
      ],
      0.016,
      10,
      10,
    );
    b.addCylinder('metal', '#cbd2d9', 0.065, 0.065, 0.018, 16, -0.74, 0.72, 0, 0, 0, Math.PI * 0.5);
    b.addBox('metal', '#d4dce4', 0.022, 0.09, 0.018, -0.71, 0.69, 0);
  } else {
    // Sculpted Two-Piece Vitreous China Elongated Toilet (LatheGeometry Pedestal & Bowl!)
    b.addLathe(
      'matte',
      '#f8fafc',
      [
        [0.165, 0.0],
        [0.155, 0.03],
        [0.115, 0.08],
        [0.112, 0.19],
        [0.185, 0.28],
        [0.215, 0.38],
        [0.195, 0.40],
        [0.155, 0.39],
        [0.135, 0.29],
        [0.05, 0.24],
      ],
      26,
      0,
      0,
      0.10,
    );
    // Elongated soft-close lid & seat ring + brass mounting hinges
    b.addBevelBox('matte', '#ffffff', 0.37, 0.032, 0.45, 0.012, 0, 0.415, 0.11);
    b.addBox('metal', '#cbd2d9', 0.03, 0.02, 0.03, -0.09, 0.425, -0.10);
    b.addBox('metal', '#cbd2d9', 0.03, 0.02, 0.03, 0.09, 0.425, -0.10);
    // Rear trapway bridge, beveled water tank, stepped porcelain lid & chrome flush lever
    b.addBox('matte', '#f4f7fa', 0.24, 0.34, 0.22, 0, 0.19, -0.16);
    b.addBevelBox('matte', '#f8fafc', 0.43, 0.39, 0.21, 0.014, 0, 0.585, -0.22);
    b.addBevelBox('matte', '#ffffff', 0.46, 0.046, 0.24, 0.012, 0, 0.795, -0.22);
    b.addBox('metal', '#d4dce4', 0.075, 0.022, 0.022, -0.20, 0.71, -0.105);
    b.addCylinder('metal', '#b0b8c0', 0.016, 0.016, 0.03, 10, -0.16, 0.71, -0.11, Math.PI * 0.5, 0, 0);
  }
  b.flush(body, mats, dGeo, 'bath_fixture');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('bath_plug', 'plumbing_wet_wall', 'plug', 'Rough-In Drain & Supply Stub', '3" PVC DWV + PEX-A Manifold Bay', [0, 0.3, -0.32], [0, 0, -1], 'const_house_kit_v1'),
  ]);
}

/** 12. Romex 12/2 Coil, EMT Conduit, Junction Boxes & GFCI Outlet Kit */
export function buildElecRoughInAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_elec_roughin_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('chamfer');

  if (kind === 1) {
    // 3/4" EMT galvanized steel conduit sticks + 90° sweep elbow + set-screw couplings & 4" square junction boxes
    for (let i = 0; i < 4; i++) {
      b.addCylinder('metal', '#b6bfc8', 0.015, 0.015, 1.78, 12, -0.18 + i * 0.055, 0.015, 0, Math.PI * 0.5, 0, 0);
    }
    // 90° curved EMT sweep elbow with compression/set-screw couplings
    b.addTube(
      'metal',
      '#c0c8d0',
      [
        [0.10, 0.015, -0.45],
        [0.10, 0.015, 0.12],
        [0.16, 0.015, 0.28],
        [0.34, 0.015, 0.32],
      ],
      0.015,
      18,
      10,
    );
    b.addCylinder('metal', '#94a0ac', 0.020, 0.020, 0.048, 10, 0.10, 0.015, -0.12, Math.PI * 0.5, 0, 0);
    // 4" square galvanized 1900 boxes with stamped concentric knockouts & raised mud ring
    for (const bx of [0.24, 0.42]) {
      b.addBevelBox('metal', '#94a0ac', 0.108, 0.056, 0.108, 0.004, bx, 0.028, -0.12);
      b.addCylinder('metal', '#7c8794', 0.016, 0.016, 0.004, 12, bx, 0.058, -0.12);
      b.addCylinder('metal', '#7c8794', 0.016, 0.016, 0.004, 12, bx + 0.055, 0.028, -0.12, 0, 0, Math.PI * 0.5);
    }
  } else if (kind === 2) {
    // 20A Decora Tamper-Resistant GFCI Duplex Outlet mounted in blue 1-gang box + 6" Ultra-Thin LED Wafer Can Light & J-box driver!
    b.addBevelBox('matte', '#2563eb', 0.074, 0.106, 0.078, 0.004, -0.15, 0.056, -0.02);
    b.addBevelBox('matte', '#f8fafc', 0.088, 0.132, 0.010, 0.003, -0.15, 0.068, 0.022); // Decora wallplate
    b.addBox('matte', '#ffffff', 0.044, 0.088, 0.014, -0.15, 0.068, 0.026); // GFCI face
    // Top & bottom 20A T-slot prongs + ground D-holes + red RESET / black TEST buttons + green status LED
    for (const ry of [0.094, 0.042]) {
      b.addBox('matte', '#1e242c', 0.004, 0.012, 0.006, -0.160, ry + 0.004, 0.033);
      b.addBox('matte', '#1e242c', 0.008, 0.003, 0.006, -0.162, ry + 0.004, 0.033); // 20A T-slot
      b.addBox('matte', '#1e242c', 0.004, 0.011, 0.006, -0.140, ry + 0.004, 0.033);
      b.addCylinder('matte', '#1e242c', 0.0035, 0.0035, 0.006, 8, -0.150, ry - 0.007, 0.033, Math.PI * 0.5, 0, 0);
    }
    b.addBox('matte', '#dc2626', 0.016, 0.009, 0.008, -0.15, 0.074, 0.034); // RESET
    b.addBox('matte', '#1e242c', 0.016, 0.009, 0.008, -0.15, 0.062, 0.034); // TEST
    b.addBox('emissive', '#22c55e', 0.005, 0.004, 0.006, -0.134, 0.068, 0.034);
    // 6" LED Wafer Downlight w/ orange spring clips & remote metal driver box
    b.addCylinder('matte', '#f8fafc', 0.105, 0.105, 0.018, 24, 0.14, 0.009, 0.02);
    b.addCylinder('emissive', '#fff6dc', 0.082, 0.082, 0.020, 22, 0.14, 0.011, 0.02);
    b.addBox('matte', '#f97316', 0.055, 0.014, 0.016, 0.02, 0.022, 0.02, 0, 0, -0.35);
    b.addBox('matte', '#f97316', 0.055, 0.014, 0.016, 0.26, 0.022, 0.02, 0, 0, 0.35);
    b.addBevelBox('metal', '#7c8794', 0.11, 0.042, 0.078, 0.003, 0.14, 0.021, -0.14);
  } else {
    // Coiled 250ft yellow 12/2 NM-B Romex spool + trailing stripped copper/white/black conductors + 2 blue nail-on boxes
    for (let ring = 0; ring < 3; ring++) {
      b.addTorus('matte', ring % 2 === 0 ? '#eab308' : '#ca8a04', 0.19 - ring * 0.028, 0.028, 10, 26, -0.11, 0.028 + ring * 0.038, 0, Math.PI * 0.5, 0, 0);
    }
    b.addBox('matte', '#1e242c', 0.05, 0.118, 0.09, -0.11, 0.06, 0.19); // spec band wrap
    // Trailing Romex tail with stripped black/white/bare-copper conductors
    b.addTube('matte', '#eab308', [[-0.11, 0.022, 0.21], [0.06, 0.016, 0.22], [0.16, 0.016, 0.18]], 0.010, 12, 8);
    b.addCylinder('matte', '#111827', 0.0035, 0.0035, 0.06, 6, 0.19, 0.016, 0.165, 0, 0.4, Math.PI * 0.5);
    b.addCylinder('matte', '#f8fafc', 0.0035, 0.0035, 0.06, 6, 0.19, 0.016, 0.180, 0, 0.2, Math.PI * 0.5);
    b.addCylinder('metal', '#b87342', 0.0032, 0.0032, 0.065, 6, 0.19, 0.016, 0.195, 0, 0.0, Math.PI * 0.5);
    // 2 Carlon blue 1-gang nail-on boxes with captive framing nails & wire-nut pouch
    for (const bz of [0.06, -0.12]) {
      b.addBevelBox('matte', '#2563eb', 0.068, 0.098, 0.082, 0.004, 0.22, 0.049, bz);
      b.addBox('matte', '#1d4ed8', 0.056, 0.086, 0.01, 0.22, 0.049, bz + 0.038);
      b.addCylinder('metal', '#cbd2d9', 0.0025, 0.0025, 0.075, 6, 0.22, 0.105, bz, 0, 0, 0.65);
      b.addCylinder('metal', '#cbd2d9', 0.0025, 0.0025, 0.075, 6, 0.22, 0.012, bz, 0, 0, 0.65);
    }
    // Winged yellow & red wire-nuts sitting beside boxes
    b.addCylinder('matte', '#dc2626', 0.009, 0.013, 0.028, 8, 0.31, 0.014, -0.02);
    b.addCylinder('matte', '#eab308', 0.008, 0.012, 0.026, 8, 0.34, 0.013, 0.02);
  }
  b.flush(body, mats, dGeo, 'elec_roughin');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('romex_plug', 'electrical_service_wall', 'plug', '12/2 NM-B Branch Home-Run', 'NEC 200A Load Center & Romex Bay', [0, 0.06, -0.08], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('romex_panel_plug', 'ac_120v_nema_5_15', 'plug', '200A Load Center Feeder', '120V 15A/20A Branch Circuit', [-0.1, 0.09, 0], [0, 1, 0], 'elec_service_panel_200a_v1'),
  ]);
}

/** 13. Central Air 3-Ton Condenser, Gas Furnace & Spiral Ductwork */
export function buildHvacUnitAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=AC Condenser, 1=Gas Furnace, 2=Spiral Duct
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_hvac_unit_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('roundover');
  let fanGroup: THREE.Group | null = null;

  if (kind === 1) {
    // High-efficiency gas furnace air handler
    b.addBox('metal', '#84909c', 0.56, 1.38, 0.72, 0, 0.69, 0);
    b.addBox('matte', '#2a303a', 0.48, 0.58, 0.02, 0, 0.42, 0.365);
    b.addBox('metal', '#bcc4cc', 0.44, 0.28, 0.52, 0, 1.52, 0); // supply plenum collar
    b.addCylinder('matte', '#f1f5f9', 0.036, 0.036, 0.42, 10, 0.16, 1.58, 0.12); // PVC flue
  } else if (kind === 2) {
    // Galvanized rectangular trunk duct + 2 flex takeoff collars + floor register
    b.addBox('metal', '#b8c0c8', 1.84, 0.28, 0.42, 0, 0.14, 0);
    b.addCylinder('metal', '#a4aeb8', 0.10, 0.10, 0.28, 14, -0.45, 0.14, 0.30, Math.PI * 0.5, 0, 0);
    b.addCylinder('metal', '#a4aeb8', 0.10, 0.10, 0.28, 14, 0.45, 0.14, 0.30, Math.PI * 0.5, 0, 0);
  } else {
    // 3-Ton outdoor AC condenser unit with louvered coil cabinet, wire spiral grille & spinning fan!
    b.addBox('masonry', '#989ea4', 0.94, 0.08, 0.94, 0, 0.04, 0); // composite pad
    b.addBox('metal', '#2a313a', 0.72, 0.76, 0.72, 0, 0.48, 0); // dark interior condenser fin coil
    // 4 galvanized corner posts + top/bottom stamped steel shrouds
    for (const [cx, cz] of [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]]) {
      b.addBox('metal', '#6e7782', 0.08, 0.82, 0.08, cx, 0.49, cz);
    }
    b.addBox('metal', '#6e7782', 0.82, 0.06, 0.82, 0, 0.11, 0);
    b.addBox('metal', '#6e7782', 0.84, 0.055, 0.84, 0, 0.89, 0);
    // Louvered horizontal cabinet slats on all 4 sides
    for (let s = 0; s < 9; s++) {
      const ly = 0.18 + s * 0.075;
      b.addBox('metal', '#7a8490', 0.72, 0.028, 0.02, 0, ly, 0.405, 0.28, 0, 0);
      b.addBox('metal', '#7a8490', 0.72, 0.028, 0.02, 0, ly, -0.405, -0.28, 0, 0);
      b.addBox('metal', '#7a8490', 0.02, 0.028, 0.72, 0.405, ly, 0, 0, 0, -0.28);
      b.addBox('metal', '#7a8490', 0.02, 0.028, 0.72, -0.405, ly, 0, 0, 0, 0.28);
    }
    b.addCylinder('matte', '#161b22', 0.32, 0.32, 0.035, 22, 0, 0.915, 0);
    // Concentric wire spiral safety fan guard above spinning blades
    for (const r of [0.11, 0.19, 0.27, 0.34]) {
      b.addTorus('metal', '#2a3038', r, 0.006, 6, 24, 0, 0.968, 0, Math.PI * 0.5, 0, 0);
    }
    b.addBox('metal', '#2a3038', 0.70, 0.01, 0.012, 0, 0.972, 0);
    b.addBox('metal', '#2a3038', 0.012, 0.01, 0.70, 0, 0.972, 0);
    // Spinning 3-blade condenser fan inside shroud
    const fg = new THREE.Group();
    fg.position.set(0, 0.935, 0);
    const fb = new ConstructionBatcher('chamfer');
    fb.addCylinder('metal', '#3a424c', 0.06, 0.06, 0.03, 10, 0, 0, 0);
    for (let i = 0; i < 3; i++) {
      fb.addBox('metal', '#c8d0d8', 0.24, 0.012, 0.095, Math.cos((i * 2 * Math.PI) / 3) * 0.14, 0, Math.sin((i * 2 * Math.PI) / 3) * 0.14, 0.18, -(i * 2 * Math.PI) / 3, 0);
    }
    fb.flush(fg, mats, dGeo, 'ac_fan');
    body.add(fg);
    fanGroup = fg;
    // Service valves, insulated suction line & bare copper liquid lineset + electrical whip
    b.addBox('metal', '#525b66', 0.06, 0.24, 0.16, 0.42, 0.24, -0.26);
    b.addCylinder('matte', '#1a2028', 0.022, 0.022, 0.28, 10, 0.54, 0.26, -0.22, 0, 0, Math.PI * 0.5);
    b.addCylinder('metal', '#b87342', 0.012, 0.012, 0.28, 8, 0.54, 0.20, -0.29, 0, 0, Math.PI * 0.5);
  }
  b.flush(body, mats, dGeo, 'hvac_unit');
  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    [
      makeSocket('hvac_plug', 'hvac_plenum_duct', 'plug', 'HVAC Trunk Plenum Flange', 'Galvanized 14"×10" Trunk Duct', [0, 0.91, 0], [0, -1, 0], 'const_house_kit_v1'),
    ],
    [],
    fanGroup ? (dt) => { fanGroup!.rotation.y += dt * 7.5; } : undefined,
    Boolean(fanGroup),
  );
}

/** 14. Hardwood Planks, Waterproof LVP & Porcelain Tile Pack */
export function buildFlooringTileAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=White Oak, 1=Grey LVP, 2=Marble Porcelain
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_flooring_tile_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  if (kind === 2) {
    // 24"x24" large-format marble porcelain tile stack
    for (let i = 0; i < 6; i++) {
      b.addBox('masonry', i % 2 === 0 ? '#eef1f5' : '#e2e7ed', 0.61, 0.014, 0.61, 0, 0.007 + i * 0.016, 0);
    }
    b.addBox('matte', '#f8fafc', 0.61, 0.014, 0.61, 0.34, 0.007, 0.02, 0, 0.08, 0);
  } else {
    const colA = kind === 1 ? '#8b9198' : '#c9a16f';
    const colB = kind === 1 ? '#798088' : '#b88e5b';
    for (let layer = 0; layer < 4; layer++) {
      for (let p = 0; p < 3; p++) {
        b.addBox(kind === 1 ? 'matte' : 'wood', (layer + p) % 2 === 0 ? colA : colB, 0.16, 0.018, 1.24, -0.17 + p * 0.17, 0.009 + layer * 0.02, 0);
      }
    }
    b.addBox(kind === 1 ? 'matte' : 'wood', colA, 0.16, 0.018, 1.24, 0.36, 0.009, 0.06, 0, 0.09, 0);
  }
  b.flush(body, mats, dGeo, 'flooring_tile');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('floor_plug', 'subfloor_joist_bay', 'plug', 'Tongue-and-Groove Subfloor Base', '3/4" Tongue-and-Groove Deck', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
  ]);
}

/** 15. 5-Gallon Paint Bucket, Roller Tray, Brush & Airless HVLP Sprayer */
export function buildPaintStationAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0);
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_paint_station_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  if (kind === 2) {
    // Wheeled Airless HVLP Paint Sprayer Cart + Coiled High-Pressure Hose & Spray Gun!
    b.addBox('metal', '#2a3038', 0.42, 0.04, 0.44, 0, 0.14, 0);
    b.addCylinder('matte', '#1e242c', 0.12, 0.12, 0.055, 16, -0.22, 0.12, -0.14, 0, 0, Math.PI * 0.5);
    b.addCylinder('matte', '#1e242c', 0.12, 0.12, 0.055, 16, 0.22, 0.12, -0.14, 0, 0, Math.PI * 0.5);
    b.addBevelBox('matte', '#eab308', 0.28, 0.34, 0.30, 0.016, 0, 0.33, 0);
    b.addCylinder('metal', '#b0b8c0', 0.052, 0.052, 0.22, 14, 0, 0.28, 0.17); // stainless piston pump
    b.addCylinder('metal', '#c8d0d8', 0.016, 0.016, 0.74, 8, -0.16, 0.50, -0.18);
    b.addCylinder('metal', '#c8d0d8', 0.016, 0.016, 0.74, 8, 0.16, 0.50, -0.18);
    b.addCylinder('metal', '#c8d0d8', 0.016, 0.016, 0.34, 8, 0, 0.87, -0.18, 0, 0, Math.PI * 0.5);
    // Coiled blue airless hose draped on handle + spray gun
    b.addTorus('matte', '#2563eb', 0.14, 0.012, 8, 22, 0, 0.66, -0.22);
    b.addTorus('matte', '#1d4ed8', 0.125, 0.012, 8, 20, 0, 0.66, -0.245);
    b.addTube('matte', '#1e242c', [[0, 0.24, 0.20], [0.10, 0.14, 0.28], [0.16, 0.06, 0.24]], 0.014, 10, 8); // suction tube
    b.addBox('metal', '#cbd2d9', 0.026, 0.036, 0.16, 0.18, 0.88, -0.06); // spray gun barrel
    b.addBox('matte', '#1e242c', 0.026, 0.11, 0.032, 0.18, 0.82, -0.11, 0.22, 0, 0); // gun grip
  } else {
    // Signature Home Depot-style 5-gallon ribbed Lathe bucket + wire bail + angled brush + roller tray!
    const bCol = kind === 1 ? '#2563eb' : '#f97316';
    b.addLathe(
      'matte',
      bCol,
      [
        [0.0, 0.0],
        [0.132, 0.0],
        [0.148, 0.28],
        [0.158, 0.29],
        [0.150, 0.305],
        [0.160, 0.33],
        [0.152, 0.345],
        [0.162, 0.365],
        [0.148, 0.365],
      ],
      24,
      -0.16,
      0,
      0,
    );
    b.addCylinder('matte', '#f8fafc', 0.165, 0.165, 0.028, 24, -0.16, 0.376, 0); // snap lid
    // Curved chrome wire bail handle
    b.addTube(
      'metal',
      '#cfd6de',
      [
        [-0.32, 0.33, 0],
        [-0.31, 0.22, 0.16],
        [-0.16, 0.17, 0.20],
        [-0.01, 0.22, 0.16],
        [0.0, 0.33, 0],
      ],
      0.005,
      16,
      8,
    );
    // 2.5" angled sash paintbrush resting atop lid
    b.addBox('wood', '#d4ad75', 0.042, 0.016, 0.13, -0.16, 0.398, -0.04, 0, 0.35, 0);
    b.addBox('metal', '#cbd2d9', 0.056, 0.018, 0.036, -0.135, 0.398, 0.035, 0, 0.35, 0);
    b.addBox('matte', '#3a3530', 0.054, 0.014, 0.068, -0.115, 0.398, 0.085, 0, 0.35, 0);
    // Deep-well roller tray, white paint pool & roller with bent steel frame
    b.addBox('matte', '#1e242c', 0.28, 0.05, 0.38, 0.20, 0.025, 0);
    b.addBox('matte', '#f8fafc', 0.24, 0.012, 0.19, 0.20, 0.052, -0.05);
    b.addCylinder('matte', '#fef08a', 0.032, 0.032, 0.23, 14, 0.20, 0.082, 0.08, 0, 0, Math.PI * 0.5);
    b.addTube('metal', '#cbd2d9', [[0.09, 0.082, 0.08], [0.09, 0.082, 0.14], [0.20, 0.088, 0.16], [0.20, 0.10, 0.22]], 0.006, 12, 8);
    b.addCylinder('matte', '#dc2626', 0.016, 0.018, 0.14, 10, 0.20, 0.125, 0.28, 1.25, 0, 0);
  }
  b.flush(body, mats, dGeo, 'paint_station');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('paint_plug', 'workbench_clamp_rail', 'plug', 'Bench Base Footprint', 'Heavy Jobsite Bench Surface', [0, 0, 0], [0, -1, 0], 'const_workbench_sawhorse_v1'),
  ]);
}

/** 16. Simpson Strong-Tie Connectors, Framing Nails & Lag Bolt Kit */
export function buildHardwareOrganizerAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_hardware_organizer_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('chamfer');

  // Compartmentalized yellow/black clear-lid parts organizer w/ 6 removable yellow cups, latches & front carry handle
  b.addBevelBox('matte', '#1e242c', 0.44, 0.092, 0.34, 0.008, 0, 0.046, 0);
  b.addBox('matte', '#11161d', 0.40, 0.078, 0.30, 0, 0.052, 0);
  const cupXs = [-0.132, 0.0, 0.132];
  const cupZs = [-0.072, 0.072];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 3; c++) {
      const cx = cupXs[c];
      const cz = cupZs[r];
      // Hollow-look yellow bin walls + sorted hardware inside (brass deck screws, galvanized hex nuts, lag bolts!)
      b.addBox('matte', '#facc15', 0.122, 0.01, 0.132, cx, 0.02, cz);
      b.addBox('matte', '#eab308', 0.122, 0.066, 0.008, cx, 0.054, cz - 0.062);
      b.addBox('matte', '#eab308', 0.122, 0.066, 0.008, cx, 0.054, cz + 0.062);
      b.addBox('matte', '#eab308', 0.008, 0.066, 0.132, cx - 0.057, 0.054, cz);
      b.addBox('matte', '#eab308', 0.008, 0.066, 0.132, cx + 0.057, 0.054, cz);
      if (r === 0) {
        // Gold Star-drive deck screws
        for (let k = -2; k <= 2; k++) {
          b.addCylinder('metal', '#d4a64a', 0.003, 0.002, 0.072, 6, cx + k * 0.016, 0.036, cz, Math.PI * 0.5, 0.15 * k, 0);
        }
      } else {
        // Galvanized hex lag nuts & fender washers
        for (let k = -1; k <= 1; k++) {
          b.addCylinder('metal', '#cbd2d9', 0.014, 0.014, 0.009, 6, cx + k * 0.03, 0.032, cz - 0.018);
          b.addTorus('metal', '#aeb6be', 0.013, 0.003, 6, 12, cx + k * 0.03, 0.030, cz + 0.022, Math.PI * 0.5, 0, 0);
        }
      }
    }
  }
  // Snap latches, molded front grip & crystal-clear polycarbonate lid
  b.addBox('matte', '#facc15', 0.042, 0.034, 0.016, -0.14, 0.074, 0.175);
  b.addBox('matte', '#facc15', 0.042, 0.034, 0.016, 0.14, 0.074, 0.175);
  b.addBox('matte', '#1e242c', 0.14, 0.024, 0.032, 0, 0.048, 0.184);
  b.addBox('glass', '#dbeafe', 0.425, 0.008, 0.325, 0, 0.096, 0);

  // Galvanized steel Simpson Strong-Tie LUS28 2x8 joist hanger w/ speed-prong tabs & nail holes
  b.addBox('metal', '#bcc4cc', 0.046, 0.006, 0.14, 0.32, 0.003, 0);
  b.addBox('metal', '#bcc4cc', 0.006, 0.184, 0.14, 0.298, 0.092, 0);
  b.addBox('metal', '#bcc4cc', 0.006, 0.184, 0.14, 0.342, 0.092, 0);
  b.addBox('metal', '#a8b2bc', 0.036, 0.16, 0.006, 0.28, 0.092, -0.07);
  b.addBox('metal', '#a8b2bc', 0.036, 0.16, 0.006, 0.36, 0.092, -0.07);
  for (const hy of [0.045, 0.095, 0.145]) {
    b.addCylinder('matte', '#1e242c', 0.003, 0.003, 0.01, 6, 0.28, hy, -0.07, Math.PI * 0.5, 0, 0);
    b.addCylinder('matte', '#1e242c', 0.003, 0.003, 0.01, 6, 0.36, hy, -0.07, Math.PI * 0.5, 0, 0);
  }
  // Open-top red framing nail carton + 21° plastic-collated framing nail strip resting beside it
  b.addBevelBox('matte', '#dc2626', 0.18, 0.13, 0.14, 0.005, -0.35, 0.065, -0.02);
  b.addBox('matte', '#fef2f2', 0.14, 0.046, 0.006, -0.35, 0.072, 0.051); // printed spec label
  for (let n = 0; n < 9; n++) {
    b.addCylinder('metal', '#c78352', 0.0022, 0.0022, 0.082, 6, -0.39 + n * 0.010, 0.041, 0.10, 0, 0, -0.32);
  }
  b.addBox('matte', '#f97316', 0.098, 0.008, 0.008, -0.35, 0.052, 0.10);

  b.flush(body, mats, dGeo, 'hardware_organizer');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('hw_plug', 'workbench_clamp_rail', 'plug', 'Fastener Caddy Base', 'Heavy Jobsite Bench Surface', [0, 0, 0], [0, -1, 0], 'const_workbench_sawhorse_v1'),
  ]);
}
