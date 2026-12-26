import * as THREE from 'three';
import { getDefaultKinematicConstraint } from '../../config/vrmKinematics';
import { GeneratedAssetHandle } from '../../families/types';
import { ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { hash01 } from '../../utils/hash';
import {
  ConstructionBatcher,
  createConstructionMaterials,
  finalizeConstructionAsset,
  makeSocket,
} from './constructionCommon';

/**
 * 23. Kitchen Cabinetry, Farmhouse Apron Sink, Butcher-Block Island & Pro Range Hood
 */
export function buildKitchenCabinetAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=Shaker Sink Base + Uppers, 1=Butcher-Block Island, 2=Pro Range Hood
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_kitchen_cabinet_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('roundover');

  if (kind === 1) {
    // 60" Kitchen Island with thick Maple Butcher-Block Top & Breakfast Overhang
    const w = 1.62;
    const d = 0.92;
    const baseH = 0.86;
    const bodyCol = '#2d4659'; // Navy Craftsman island finish
    // Recessed toe-kick plinth
    b.addBox('wood', '#1f3240', w - 0.14, 0.10, d - 0.30, 0, 0.05, 0.08);
    // Main island cabinet box
    b.addBox('wood', bodyCol, w - 0.08, baseH - 0.10, d - 0.24, 0, 0.10 + (baseH - 0.10) * 0.5, 0.08);
    // 3 deep Shaker pot drawers on front (+Z) with satin brass cup pulls
    for (let c = -1; c <= 1; c++) {
      const cx = c * 0.49;
      for (const [dy, dh] of [
        [0.74, 0.17],
        [0.48, 0.28],
        [0.22, 0.22],
      ] as const) {
        b.addRoutedShakerDoor('wood', '#355268', '#223848', 0.45, dh, 0.024, 0.045, cx, dy, d * 0.5 - 0.03);
        b.addChamferBox('metal', '#d4a64a', 0.14, 0.018, 0.028, 0.004, cx, dy + (dh > 0.2 ? 0.06 : 0), d * 0.5 - 0.005);
      }
    }
    // Rear decorative chamfered wainscot corbel brackets supporting 0.26m breakfast bar overhang
    for (const bx of [-0.62, 0, 0.62]) {
      b.addChamferBox('wood', bodyCol, 0.065, 0.22, 0.22, 0.008, bx, baseH - 0.12, -d * 0.5 + 0.16);
    }
    // Thick 1.75" CNC-routed ogee laminated maple butcher-block top
    b.addRoutedOgeeSlab('wood', '#cfa06a', w, 0.054, d, 0.014, 0, baseH + 0.027, 0);
    // Side brushed-brass dish towel rail
    b.addCylinder('metal', '#d4a64a', 0.010, 0.010, 0.54, 10, w * 0.5 - 0.01, 0.72, 0.08, Math.PI * 0.5, 0, 0);
  } else if (kind === 2) {
    // 36" Pro Stainless Chimney Range Hood & Flanked Shaker Upper Cabinets w/ Ogee Crown Molding on Backsplash Wall
    b.addBox('masonry', '#eef2f5', 2.16, 1.56, 0.05, 0, 0.78, -0.26); // tiled wall mount backer
    // Brushed stainless pyramidal range hood canopy + chimney flue + baffle filters + warm LED bar
    b.addChamferBox('metal', '#c8d0d8', 0.92, 0.10, 0.52, 0.008, 0, 0.78, 0.02);
    b.addCylinder('metal', '#bcc5ce', 0.22, 0.54, 0.32, 4, 0, 0.99, 0.0, 0, Math.PI * 0.25, 0);
    b.addChamferBox('metal', '#cfd7df', 0.30, 0.44, 0.28, 0.006, 0, 1.34, -0.08);
    // Dual stainless baffle grease filters & control buttons
    b.addBox('metal', '#8e98a4', 0.38, 0.03, 0.36, -0.21, 0.725, 0.04);
    b.addBox('metal', '#8e98a4', 0.38, 0.03, 0.36, 0.21, 0.725, 0.04);
    b.addBox('emissive', '#fff2cc', 0.72, 0.018, 0.04, 0, 0.725, -0.16);
    // Flanked Shaker upper cabinets (left & right) with routed stiles & classical ogee crown molding
    for (const sx of [-0.78, 0.78]) {
      b.addBox('wood', '#f2efe9', 0.58, 0.88, 0.34, sx, 1.12, -0.06);
      b.addRoutedShakerDoor('wood', '#ebe7df', '#ded9cf', 0.54, 0.82, 0.024, 0.062, sx, 1.12, 0.12);
      b.addBox('glass', '#cde8f6', 0.38, 0.64, 0.028, sx, 1.12, 0.122);
      b.addRoutedCrownMolding('wood', '#f6f3ec', 0.62, 0.066, 0.048, sx, 1.59, 0.125);
      b.addBox('metal', '#2a3038', 0.018, 0.14, 0.025, sx + (sx < 0 ? 0.21 : -0.21), 0.88, 0.142);
    }
    // Counter ledge base below for clean floor grounding
    b.addRoutedOgeeSlab('wood', '#e8e4dc', 2.16, 0.12, 0.58, 0.016, 0, 0.06, 0.0);
  } else {
    // 72" Complete Routed Shaker Kitchen Sink Base, Ogee Quartz Countertop, Stainless Apron Sink & Gooseneck Faucet
    const w = 1.92;
    const d = 0.64;
    const cabH = 0.86;
    const cabCol = '#f3f0e8';
    const cabInset = '#ded8cc';
    // Toe-kick + split cabinet carcass leaving a TRUE open bay for the recessed stainless farmhouse sink!
    b.addBox('wood', '#d5d0c5', w - 0.04, 0.10, d - 0.08, 0, 0.05, -0.03);
    b.addBox('wood', cabCol, 0.62, cabH - 0.10, d, -0.65, 0.10 + (cabH - 0.10) * 0.5, 0); // left cabinet carcass
    b.addBox('wood', cabCol, 0.62, cabH - 0.10, d, 0.65, 0.10 + (cabH - 0.10) * 0.5, 0); // right cabinet carcass
    b.addBox('wood', cabCol, 0.68, 0.12, d, 0, 0.16, 0); // lower under-sink cabinet floor shelf (open above for P-trap!)
    b.addBox('wood', cabCol, 0.68, 0.22, 0.12, 0, 0.75, -d * 0.5 + 0.06); // rear plumbing/faucet ledger
    // Left & right CNC-routed Shaker drawer/door stacks flanking center farmhouse sink bay
    for (const sx of [-0.66, 0.66]) {
      b.addRoutedShakerDoor('wood', cabCol, cabInset, 0.56, 0.17, 0.024, 0.042, sx, 0.75, d * 0.5 + 0.012);
      b.addChamferBox('metal', '#222830', 0.14, 0.018, 0.026, 0.004, sx, 0.75, d * 0.5 + 0.035);
      b.addRoutedShakerDoor('wood', cabCol, cabInset, 0.56, 0.52, 0.024, 0.058, sx, 0.38, d * 0.5 + 0.012);
      b.addChamferBox('metal', '#222830', 0.018, 0.14, 0.026, 0.004, sx + (sx < 0 ? 0.22 : -0.22), 0.52, d * 0.5 + 0.035);
    }
    // Center under-sink routed Shaker doors below stainless farmhouse apron front
    for (const cx of [-0.16, 0.16]) {
      b.addRoutedShakerDoor('wood', cabCol, cabInset, 0.30, 0.48, 0.024, 0.046, cx, 0.36, d * 0.5 + 0.012);
      b.addChamferBox('metal', '#222830', 0.018, 0.12, 0.026, 0.004, cx + (cx < 0 ? 0.10 : -0.10), 0.48, d * 0.5 + 0.035);
    }
    // Stainless steel apron-front farmhouse sink basin (deep hollow brushed stainless tub!)
    b.addChamferBox('metal', '#cfd7df', 0.68, 0.24, 0.035, 0.006, 0, 0.74, d * 0.5 + 0.015); // proud chamfered stainless apron
    b.addBox('metal', '#9aa6b2', 0.66, 0.024, 0.48, 0, 0.65, 0.02); // recessed basin floor
    b.addCylinder('metal', '#4e5864', 0.048, 0.048, 0.014, 14, 0, 0.666, 0.02); // basket strainer drain
    b.addCylinder('metal', '#222830', 0.024, 0.024, 0.016, 12, 0, 0.668, 0.02); // inner drain throat
    b.addBox('metal', '#b4bec8', 0.024, 0.22, 0.48, -0.32, 0.76, 0.02); // left inner basin wall
    b.addBox('metal', '#b4bec8', 0.024, 0.22, 0.48, 0.32, 0.76, 0.02); // right inner basin wall
    b.addBox('metal', '#b4bec8', 0.66, 0.22, 0.024, 0, 0.76, -0.21); // rear inner basin wall
    b.addBox('metal', '#b4bec8', 0.66, 0.22, 0.024, 0, 0.76, 0.25); // front inner basin wall
    // Under-sink chrome tubular P-trap & hot/cold braided supply lines routed to rear wet wall
    b.addRoutedHookupLine(
      'metal',
      '#cbd5e1',
      '#d4a64a',
      [
        [0, 0.64, 0.02],
        [0, 0.44, 0.03],
        [0, 0.50, -0.14],
        [0, 0.48, -d * 0.5 + 0.05],
      ],
      0.018,
      16,
    );
    for (const [hx, hCol] of [
      [-0.12, '#ef4444'],
      [0.12, '#3b82f6'],
    ] as const) {
      b.addRoutedHookupLine(
        'metal',
        hCol,
        '#d4a64a',
        [
          [hx, 0.34, -d * 0.5 + 0.06],
          [hx * 0.7, 0.58, -0.20],
          [hx * 0.35, 0.84, -0.24],
        ],
        0.007,
        14,
      );
    }

    // Routed Ogee Quartz countertop with TRUE `CW` aperture cutout over the sink!
    b.addRoutedOgeeSlab('masonry', '#f2f4f7', w + 0.06, 0.046, d + 0.04, 0.013, 0, cabH + 0.023, 0.01, 0, [
      { cx: 0, cz: 0.01, w: 0.64, d: 0.46 },
    ]);

    // Curved TubeGeometry pull-down gooseneck faucet & side lever handle
    b.addCylinder('metal', '#222830', 0.024, 0.028, 0.06, 14, 0, cabH + 0.065, -0.25);
    b.addTube(
      'metal',
      '#222830',
      [
        [0, cabH + 0.08, -0.25],
        [0, cabH + 0.30, -0.25],
        [0, cabH + 0.42, -0.18],
        [0, cabH + 0.40, -0.07],
        [0, cabH + 0.29, -0.04],
      ],
      0.014,
      20,
      10,
    );
    b.addCylinder('metal', '#222830', 0.022, 0.018, 0.05, 12, 0, cabH + 0.275, -0.04); // spray head
    b.addBox('metal', '#222830', 0.075, 0.016, 0.016, 0.055, cabH + 0.12, -0.25); // mixer lever

    // Chamfered marble subway tile backsplash strip
    b.addChamferBox('masonry', '#e6eaef', w + 0.06, 0.46, 0.024, 0.005, 0, cabH + 0.27, -d * 0.5 + 0.01);
  }

  b.flush(body, mats, dGeo, 'kitchen_cabinet');
  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'kitchen_counter_interact',
      role: 'interact_point',
      label: 'Kitchen Sink / Prep Counter',
      position: [0, 0.90, 0.52],
      rotationEuler: [0, Math.PI, 0],
      kinematicConstraint: getDefaultKinematicConstraint('interact_point'),
    },
  ];
  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    [
      makeSocket('kitchen_plumb_plug', 'plumbing_wet_wall', 'plug', 'Kitchen Drain & Hot/Cold Stub', '3" PVC DWV + PEX-A Manifold Bay', [0, 0.52, -0.32], [0, 0, -1], 'const_house_kit_v1'),
      makeSocket('kitchen_floor_plug', 'subfloor_joist_bay', 'plug', 'Base Cabinet Floor Toe-Kick', '3/4" Tongue-and-Groove Deck', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
    ],
    vrmAnchors,
  );
}

