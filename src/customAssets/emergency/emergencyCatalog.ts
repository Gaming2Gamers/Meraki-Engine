import { ProceduralRecipe } from '../../types/recipe';
import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import {
  buildFireExtinguisherPassAsset,
  buildTraumaAutoInjectorKitAsset,
  buildVehicleEscapeToolAsset,
  buildWallAedStationAsset,
} from './emergencyBuilders';

export const EMERGENCY_KIT_CATEGORY = 'Life-Saving & Emergency';

export const EMERGENCY_ASSET_IDS = [
  'emg_wall_aed_station',
  'emg_fire_extinguisher_pass',
  'emg_trauma_autoinjector_kit',
  'emg_vehicle_escape_tool',
] as const;

function buildEmergencyCodegenSnippet(assetId: string, _recipe: ProceduralRecipe): string {
  if (assetId === 'emg_wall_aed_station') {
    return `  // Flagship Life-Saving Kit: Wall-Mounted AED Station (true CW shape.holes cabinet + kinematic door & lid pivots)
  const mountH = params.mountHeightM ?? 1.18;
  const cabOpen = params.cabinetOpen01 ?? 0.65;
  const lidOpen = params.lidOpen01 ?? 0.85;

  const colGeo = new THREE.BoxGeometry(0.56, Math.max(1.62, mountH + 0.44), 0.14);
  disposables.push(colGeo);
  const colMesh = new THREE.Mesh(colGeo, secondaryMat);
  colMesh.position.set(0, Math.max(1.62, mountH + 0.44) * 0.5, -0.08);
  root.add(colMesh);

  const cabShape = new THREE.Shape();
  cabShape.moveTo(-0.22, -0.22); cabShape.lineTo(0.22, -0.22); cabShape.lineTo(0.22, 0.22); cabShape.lineTo(-0.22, 0.22); cabShape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-0.18, 0.18); hole.lineTo(0.18, 0.18); hole.lineTo(0.18, -0.18); hole.lineTo(-0.18, -0.18); hole.closePath();
  cabShape.holes.push(hole);
  const cabGeo = new THREE.ExtrudeGeometry(cabShape, { depth: 0.17, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 });
  cabGeo.translate(0, 0, -0.085);
  cabGeo.computeVertexNormals();
  disposables.push(cabGeo);
  const cabMesh = new THREE.Mesh(cabGeo, primaryMat);
  cabMesh.position.set(0, mountH, 0.075);
  root.add(cabMesh);

  const doorPivot = new THREE.Group();
  doorPivot.name = 'CabinetDoorPivot';
  doorPivot.position.set(-0.204, mountH, 0.17);
  doorPivot.rotation.y = -cabOpen * 1.88;
  doorPivot.userData.kinematicJoint = { jointId: 'aed_cabinet_door_hinge', kind: 'hinge', axis: [0, 1, 0], minLimit: 0, maxLimit: 1.88 };
  const doorGeo = new THREE.BoxGeometry(0.42, 0.42, 0.016);
  disposables.push(doorGeo);
  const doorMesh = new THREE.Mesh(doorGeo, primaryMat);
  doorMesh.position.set(0.204, 0, 0);
  doorPivot.add(doorMesh);
  root.add(doorPivot);

  const aedGeo = new THREE.BoxGeometry(0.24, 0.085, 0.21);
  const lidGeo = new THREE.BoxGeometry(0.236, 0.018, 0.195);
  disposables.push(aedGeo, lidGeo);
  const shelfY = mountH - 0.16;
  const aedBody = new THREE.Mesh(aedGeo, accentMat);
  aedBody.position.set(0, shelfY + 0.045, 0.078);
  root.add(aedBody);

  const lidPivot = new THREE.Group();
  lidPivot.name = 'AedLidPivot';
  lidPivot.position.set(0, shelfY + 0.09, -0.018);
  lidPivot.rotation.x = -lidOpen * 2.0;
  lidPivot.userData.kinematicJoint = { jointId: 'aed_clamshell_lid_hinge', kind: 'hinge', axis: [-1, 0, 0], minLimit: 0, maxLimit: 2.0 };
  const lidMesh = new THREE.Mesh(lidGeo, accentMat);
  lidMesh.position.set(0, 0.009, 0.097);
  lidPivot.add(lidMesh);
  root.add(lidPivot);

  const update = (_dt: number, _elapsed: number) => {};`;
  }

  if (assetId === 'emg_fire_extinguisher_pass') {
    return `  // Flagship Life-Saving Kit: Cutaway Fire Extinguisher (PASS Trainer — LatheGeometry vessel + kinematic P-A-S-S pivots)
  const cutArc = (params.cutawayWindow01 ?? 0.85) * Math.PI * 0.62;
  const lathePts = [
    new THREE.Vector2(0.001, 0.032),
    new THREE.Vector2(0.098, 0.062),
    new THREE.Vector2(0.098, 0.44),
    new THREE.Vector2(0.036, 0.548),
    new THREE.Vector2(0.030, 0.578),
  ];
  const tankGeo = new THREE.LatheGeometry(lathePts, 36, cutArc * 0.5 + 0.15, Math.PI * 2 - cutArc);
  tankGeo.computeVertexNormals();
  const baseGeo = new THREE.CylinderGeometry(0.104, 0.112, 0.036, 28);
  const siphonGeo = new THREE.CylinderGeometry(0.0095, 0.0095, 0.495, 16);
  disposables.push(tankGeo, baseGeo, siphonGeo);

  const baseMesh = new THREE.Mesh(baseGeo, secondaryMat);
  baseMesh.position.y = 0.018;
  const tankMesh = new THREE.Mesh(tankGeo, primaryMat);
  const siphonMesh = new THREE.Mesh(siphonGeo, accentMat);
  siphonMesh.position.y = 0.31;
  root.add(baseMesh, tankMesh, siphonMesh);

  const safetyPinPivot = new THREE.Group();
  safetyPinPivot.name = 'SafetyPinPivot';
  safetyPinPivot.position.set(0.015 + (params.pinPulled01 ?? 0) * 0.075, 0.628, -0.012);
  safetyPinPivot.userData.kinematicJoint = { jointId: 'extinguisher_safety_pin_slide', kind: 'slide', axis: [1, 0, 0], minLimit: 0, maxLimit: 0.075 };
  const ringGeo = new THREE.TorusGeometry(0.018, 0.0028, 10, 22);
  disposables.push(ringGeo);
  safetyPinPivot.add(new THREE.Mesh(ringGeo, accentMat));
  root.add(safetyPinPivot);

  const squeezePivot = new THREE.Group();
  squeezePivot.name = 'SqueezeLeverPivot';
  squeezePivot.position.set(0, 0.638, 0.006);
  squeezePivot.rotation.x = -(params.leverSqueeze01 ?? 0) * 0.31;
  squeezePivot.userData.kinematicJoint = { jointId: 'extinguisher_squeeze_lever_hinge', kind: 'hinge', axis: [-1, 0, 0], minLimit: 0, maxLimit: 0.31 };
  const leverGeo = new THREE.BoxGeometry(0.028, 0.014, 0.165);
  disposables.push(leverGeo);
  const leverMesh = new THREE.Mesh(leverGeo, accentMat);
  leverMesh.position.set(0, 0.006, -0.078);
  squeezePivot.add(leverMesh);
  root.add(squeezePivot);

  const update = (_dt: number, _elapsed: number) => {};`;
  }

  if (assetId === 'emg_trauma_autoinjector_kit') {
    return `  // Flagship Life-Saving Kit: Trauma & Auto-Injector Trainer Kit (Windlass rod twist + cutaway spring auto-injector)
  const baseGeo = new THREE.BoxGeometry(0.54, 0.026, 0.34);
  const limbGeo = new THREE.CylinderGeometry(0.056, 0.062, 0.24, 24);
  limbGeo.rotateZ(Math.PI / 2);
  const bandGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.038, 28, 1, true);
  bandGeo.rotateZ(Math.PI / 2);
  const rodGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.145, 16);
  rodGeo.rotateX(Math.PI / 2);
  const barrelGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.145, 22);
  disposables.push(baseGeo, limbGeo, bandGeo, rodGeo, barrelGeo);

  const base = new THREE.Mesh(baseGeo, secondaryMat);
  base.position.y = 0.013;
  const limb = new THREE.Mesh(limbGeo, secondaryMat);
  limb.position.set(-0.13, 0.115, 0);
  const band = new THREE.Mesh(bandGeo, primaryMat);
  band.position.copy(limb.position);
  root.add(base, limb, band);

  const windlassPivot = new THREE.Group();
  windlassPivot.name = 'WindlassRodPivot';
  windlassPivot.position.set(-0.13, 0.187, 0);
  windlassPivot.rotation.y = (params.windlassTurns01 ?? 0.35) * Math.PI * 3;
  windlassPivot.userData.kinematicJoint = { jointId: 'tourniquet_windlass_twist', kind: 'twist', axis: [0, 1, 0], minLimit: 0, maxLimit: Math.PI * 3 };
  windlassPivot.add(new THREE.Mesh(rodGeo, accentMat));
  root.add(windlassPivot);

  const injector = new THREE.Mesh(barrelGeo, primaryMat);
  injector.position.set(0.145, 0.16, 0);
  root.add(injector);

  const update = (_dt: number, _elapsed: number) => {};`;
  }

  return `  // Flagship Life-Saving Kit: Vehicle Escape Multi-Tool (true CW shape.holes seatbelt hook + tungsten center-punch)
  const benchGeo = new THREE.BoxGeometry(0.46, 0.026, 0.28);
  const paneGeo = new THREE.BoxGeometry(0.135, 0.135, 0.008);
  disposables.push(benchGeo, paneGeo);
  const bench = new THREE.Mesh(benchGeo, secondaryMat);
  bench.position.y = 0.013;
  const tempPane = new THREE.Mesh(paneGeo, accentMat);
  tempPane.position.set(-0.125, 0.095, -0.088);
  const lamPane = new THREE.Mesh(paneGeo, secondaryMat);
  lamPane.position.set(0.125, 0.095, -0.088);
  root.add(bench, tempPane, lamPane);

  const hShape = new THREE.Shape();
  hShape.moveTo(-0.11, 0.045); hShape.lineTo(0.105, 0.045); hShape.lineTo(0.105, 0.132); hShape.lineTo(-0.11, 0.132); hShape.closePath();
  const slot = new THREE.Path();
  slot.moveTo(-0.07, 0.072); slot.lineTo(-0.014, 0.072); slot.lineTo(-0.014, 0.056); slot.lineTo(-0.07, 0.056); slot.closePath();
  hShape.holes.push(slot);
  const hGeo = new THREE.ExtrudeGeometry(hShape, { depth: 0.028, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 });
  hGeo.translate(0, 0, -0.014);
  hGeo.computeVertexNormals();
  disposables.push(hGeo);
  const handle = new THREE.Mesh(hGeo, primaryMat);
  handle.position.set(0, 0.035, 0.058);
  root.add(handle);

  const update = (_dt: number, _elapsed: number) => {};`;
}