/**
 * 24. 6-Gallon Pancake Air Compressor, Coiled Pneumatic Hose & 21° Framing Nailer
 */
export function buildAirCompressorAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=6-Gal Pancake + Nailer, 1=Twin-Stack Pro, 2=Cordless Brad Nailer
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_air_compressor_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('chamfer');

  if (kind === 1) {
    // Pro Twin-Stack Wheeled Jobsite Air Compressor (8-Gallon)
    // Dual horizontal red cylindrical tanks
    b.addCylinder('metal', '#c81e1e', 0.125, 0.125, 0.64, 20, -0.14, 0.22, 0, Math.PI * 0.5, 0, 0);
    b.addCylinder('metal', '#c81e1e', 0.125, 0.125, 0.64, 20, 0.14, 0.22, 0, Math.PI * 0.5, 0, 0);
    // Welded tubular steel roll-cage frame & front wheelbarrow handle
    b.addBox('metal', '#1f242c', 0.54, 0.028, 0.68, 0, 0.36, 0);
    b.addCylinder('matte', '#161b22', 0.12, 0.12, 0.06, 18, 0, 0.12, 0.44, 0, 0, Math.PI * 0.5);
    b.addCylinder('metal', '#cbd2d9', 0.055, 0.055, 0.065, 12, 0, 0.12, 0.44, 0, 0, Math.PI * 0.5);
    for (const sx of [-0.24, 0.24]) {
      b.addBox('metal', '#2a3038', 0.028, 0.12, 0.028, sx, 0.06, -0.26); // rear rubber legs
      b.addTube(
        'metal',
        '#222830',
        [
          [sx, 0.36, 0.34],
          [sx, 0.58, 0.28],
          [sx, 0.58, -0.32],
          [sx, 0.48, -0.58],
        ],
        0.015,
        18,
        8,
      );
    }
    // Cast-iron twin-cylinder motor & finned compressor head
    b.addCylinder('metal', '#2a3038', 0.09, 0.09, 0.24, 16, -0.10, 0.46, 0.04, Math.PI * 0.5, 0, 0);
    b.addBox('metal', '#4e5864', 0.16, 0.17, 0.16, 0.11, 0.46, 0.04);
    for (let f = 0; f < 4; f++) {
      b.addBox('metal', '#8e98a4', 0.19, 0.012, 0.18, 0.11, 0.41 + f * 0.036, 0.04);
    }
    // Dual brass quick-connect couplers & pressure gauges
    b.addCylinder('metal', '#d4a64a', 0.028, 0.028, 0.016, 14, -0.06, 0.46, -0.30, Math.PI * 0.5, 0, 0);
    b.addCylinder('metal', '#d4a64a', 0.028, 0.028, 0.016, 14, 0.06, 0.46, -0.30, Math.PI * 0.5, 0, 0);
    b.addCylinder('matte', '#f8fafc', 0.022, 0.022, 0.018, 12, -0.06, 0.46, -0.305, Math.PI * 0.5, 0, 0);
    b.addCylinder('matte', '#f8fafc', 0.022, 0.022, 0.018, 12, 0.06, 0.46, -0.305, Math.PI * 0.5, 0, 0);
  } else if (kind === 2) {
    // 18-Gauge Cordless Brad Nailer & Galvanized Nail Strips
    b.addBox('matte', '#161b22', 0.088, 0.068, 0.12, 0, 0.034, -0.04); // 20V battery pack
    b.addBox('matte', '#eab308', 0.064, 0.14, 0.046, 0, 0.125, -0.03, 0.22, 0, 0); // grip
    b.addBox('matte', '#1e242c', 0.068, 0.095, 0.26, 0, 0.24, 0.03); // brushless flywheel body
    b.addBox('matte', '#eab308', 0.072, 0.075, 0.19, 0, 0.24, 0.01); // yellow upper cowl
    b.addBox('metal', '#8e98a4', 0.038, 0.15, 0.055, 0, 0.18, 0.16); // nose striker channel
    b.addBox('metal', '#2a3038', 0.028, 0.052, 0.24, 0, 0.095, 0.07, 0.18, 0, 0); // angled brad magazine
    b.addBox('matte', '#dc2626', 0.018, 0.026, 0.032, 0, 0.175, 0.025); // trigger
    b.addBox('emissive', '#fff7e0', 0.026, 0.016, 0.012, 0, 0.11, 0.165); // LED worklight
    // Spare brad nail strips beside nailer
    for (let s = 0; s < 3; s++) {
      b.addBox('metal', '#cbd2d9', 0.008, 0.044, 0.14, 0.12 + s * 0.018, 0.022, 0.02);
    }
  } else {
    // 6-Gallon Red Pancake Compressor + Coiled Orange Hose + 21° Framing Nailer!
    // Sculpted LatheGeometry domed pancake pressure tank
    b.addLathe(
      'metal',
      '#dc2626',
      [
        [0.002, 0.03],
        [0.14, 0.035],
        [0.215, 0.075],
        [0.228, 0.13],
        [0.232, 0.155], // rolled weld flange
        [0.228, 0.18],
        [0.215, 0.24],
        [0.14, 0.285],
        [0.002, 0.295],
      ],
      28,
      -0.16,
      0,
      0,
    );
    // 3 rubber tripod anti-vibration feet
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3 + 0.5;
      b.addCylinder('matte', '#161b22', 0.024, 0.028, 0.042, 12, -0.16 + Math.cos(a) * 0.16, 0.021, Math.sin(a) * 0.16);
    }
    // Top black pump shroud, carry handle & dual gauges
    b.addBevelBox('matte', '#1e242c', 0.27, 0.14, 0.23, 0.014, -0.16, 0.35, -0.01);
    b.addTube(
      'metal',
      '#2a3038',
      [
        [-0.25, 0.39, 0.0],
        [-0.25, 0.48, 0.0],
        [-0.07, 0.48, 0.0],
        [-0.07, 0.39, 0.0],
      ],
      0.013,
      16,
      8,
    );
    for (const [gi, gx] of [
      [0, -0.215],
      [1, -0.105],
    ] as const) {
      b.addCylinder('metal', '#2a3038', 0.030, 0.030, 0.022, 16, gx, 0.37, 0.112, Math.PI * 0.5, 0, 0); // bezel
      b.addCylinder('matte', '#f8fafc', 0.024, 0.024, 0.024, 16, gx, 0.37, 0.115, Math.PI * 0.5, 0, 0); // dial face
      b.addBox('matte', '#dc2626', 0.004, 0.018, 0.004, gx + (gi === 0 ? 0.004 : -0.003), 0.374, 0.128, 0, 0, gi === 0 ? -0.55 : 0.42); // PSI needle
    }
    b.addCylinder('matte', '#dc2626', 0.024, 0.020, 0.030, 14, -0.16, 0.315, 0.116, Math.PI * 0.5, 0, 0); // regulator knob
    // Brass quick-connect coupler exiting right side of shroud
    b.addCylinder('metal', '#d4a64a', 0.013, 0.013, 0.052, 12, -0.012, 0.33, 0.06, 0, 0, Math.PI * 0.5);

    // Silky-smooth helical orange pneumatic air hose with tangent lead-in & lead-out into nailer air fitting!
    const hosePts: Array<[number, number, number]> = [
      [0.010, 0.33, 0.06],
      [0.055, 0.31, 0.065],
      [0.082, 0.22, 0.06],
      [0.088, 0.115, 0.04],
    ];
    const turns = 5;
    const steps = 60;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = t * turns * Math.PI * 2;
      const hx = 0.095 + t * 0.20;
      const hy = 0.055 + Math.sin(angle) * 0.038;
      const hz = 0.01 + Math.cos(angle) * 0.044;
      hosePts.push([hx, Math.max(0.014, hy), hz]);
    }
    hosePts.push([0.325, 0.052, -0.05], [0.355, 0.062, -0.095]);
    b.addTube('matte', '#f97316', hosePts, 0.0075, 110, 10);

    // Grounded 21° Pneumatic Framing Nailer resting beside compressor on y = 0
    // Angled 21° anodized aluminum nail magazine (bottom foot rests solidly at y = 0.015)
    b.addBox('metal', '#2a3038', 0.026, 0.058, 0.34, 0.38, 0.088, 0.02, -0.36, 0, 0);
    b.addBox('matte', '#f97316', 0.018, 0.024, 0.24, 0.38, 0.092, 0.02, -0.36, 0, 0); // orange plastic-collated nails
    // Rubberized black pistol grip + trigger guard + red trigger + swivel brass coupler at grip butt
    b.addBox('matte', '#1e242c', 0.042, 0.048, 0.16, 0.38, 0.135, -0.03, -0.26, 0, 0);
    b.addBox('matte', '#dc2626', 0.016, 0.026, 0.028, 0.38, 0.155, 0.045); // trigger
    b.addCylinder('metal', '#d4a64a', 0.010, 0.010, 0.042, 10, 0.368, 0.064, -0.10, 0.2, 0.45, Math.PI * 0.5); // swivel air plug
    // Beveled yellow magnesium pneumatic body + cylinder cap + top exhaust deflector
    b.addBevelBox('matte', '#eab308', 0.072, 0.095, 0.19, 0.012, 0.38, 0.215, 0.06);
    b.addCylinder('matte', '#eab308', 0.044, 0.046, 0.11, 16, 0.38, 0.24, 0.11); // vertical driver cylinder
    b.addCylinder('matte', '#1e242c', 0.048, 0.048, 0.028, 16, 0.38, 0.305, 0.11); // top cap + deflector
    // Steel striker nose channel + serrated toenail contact tip
    b.addBox('metal', '#94a0ac', 0.034, 0.15, 0.044, 0.38, 0.145, 0.165);
    b.addBox('metal', '#4e5864', 0.024, 0.052, 0.024, 0.38, 0.055, 0.175); // serrated nose safety tip
  }

  b.flush(body, mats, dGeo, 'air_compressor');
  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'compressor_handle_grip',
      role: 'hand_grip_r',
      label: 'Compressor Carry Handle / Nailer Grip',
      position: [kind === 2 ? 0 : -0.16, kind === 2 ? 0.14 : 0.48, 0],
      rotationEuler: [0, 0, 0],
      kinematicConstraint: getDefaultKinematicConstraint('hand_grip_r'),
    },
  ];
  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    [
      makeSocket('comp_bench_plug', 'workbench_clamp_rail', 'plug', 'Jobsite Compressor Footprint', 'Heavy Jobsite Bench Surface', [0, 0, 0], [0, -1, 0], 'const_workbench_sawhorse_v1'),
      makeSocket('comp_framing_plug', 'wall_framing_plate', 'plug', 'Framing Nailer Fastening Bay', 'IRC 2x4 @ 16" OC Stud Plate', [0.34, 0.17, 0.14], [0, 0, 1], 'const_house_kit_v1'),
    ],
    vrmAnchors,
  );
}

/**
 * 25. 50-Gallon Gas Water Heater, Hybrid Heat-Pump & Tankless Wall Boiler
 */
export function buildWaterHeaterAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=50-Gal Gas, 1=Hybrid Heat Pump, 2=Wall-Mount Tankless
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_water_heater_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('roundover');

  if (kind === 2) {
    // Wall-Mount Condensing Tankless Gas Water Heater on Plywood Backer
    b.addBox('wood', '#cfa672', 0.72, 1.38, 0.026, 0, 0.69, -0.16);
    b.addBox('wood', '#a07a4e', 0.72, 0.036, 0.34, 0, 0.018, 0); // stable stand base
    b.addBevelBox('matte', '#f4f6f8', 0.44, 0.68, 0.24, 0.018, 0, 0.86, -0.02);
    // Recessed dark status display & emissive temp readout
    b.addBox('matte', '#1a2028', 0.14, 0.09, 0.016, 0, 0.94, 0.105);
    b.addBox('emissive', '#7dd3fc', 0.08, 0.035, 0.018, 0, 0.945, 0.108);
    // Concentric 3" PVC intake & exhaust top flue pipes
    b.addCylinder('matte', '#e8edf2', 0.042, 0.042, 0.24, 14, -0.10, 1.30, -0.04);
    b.addCylinder('matte', '#e8edf2', 0.042, 0.042, 0.24, 14, 0.10, 1.30, -0.04);
    // Bottom copper isolation valve kit (Hot red, Cold blue, Gas yellow)
    b.addCylinder('metal', '#b87342', 0.014, 0.014, 0.36, 10, -0.13, 0.34, -0.02);
    b.addBox('matte', '#dc2626', 0.055, 0.016, 0.014, -0.13, 0.42, 0.01);
    b.addCylinder('metal', '#b87342', 0.014, 0.014, 0.36, 10, 0.13, 0.34, -0.02);
    b.addBox('matte', '#2563eb', 0.055, 0.016, 0.014, 0.13, 0.42, 0.01);
    b.addCylinder('metal', '#d4a64a', 0.016, 0.016, 0.36, 10, 0, 0.34, -0.02);
    b.addBox('matte', '#eab308', 0.06, 0.018, 0.016, 0, 0.42, 0.01);
  } else {
    const tankCol = kind === 1 ? '#5b6774' : '#cbd4dd';
    // Aluminum drain pan at base
    b.addCylinder('metal', '#a8b2bc', 0.32, 0.30, 0.06, 28, 0, 0.03, 0);
    // Sculpted LatheGeometry 50-gallon steel jacket tank
    b.addLathe(
      'metal',
      tankCol,
      [
        [0.002, 0.045],
        [0.255, 0.045],
        [0.265, 0.08],
        [0.265, 1.38],
        [0.252, 1.44],
        [0.18, 1.48],
        [0.002, 1.49],
      ],
      28,
      0,
      0,
      0,
    );
    if (kind === 1) {
      // Hybrid Heat-Pump evaporator top drum + dark intake louvers + LCD panel
      b.addCylinder('matte', '#2a323c', 0.268, 0.268, 0.38, 28, 0, 1.66, 0);
      b.addTorus('metal', '#8e98a4', 0.27, 0.012, 8, 28, 0, 1.48, 0, Math.PI * 0.5, 0, 0);
      b.addBox('matte', '#161b22', 0.16, 0.10, 0.024, 0, 1.64, 0.268);
      b.addBox('emissive', '#86efac', 0.09, 0.04, 0.026, 0, 1.645, 0.272);
    } else {
      // Gas Draft Hood Cone + 4" Galvanized B-Vent Flue Pipe
      b.addCone('metal', '#94a0ac', 0.11, 0.13, 18, 0, 1.59, 0);
      b.addCylinder('metal', '#b8c2cc', 0.055, 0.055, 0.28, 16, 0, 1.76, 0);
      // Lower Honeywell gas thermostat valve + piezo igniter + sediment trap
      b.addBox('matte', '#2a3038', 0.14, 0.16, 0.08, 0, 0.36, 0.275);
      b.addCylinder('matte', '#dc2626', 0.024, 0.024, 0.032, 12, 0, 0.39, 0.32, Math.PI * 0.5, 0, 0);
      b.addBox('matte', '#161b22', 0.19, 0.22, 0.022, 0, 0.18, 0.265); // burner viewport door
    }
    // Hot (Red) & Cold (Blue) Dielectric Nipples + Curved Copper Flex Lines
    b.addCylinder('matte', '#dc2626', 0.022, 0.022, 0.04, 12, -0.11, 1.50, 0.04);
    b.addCylinder('matte', '#2563eb', 0.022, 0.022, 0.04, 12, 0.11, 1.50, 0.04);
    b.addTube(
      'metal',
      '#b87342',
      [
        [-0.11, 1.51, 0.04],
        [-0.11, 1.72, 0.04],
        [-0.13, 1.80, -0.06],
        [-0.13, 1.80, -0.24],
      ],
      0.013,
      18,
      8,
    );
    b.addTube(
      'metal',
      '#b87342',
      [
        [0.11, 1.51, 0.04],
        [0.11, 1.72, 0.04],
        [0.13, 1.80, -0.06],
        [0.13, 1.80, -0.24],
      ],
      0.013,
      18,
      8,
    );
    // Brass T&P safety relief valve + vertical copper discharge pipe into pan
    b.addCylinder('metal', '#d4a64a', 0.018, 0.018, 0.075, 10, 0.27, 1.24, 0.04, 0, 0, Math.PI * 0.5);
    b.addCylinder('metal', '#b87342', 0.012, 0.012, 1.12, 10, 0.305, 0.68, 0.04);
    // Lower brass drain bibb valve
    b.addCylinder('metal', '#d4a64a', 0.014, 0.014, 0.06, 10, -0.16, 0.16, 0.24, Math.PI * 0.5, 0, 0);
  }

  b.flush(body, mats, dGeo, 'water_heater');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('wh_plumb_plug', 'plumbing_wet_wall', 'plug', 'Hot/Cold Water Heater Lines', '3" PVC DWV + PEX-A Manifold Bay', [0, 1.1, -0.24], [0, 0, -1], 'const_house_kit_v1'),
    makeSocket('wh_elec_plug', 'electrical_service_wall', 'plug', '240V / Utility Mechanical Feed', 'NEC 200A Load Center & Romex Bay', [0, 0.6, -0.24], [0, 0, -1], 'const_house_kit_v1'),
  ]);
}