export const WALL_AED_STATION_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'emg_wall_aed_station',
  shortLabel: 'Wall AED Station',
  name: 'Wall-Mounted AED Station & ECG Rhythm Trainer',
  category: EMERGENCY_KIT_CATEGORY,
  description:
    'Public-access recessed steel Automated External Defibrillator (AED) cabinet (true CW shape.holes aperture) with hinged polycarbonate door, flip-open AED clamshell, live biphasic ECG rhythm CanvasTexture, Bishop-coiled electrode pads, and 1.70m VRM pad-placement callouts.',
  sliders: [
    { key: 'cabinetOpen01', label: 'Cabinet Door Swing', min: 0, max: 1, step: 0.02 },
    { key: 'lidOpen01', label: 'AED Clamshell Lid', min: 0, max: 1, step: 0.02 },
    { key: 'padsDeployed01', label: 'Electrode Pads Tray', min: 0, max: 1, step: 0.05 },
    {
      key: 'rhythmStage',
      label: 'AED Sequence Stage',
      min: 0,
      max: 3,
      step: 1,
      options: [
        { value: 0, label: '0 · Apply Pads' },
        { value: 1, label: '1 · Analyzing V-Fib' },
        { value: 2, label: '2 · Shock Advised (Clear!)' },
        { value: 3, label: '3 · Shocked · Resume CPR' },
      ],
    },
    { key: 'mountHeightM', label: 'ADA Cabinet Height', min: 0.95, max: 1.38, step: 0.02, unit: 'm' },
  ],
  presets: [
    {
      id: 'aed_public_corridor_ready',
      label: 'Open & Analyzing ECG',
      recipe: makeCustomRecipe({
        customAssetId: 'emg_wall_aed_station',
        presetId: 'aed_public_corridor_ready',
        name: 'Wall-Mounted AED Station',
        seed: 91101,
        geometryParams: {
          cabinetOpen01: 0.72,
          lidOpen01: 0.92,
          padsDeployed01: 0.0,
          rhythmStage: 1,
          mountHeightM: 1.18,
        },
        materialPreset: 'brushed_metal',
        baseColor: '#f4f6f9',
        accentColor: '#eab308',
        roughness: 0.26,
        metalness: 0.35,
        clearcoat: 0.55,
        colliderStrategy: 'obb',
        massKg: 16.4,
        foleyProfile: 'metal_clang',
        vrmAnchors: [
          { id: 'aed_cabinet_pull_handle', role: 'hand_grip_l', occupant: 'rider', position: [0.18, 1.18, 0.208], rotationEuler: [0, 0, 0] },
          { id: 'aed_unit_carry_handle', role: 'hand_grip_r', occupant: 'rider', position: [0, 1.095, 0.138], rotationEuler: [0, 0, 0] },
          { id: 'aed_monitor_sightline', role: 'look_target', position: [0, 1.18, 0.078], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
    {
      id: 'aed_sealed_standby',
      label: 'Sealed Corridor Standby',
      recipe: makeCustomRecipe({
        customAssetId: 'emg_wall_aed_station',
        presetId: 'aed_sealed_standby',
        name: 'Sealed Corridor AED Cabinet',
        seed: 91102,
        geometryParams: {
          cabinetOpen01: 0.0,
          lidOpen01: 0.0,
          padsDeployed01: 0.0,
          rhythmStage: 0,
          mountHeightM: 1.18,
        },
        materialPreset: 'brushed_metal',
        baseColor: '#f8fafc',
        accentColor: '#22c55e',
        roughness: 0.24,
        metalness: 0.32,
        clearcoat: 0.6,
        colliderStrategy: 'obb',
        massKg: 16.4,
      }),
    },
  ],
  generate: buildWallAedStationAsset,
  generateThreeModuleBody: (r) => buildEmergencyCodegenSnippet('emg_wall_aed_station', r),
};

export const FIRE_EXTINGUISHER_PASS_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'emg_fire_extinguisher_pass',
  shortLabel: 'Fire Extinguisher (PASS)',
  name: 'Cutaway Fire Extinguisher (P.A.S.S. Trainer)',
  category: EMERGENCY_KIT_CATEGORY,
  description:
    'Seamless LatheGeometry 10-lb Class A:B:C dry-chemical cylinder with adjustable internal siphon/powder cutaway, pullable safety pin, aimable Bishop-frame EPDM hose with VRM grip anchors, squeezable valve lever, and 195 PSI Bourdon gauge.',
  sliders: [
    { key: 'pinPulled01', label: 'P · Safety Pin Pull', min: 0, max: 1, step: 0.05 },
    { key: 'hoseAim01', label: 'A · Hose Aim Pitch', min: 0, max: 1, step: 0.05 },
    { key: 'leverSqueeze01', label: 'S · Squeeze Lever', min: 0, max: 1, step: 0.05 },
    { key: 'sweepAngleDeg', label: 'S · Sweep Yaw', min: -28, max: 28, step: 1, unit: '°' },
    { key: 'cutawayWindow01', label: 'Internal Siphon Cutaway', min: 0, max: 1, step: 0.05 },
    { key: 'pressurePsi', label: 'Bourdon Gauge Pressure', min: 90, max: 260, step: 5, unit: 'PSI' },
  ],
  presets: [
    {
      id: 'extinguisher_cutaway_trainer',
      label: '195 PSI Siphon Cutaway',
      recipe: makeCustomRecipe({
        customAssetId: 'emg_fire_extinguisher_pass',
        presetId: 'extinguisher_cutaway_trainer',
        name: 'Cutaway Fire Extinguisher (PASS Trainer)',
        seed: 91111,
        geometryParams: {
          pinPulled01: 0,
          hoseAim01: 0.35,
          leverSqueeze01: 0,
          sweepAngleDeg: 0,
          cutawayWindow01: 0.85,
          pressurePsi: 195,
        },
        materialPreset: 'brushed_metal',
        baseColor: '#dc2626',
        accentColor: '#d4a348',
        roughness: 0.22,
        metalness: 0.24,
        clearcoat: 0.82,
        colliderStrategy: 'convex_hull',
        massKg: 7.8,
        foleyProfile: 'metal_clang',
        vrmAnchors: [
          { id: 'extinguisher_carry_lever_grip_r', role: 'hand_grip_r', occupant: 'rider', position: [0, 0.61, -0.07], rotationEuler: [0, 0, 0] },
          { id: 'extinguisher_nozzle_aim_grip_l', role: 'hand_grip_l', occupant: 'rider', position: [-0.035, 0.38, 0.22], rotationEuler: [0, 0, 0] },
          { id: 'extinguisher_gauge_sightline', role: 'look_target', position: [0.028, 0.608, 0.025], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
    {
      id: 'extinguisher_sealed_game_prop',
      label: 'Sealed ELYSIUM World Prop',
      recipe: makeCustomRecipe({
        customAssetId: 'emg_fire_extinguisher_pass',
        presetId: 'extinguisher_sealed_game_prop',
        name: '10-lb ABC Fire Extinguisher Prop',
        seed: 91112,
        geometryParams: {
          pinPulled01: 0,
          hoseAim01: 0.1,
          leverSqueeze01: 0,
          sweepAngleDeg: 0,
          cutawayWindow01: 0,
          pressurePsi: 195,
        },
        materialPreset: 'brushed_metal',
        baseColor: '#b91c1c',
        accentColor: '#eab308',
        roughness: 0.22,
        metalness: 0.28,
        clearcoat: 0.85,
        colliderStrategy: 'convex_hull',
        massKg: 7.8,
      }),
    },
  ],
  generate: buildFireExtinguisherPassAsset,
  generateThreeModuleBody: (r) => buildEmergencyCodegenSnippet('emg_fire_extinguisher_pass', r),
};

export const TRAUMA_AUTOINJECTOR_KIT_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'emg_trauma_autoinjector_kit',
  shortLabel: 'Trauma & Auto-Injector',
  name: 'Trauma Tourniquet & Auto-Injector Trainer Kit',
  category: EMERGENCY_KIT_CATEGORY,
  description:
    'Dual first-aid trainer station pairing an articulated windlass limb tourniquet (strap cinch, 540° CNC aluminum rod twist, C-clip lock & TIME tab) with a cutaway NO-NEEDLE spring auto-injector trainer.',
  sliders: [
    { key: 'strapCinch01', label: 'TQ · Strap Cinch', min: 0, max: 1, step: 0.05 },
    { key: 'windlassTurns01', label: 'TQ · Windlass Twist (540°)', min: 0, max: 1, step: 0.05 },
    { key: 'clipLocked01', label: 'TQ · C-Clip & TIME Lock', min: 0, max: 1, step: 0.05 },
    { key: 'safetyCapOff01', label: 'Injector · Blue Safety Cap', min: 0, max: 1, step: 0.05 },
    { key: 'tipPressed01', label: 'Injector · 90° Orange Tip', min: 0, max: 1, step: 0.05 },
  ],
  presets: [
    {
      id: 'trauma_dual_trainer_default',
      label: 'Dual Cutaway Trainer Bench',
      recipe: makeCustomRecipe({
        customAssetId: 'emg_trauma_autoinjector_kit',
        presetId: 'trauma_dual_trainer_default',
        name: 'Trauma & Auto-Injector Trainer Kit',
        seed: 91121,
        geometryParams: {
          strapCinch01: 0.5,
          windlassTurns01: 0.35,
          clipLocked01: 0,
          safetyCapOff01: 0,
          tipPressed01: 0,
        },
        materialPreset: 'brushed_metal',
        baseColor: '#1e2530',
        accentColor: '#cbd5e1',
        roughness: 0.35,
        metalness: 0.55,
        clearcoat: 0.35,
        colliderStrategy: 'convex_hull',
        massKg: 2.4,
        foleyProfile: 'soft_cloth',
        vrmAnchors: [
          { id: 'tourniquet_windlass_grip_l', role: 'hand_grip_l', occupant: 'rider', position: [-0.13, 0.195, 0.04], rotationEuler: [0, 0, 0] },
          { id: 'autoinjector_fist_grip_r', role: 'hand_grip_r', occupant: 'rider', position: [0.145, 0.16, 0.02], rotationEuler: [0, 0, 0] },
          { id: 'trauma_kit_sightline', role: 'look_target', position: [0, 0.14, 0], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
    {
      id: 'trauma_locked_and_actuated',
      label: 'Locked TQ + Fired Trainer',
      recipe: makeCustomRecipe({
        customAssetId: 'emg_trauma_autoinjector_kit',
        presetId: 'trauma_locked_and_actuated',
        name: 'Locked Windlass & Actuated Trainer',
        seed: 91122,
        geometryParams: {
          strapCinch01: 1,
          windlassTurns01: 1,
          clipLocked01: 1,
          safetyCapOff01: 1,
          tipPressed01: 1,
        },
        materialPreset: 'brushed_metal',
        baseColor: '#1e2530',
        accentColor: '#f97316',
        roughness: 0.34,
        metalness: 0.55,
        clearcoat: 0.35,
        colliderStrategy: 'convex_hull',
        massKg: 2.4,
        foleyProfile: 'soft_cloth',
      }),
    },
  ],
  generate: buildTraumaAutoInjectorKitAsset,
  generateThreeModuleBody: (r) => buildEmergencyCodegenSnippet('emg_trauma_autoinjector_kit', r),
};

export const VEHICLE_ESCAPE_TOOL_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'emg_vehicle_escape_tool',
  shortLabel: 'Vehicle Escape Tool',
  name: 'Vehicle Escape Multi-Tool & Glazing Lab',
  category: EMERGENCY_KIT_CATEGORY,
  description:
    'Finger-safe recessed 45° 440C stainless seatbelt cutter (true CW shape.holes throat) and cutaway spring-loaded 92 HRA tungsten-carbide center punch paired with Tempered Side-Window vs. Laminated Windshield glazing coupons.',
  sliders: [
    { key: 'beltCut01', label: '45° Seatbelt Webbing Slice', min: 0, max: 1, step: 0.05 },
    { key: 'punchCycle01', label: 'Tungsten Center-Punch Snap', min: 0, max: 1, step: 0.05 },
    { key: 'cutawayHousing01', label: 'Spring Mechanism Cutaway', min: 0, max: 1, step: 0.05 },
  ],
  presets: [
    {
      id: 'escape_tool_glazing_lab',
      label: 'Cutaway Punch + Glass Lab',
      recipe: makeCustomRecipe({
        customAssetId: 'emg_vehicle_escape_tool',
        presetId: 'escape_tool_glazing_lab',
        name: 'Vehicle Escape Multi-Tool',
        seed: 91131,
        geometryParams: {
          beltCut01: 0,
          punchCycle01: 0,
          cutawayHousing01: 0.85,
        },
        materialPreset: 'brushed_metal',
        baseColor: '#f97316',
        accentColor: '#e2e8f0',
        roughness: 0.30,
        metalness: 0.25,
        clearcoat: 0.55,
        colliderStrategy: 'convex_hull',
        massKg: 1.3,
        foleyProfile: 'glass_clink',
        vrmAnchors: [
          { id: 'escape_tool_palm_grip_r', role: 'hand_grip_r', occupant: 'rider', position: [0.0, 0.125, 0.058], rotationEuler: [0, 0, 0] },
          { id: 'escape_webbing_hold_grip_l', role: 'hand_grip_l', occupant: 'rider', position: [-0.06, 0.10, 0.138], rotationEuler: [0, 0, 0] },
          { id: 'escape_glazing_sightline', role: 'look_target', position: [0, 0.10, 0], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
    {
      id: 'escape_tool_sliced_diced',
      label: 'Belt Sliced + Tempered Diced',
      recipe: makeCustomRecipe({
        customAssetId: 'emg_vehicle_escape_tool',
        presetId: 'escape_tool_sliced_diced',
        name: 'Actuated Escape Tool & Diced Glass',
        seed: 91132,
        geometryParams: {
          beltCut01: 1,
          punchCycle01: 1,
          cutawayHousing01: 0.85,
        },
        materialPreset: 'brushed_metal',
        baseColor: '#ea580c',
        accentColor: '#e2e8f0',
        roughness: 0.30,
        metalness: 0.25,
        clearcoat: 0.55,
        colliderStrategy: 'convex_hull',
        massKg: 1.3,
        foleyProfile: 'glass_clink',
      }),
    },
  ],
  generate: buildVehicleEscapeToolAsset,
  generateThreeModuleBody: (r) => buildEmergencyCodegenSnippet('emg_vehicle_escape_tool', r),
};

export const EMERGENCY_CUSTOM_ASSETS: CustomParametricAssetDefinition[] = [
  WALL_AED_STATION_CUSTOM_ASSET,
  FIRE_EXTINGUISHER_PASS_CUSTOM_ASSET,
  TRAUMA_AUTOINJECTOR_KIT_CUSTOM_ASSET,
  VEHICLE_ESCAPE_TOOL_CUSTOM_ASSET,
];