/**
 * 26. Wet Tile Saw (Live Spinning Diamond Blade), Drywall Mud/Taping Kit & 12-Gal Shop Vac
 */
export function buildDrywallTileStationAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=Wet Tile Saw, 1=Drywall Mud & Knives, 2=12-Gal Shop Vac
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_drywall_tile_station_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher('chamfer');
  let bladeGroup: THREE.Group | null = null;

  if (kind === 1) {
    // 5-Gal Joint Compound Bucket + Stainless Mud Pan + 6"/12" Taping Knives + Corner Bead
    b.addLathe(
      'matte',
      '#f8fafc',
      [
        [0.002, 0.0],
        [0.132, 0.0],
        [0.152, 0.35],
        [0.158, 0.36],
        [0.158, 0.375],
        [0.002, 0.375],
      ],
      22,
      -0.20,
      0,
      0,
    );
    b.addCylinder('matte', '#16a34a', 0.16, 0.16, 0.026, 22, -0.20, 0.382, 0); // iconic green all-purpose lid
    b.addCylinder('matte', '#15803d', 0.146, 0.142, 0.13, 22, -0.20, 0.19, 0); // bucket graphic band
    // Trapezoidal stainless drywall mud pan filled with joint compound
    b.addBox('metal', '#cfd7df', 0.34, 0.075, 0.11, 0.22, 0.038, 0.04);
    b.addBox('matte', '#f1f5f9', 0.31, 0.02, 0.088, 0.22, 0.068, 0.04);
    // 12" & 6" Blue-Steel Taping Knives leaning against bucket/pan
    b.addBox('metal', '#94a3b8', 0.28, 0.10, 0.004, 0.18, 0.09, -0.14, 0.18, 0.12, 0);
    b.addBox('matte', '#1e242c', 0.036, 0.11, 0.024, 0.18, 0.17, -0.155, 0.18, 0.12, 0);
    b.addBox('metal', '#94a3b8', 0.14, 0.09, 0.004, 0.36, 0.08, -0.10, 0.15, -0.2, 0);
    b.addBox('matte', '#dc2626', 0.03, 0.10, 0.022, 0.36, 0.155, -0.11, 0.15, -0.2, 0);
    // Paper drywall joint tape roll
    b.addTorus('matte', '#f4f1e8', 0.065, 0.026, 10, 20, 0.05, 0.026, 0.20, Math.PI * 0.5, 0, 0);
  } else if (kind === 2) {
    // 12-Gallon Pro Red Wet/Dry Shop Vac w/ Casters, Arching Ribbed Hose & Floor Nozzle
    // 4-caster caddy skirt
    b.addCylinder('matte', '#1e242c', 0.24, 0.25, 0.055, 22, 0, 0.075, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      b.addCylinder('matte', '#12161c', 0.036, 0.036, 0.026, 12, Math.cos(a) * 0.21, 0.036, Math.sin(a) * 0.21, 0, a, Math.PI * 0.5);
    }
    // Red molded 12-gal collection drum
    b.addCylinder('matte', '#c81e1e', 0.215, 0.195, 0.38, 26, 0, 0.285, 0);
    // Black latched motor head + carry handle + power switch
    b.addLathe(
      'matte',
      '#1e242c',
      [
        [0.228, 0.47],
        [0.222, 0.54],
        [0.17, 0.61],
        [0.14, 0.63],
        [0.002, 0.635],
      ],
      24,
      0,
      0,
      0,
    );
    b.addBox('matte', '#f97316', 0.04, 0.09, 0.03, -0.225, 0.47, 0); // left latch
    b.addBox('matte', '#f97316', 0.04, 0.09, 0.03, 0.225, 0.47, 0); // right latch
    b.addTube(
      'matte',
      '#1e242c',
      [
        [-0.09, 0.62, 0],
        [-0.09, 0.70, 0],
        [0.09, 0.70, 0],
        [0.09, 0.62, 0],
      ],
      0.016,
      14,
      8,
    );
    b.addBox('matte', '#dc2626', 0.035, 0.024, 0.024, 0, 0.58, 0.19); // rocker switch
    // Curved flexible vacuum hose + wand + floor nozzle
    b.addTube(
      'matte',
      '#2a3038',
      [
        [0, 0.34, 0.21],
        [0.14, 0.38, 0.34],
        [0.32, 0.54, 0.24],
        [0.36, 0.34, 0.02],
        [0.34, 0.14, -0.14],
      ],
      0.025,
      28,
      10,
    );
    b.addBox('matte', '#161b22', 0.24, 0.045, 0.08, 0.34, 0.0225, -0.16); // floor nozzle
  } else {
    // 7" Tabletop Wet Tile Saw with Water Reservoir Tray, Sliding Table & Live Diamond Blade
    b.addBevelBox('matte', '#1e242c', 0.56, 0.075, 0.46, 0.01, 0, 0.038, 0); // water reservoir tray
    b.addBox('glass', '#60a5fa', 0.48, 0.018, 0.38, 0, 0.068, 0); // cooling water surface
    b.addBox('metal', '#c8d0d8', 0.46, 0.024, 0.42, 0, 0.098, 0); // ribbed sliding worktable
    b.addBox('matte', '#f97316', 0.045, 0.045, 0.42, -0.14, 0.128, 0); // orange rip fence
    // Ceramic marble tile queued on table
    b.addBox('masonry', '#eef2f5', 0.18, 0.012, 0.18, 0.06, 0.116, 0.04);
    // Over-arm cast support post, motor housing & curved orange blade guard
    b.addBox('metal', '#4e5864', 0.055, 0.22, 0.065, 0, 0.19, -0.21);
    b.addBox('metal', '#4e5864', 0.055, 0.055, 0.26, 0, 0.28, -0.09);
    b.addCylinder('matte', '#f97316', 0.052, 0.052, 0.13, 16, -0.085, 0.24, 0.01, 0, 0, Math.PI * 0.5); // waterproof motor
    const guardArc = new THREE.Shape();
    guardArc.absarc(0, 0, 0.105, -0.1, Math.PI + 0.1, false);
    guardArc.absarc(0, 0, 0.088, Math.PI + 0.1, -0.1, true);
    guardArc.closePath();
    b.addExtrude('matte', '#f97316', guardArc, 0.032, 0, 0.195, 0.02, 0, -Math.PI * 0.5, 0, 0.003);
    // Live spinning 7" continuous-rim diamond tile blade (clears y=0 comfortably at y=0.195, r=0.086)
    const bg = new THREE.Group();
    bg.position.set(0, 0.195, 0.02);
    const bb = new ConstructionBatcher('chamfer');
    bb.addCylinder('metal', '#dce2e8', 0.086, 0.086, 0.004, 28, 0, 0, 0, 0, 0, Math.PI * 0.5);
    bb.addTorus('metal', '#facc15', 0.085, 0.0035, 6, 28, 0, 0, 0, 0, Math.PI * 0.5, 0); // diamond abrasive rim
    bb.flush(bg, mats, dGeo, 'tile_saw_blade');
    body.add(bg);
    bladeGroup = bg;
  }

  b.flush(body, mats, dGeo, 'drywall_tile_station');
  return finalizeConstructionAsset(
    root,
    body,
    mats,
    dGeo,
    [
      makeSocket('tile_bench_plug', 'workbench_clamp_rail', 'plug', 'Bench Finish Station Base', 'Heavy Jobsite Bench Surface', [0, 0, 0], [0, -1, 0], 'const_workbench_sawhorse_v1'),
      makeSocket('tile_floor_plug', 'subfloor_joist_bay', 'plug', 'Flooring Prep Work Area', '3/4" Tongue-and-Groove Deck', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
    ],
    [],
    bladeGroup ? (dt) => { bladeGroup!.rotation.x += dt * 15.0; } : undefined,
    Boolean(bladeGroup),
  );
}

/**
 * 27. Garden & Exterior Yard Kit: 6ft Cedar Privacy Fence, Retaining Wall & Solar + EV Charger
 */
export function buildFenceLandscapeAsset(recipe: ProceduralRecipe): GeneratedAssetHandle {
  const kind = Math.round(recipe.geometryParams.kind ?? 0); // 0=6ft Cedar Fence, 1=Retaining Wall & Pavers, 2=Solar Roof & EV Charger
  const mats = createConstructionMaterials(recipe.seed);
  const dGeo: THREE.BufferGeometry[] = [];
  const root = new THREE.Group();
  root.name = 'const_fence_landscape_root';
  const body = new THREE.Group();
  root.add(body);
  const b = new ConstructionBatcher();

  if (kind === 1) {
    // Split-Face Interlocking Retaining Wall + Patio Paver Display
    b.addBox('masonry', '#6e6a64', 2.16, 0.05, 1.05, 0, 0.025, 0); // compacted gravel base
    for (let row = 0; row < 4; row++) {
      const count = 6;
      const offset = row % 2 === 0 ? 0 : 0.14;
      for (let c = 0; c < count; c++) {
        const bx = -0.85 + c * 0.33 + offset * 0.35;
        if (Math.abs(bx) > 0.94) continue;
        const col = hash01(row * 17 + c, recipe.seed) > 0.5 ? '#96938c' : '#85827b';
        b.addBevelBox('masonry', col, 0.31, 0.145, 0.24, 0.012, bx, 0.125 + row * 0.15, -0.26);
      }
    }
    // Capstone coping slabs across top of retaining wall
    for (let c = 0; c < 6; c++) {
      b.addBevelBox('masonry', '#a8a49c', 0.32, 0.055, 0.28, 0.008, -0.82 + c * 0.33, 0.725, -0.26);
    }
    // Interlocking herringbone patio paver apron in front
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 6; c++) {
        const pCol = (r + c) % 2 === 0 ? '#a87d65' : '#8e7e72';
        b.addBevelBox('masonry', pCol, 0.30, 0.045, 0.24, 0.006, -0.82 + c * 0.33, 0.072, 0.06 + r * 0.26);
      }
    }
  } else if (kind === 2) {
    // 3-Panel Residential Monocrystalline Solar Roof Array + Level-2 EV Wall Charger
    // Anodized aluminum racking rails & triangular tilt legs
    for (const lx of [-1.05, 0, 1.05]) {
      b.addBox('metal', '#b0b8c0', 0.045, 0.045, 1.12, lx, 0.025, 0);
      b.addBox('metal', '#94a0ac', 0.04, 0.58, 0.04, lx, 0.30, -0.46);
      b.addBox('metal', '#94a0ac', 0.04, 0.16, 0.04, lx, 0.09, 0.46);
    }
    b.addBox('metal', '#cbd2d9', 2.52, 0.04, 0.04, 0, 0.48, -0.26);
    b.addBox('metal', '#cbd2d9', 2.52, 0.04, 0.04, 0, 0.24, 0.26);
    // 3 angled monocrystalline solar panels (silver aluminum frames + deep photovoltaic cells + silver grid)
    const tilt = 0.42;
    for (let p = -1; p <= 1; p++) {
      const px = p * 0.84;
      b.addBox('metal', '#cfd6de', 0.80, 0.036, 1.24, px, 0.39, 0, tilt, 0, 0);
      b.addBox('matte', '#152542', 0.74, 0.039, 1.18, px, 0.394, 0, tilt, 0, 0);
      for (const gx of [-0.18, 0.18]) {
        b.addBox('metal', '#94a3b8', 0.010, 0.041, 1.16, px + gx, 0.396, 0, tilt, 0, 0);
      }
    }
    // Level-2 48A EV Wallbox Charger pedestal & coiled J1772 cable
    b.addBox('metal', '#2a3038', 0.12, 1.05, 0.10, 1.54, 0.525, 0);
    b.addBevelBox('matte', '#f8fafc', 0.24, 0.36, 0.12, 0.016, 1.54, 0.92, 0.08);
    b.addBox('emissive', '#22c55e', 0.12, 0.022, 0.012, 1.54, 1.02, 0.145); // green charging LED strip
    b.addTube(
      'matte',
      '#1e242c',
      [
        [1.54, 0.74, 0.08],
        [1.54, 0.44, 0.14],
        [1.68, 0.42, 0.06],
        [1.66, 0.68, 0.04],
        [1.64, 0.88, 0.08],
      ],
      0.013,
      24,
      8,
    );
  } else {
    // 6ft Western Red Cedar Dog-Ear Privacy Fence Panel (2.44m × 1.84m)
    const fw = 2.44;
    const fh = 1.84;
    // Galvanized Simpson post anchor bases + 4×4 pressure-treated posts with pyramid post caps
    for (const px of [-fw * 0.5 + 0.05, fw * 0.5 - 0.05]) {
      b.addBox('metal', '#b0b8c0', 0.14, 0.016, 0.14, px, 0.008, -0.04);
      b.addBox('metal', '#b0b8c0', 0.105, 0.14, 0.105, px, 0.08, -0.04);
      b.addBox('wood', '#8f7e5b', 0.092, fh - 0.04, 0.092, px, fh * 0.5, -0.04);
      b.addCone('wood', '#7a6949', 0.08, 0.05, 4, px, fh + 0.01, -0.04, 0, Math.PI * 0.25, 0);
    }
    // 3 horizontal 2×4 stringer rails
    for (const ry of [0.24, 0.94, 1.58]) {
      b.addBox('wood', '#9c8660', fw - 0.08, 0.088, 0.038, 0, ry, -0.02);
    }
    // 16 dog-ear beveled Western Red Cedar vertical pickets!
    const pickets = 16;
    const pw = (fw - 0.08) / pickets;
    for (let i = 0; i < pickets; i++) {
      const x = -fw * 0.5 + 0.04 + (i + 0.5) * pw;
      const tint = hash01(i, recipe.seed + 7) > 0.5 ? '#b37544' : '#9f6438';
      const pShape = new THREE.Shape();
      const hw = pw * 0.46;
      const clip = 0.026;
      pShape.moveTo(-hw, 0);
      pShape.lineTo(hw, 0);
      pShape.lineTo(hw, fh - clip);
      pShape.lineTo(hw - clip, fh);
      pShape.lineTo(-hw + clip, fh);
      pShape.lineTo(-hw, fh - clip);
      pShape.closePath();
      b.addExtrude('wood', tint, pShape, 0.018, x, 0.02, 0.012);
    }
  }

  b.flush(body, mats, dGeo, 'fence_landscape');
  return finalizeConstructionAsset(root, body, mats, dGeo, [
    makeSocket('fence_found_plug', 'foundation_slab_anchor', 'plug', 'Perimeter Yard / Retaining Base', 'ASTM C33 Slab & J-Bolt Grid', [0, 0, 0], [0, -1, 0], 'const_house_kit_v1'),
    makeSocket('fence_solar_plug', 'roof_shingle_deck', 'flange', 'Solar Roof Rack Rail / Ledger', '6:12 Pitch Roofing Deck', [0, 0.02, 0], [0, -1, 0], 'const_house_kit_v1'),
  ]);
}
