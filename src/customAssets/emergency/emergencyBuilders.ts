import * as THREE from 'three';
import { tagInteractivePart } from '../../export/elysiumSchema';
import {
  AssetInteractiveBridge,
  EmergencyKitOverlaySnapshot,
  GeneratedAssetHandle,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { buildBishopTubeGeometry } from '../../utils/geometryMath';
import {
  AedRhythmStage,
  createAedEcgScreenTexture,
  createAedWallSignTexture,
  createAutoInjectorTrainerLabelTexture,
  createExtinguisherGaugeTexture,
  createExtinguisherPassLabelTexture,
  createSafetyGlassSampleTexture,
} from './emergencyTextures';

const TRAINING_DISCLAIMER =
  'Educational mechanical & familiarity trainer — real emergencies require certified CPR, AED, and First-Aid training.';

function createRoundedRectShapeCCW(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw * 0.45, hh * 0.45);
  shape.moveTo(-hw + cr, -hh);
  shape.lineTo(hw - cr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  shape.lineTo(hw, hh - cr);
  shape.quadraticCurveTo(hw, hh, hw - cr, hh);
  shape.lineTo(-hw + cr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  shape.lineTo(-hw, -hh + cr);
  shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return shape;
}

function createRectHolePathCW(cx: number, cy: number, w: number, h: number): THREE.Path {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const path = new THREE.Path();
  // Clockwise winding inside CCW outer contour
  path.moveTo(cx - hw, cy + hh);
  path.lineTo(cx + hw, cy + hh);
  path.lineTo(cx + hw, cy - hh);
  path.lineTo(cx - hw, cy - hh);
  path.closePath();
  return path;
}

// ============================================================================
// 1. WALL-MOUNTED AED STATION (`emg_wall_aed_station`)
// ============================================================================
export function buildWallAedStationAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'WallMountedAedStation_AssetRoot';
  const disposables: Array<{ dispose: () => void }> = [];

  const gp = recipe.geometryParams;
  let cabinetOpen01 = THREE.MathUtils.clamp(gp.cabinetOpen01 ?? 0.65, 0, 1);
  let lidOpen01 = THREE.MathUtils.clamp(gp.lidOpen01 ?? 0.85, 0, 1);
  let padsDeployed01 = THREE.MathUtils.clamp(gp.padsDeployed01 ?? 0, 0, 1);
  let rhythmStage = THREE.MathUtils.clamp(Math.round(gp.rhythmStage ?? 1), 0, 3) as AedRhythmStage;
  const mountHeightM = THREE.MathUtils.clamp(gp.mountHeightM ?? 1.18, 0.95, 1.38);

  let animCab = cabinetOpen01;
  let animLid = lidOpen01;
  let animPads = padsDeployed01;
  let lastEvent = 'AED station ready — click cabinet door, AED lid, pads, or Shock button in 3D.';

  // Calibrated PBR materials with >= 0.25 roughness contrast across adjacent parts
  const wallColumnMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cfd6df'),
    roughness: 0.78,
    metalness: 0.06,
  });
  const steelCabinetMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(recipe.materialParams.baseColor || '#f4f6f9'),
    roughness: 0.26,
    metalness: 0.35,
    clearcoat: 0.55,
  });
  const chromeHardwareMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#dce3ec'),
    roughness: 0.14,
    metalness: 0.94,
  });
  const polyGlassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dff4ff'),
    roughness: 0.08,
    metalness: 0.02,
    transmission: isSoftwareGl ? 0 : 0.78,
    transparent: true,
    opacity: isSoftwareGl ? 0.28 : 0.92,
    depthWrite: false,
    clearcoat: 1.0,
  });
  const aedYellowMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(recipe.materialParams.accentColor || '#eab308'),
    roughness: 0.28,
    metalness: 0.08,
    clearcoat: 0.65,
  });
  const graphiteRubberMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1f2937'),
    roughness: 0.84,
    metalness: 0.05,
  });
  const shockOrangeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f97316'),
    roughness: 0.25,
    metalness: 0.12,
    emissive: new THREE.Color('#ea580c'),
    emissiveIntensity: rhythmStage === 2 ? 1.15 : 0.25,
  });
  const strobeRedMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ef4444'),
    roughness: 0.18,
    metalness: 0.1,
    emissive: new THREE.Color('#dc2626'),
    emissiveIntensity: cabinetOpen01 > 0.15 ? 0.85 : 0.15,
  });

  const ecgHandle = createAedEcgScreenTexture(rhythmStage);
  const signTex = createAedWallSignTexture();
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: ecgHandle.texture,
    roughness: 0.22,
    metalness: 0.05,
    emissive: new THREE.Color('#0ea5e9'),
    emissiveMap: ecgHandle.texture,
    emissiveIntensity: 0.55,
  });
  const signMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: signTex,
    roughness: 0.32,
    metalness: 0.08,
  });
  const padFoamMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f8fafc'),
    roughness: 0.64,
    metalness: 0.04,
  });
  const leadWireMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#0284c7'),
    roughness: 0.46,
    metalness: 0.1,
  });

  disposables.push(
    wallColumnMat,
    steelCabinetMat,
    chromeHardwareMat,
    polyGlassMat,
    aedYellowMat,
    graphiteRubberMat,
    shockOrangeMat,
    strobeRedMat,
    ecgHandle.texture,
    signTex,
    screenMat,
    signMat,
    padFoamMat,
    leadWireMat,
  );

  // Tier 0: Grounded Architectural Wall Column + Recessed Steel Cabinet (true CW shape.holes)
  const tier0 = new THREE.Group();
  tier0.name = 'Tier0_WallCabinetStructure';

  const colH = Math.max(1.62, mountHeightM + 0.44);
  const plinthGeo = new THREE.BoxGeometry(0.62, 0.06, 0.30);
  const columnGeo = new THREE.BoxGeometry(0.56, colH - 0.06, 0.14);
  disposables.push(plinthGeo, columnGeo);

  const plinthMesh = new THREE.Mesh(plinthGeo, graphiteRubberMat);
  plinthMesh.position.set(0, 0.03, -0.04);
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  tier0.add(plinthMesh);

  const columnMesh = new THREE.Mesh(columnGeo, wallColumnMat);
  columnMesh.position.set(0, 0.06 + (colH - 0.06) * 0.5, -0.08);
  columnMesh.castShadow = true;
  columnMesh.receiveShadow = true;
  tier0.add(columnMesh);

  // Overhead ISO 7010 3D projecting AED wall placard
  const placardGeo = new THREE.BoxGeometry(0.32, 0.16, 0.022);
  disposables.push(placardGeo);
  const placardMesh = new THREE.Mesh(placardGeo, signMat);
  placardMesh.name = 'AedWallPlacard';
  placardMesh.position.set(0, mountHeightM + 0.33, 0.015);
  placardMesh.castShadow = true;
  tagInteractivePart(placardMesh, {
    partId: 'aed_iso_wall_placard',
    label: 'ISO 7010 High-Visibility AED Wall Sign',
    roleSummary: 'Projecting photoluminescent green corridor locator placard above ADA cabinet height.',
    materialSpec: 'Powder-coated 5052 aluminum sign · photoluminescent sRGB CanvasTexture',
    loadOrRatingSpec: 'ISO 7010 E010 compliant · 25 m corridor line-of-sight',
    proceduralGeometryNote: 'Procedural 256×128 CanvasTexture rendered in SRGBColorSpace on a projecting wall bracket.',
    realWorldMechanismNote: 'Mounted at ~1.50 m so responders spot the defibrillator down crowded hallways before reaching the cabinet.',
  });
  tier0.add(placardMesh);

  // Recessed Steel Cabinet Frame with TRUE CW `shape.holes` opening
  const cabW = 0.44;
  const cabH = 0.44;
  const cabD = 0.17;
  const cabBevel = 0.008;
  const cabOuter = createRoundedRectShapeCCW(cabW, cabH, 0.018);
  const cabWellW = 0.36;
  const cabWellH = 0.36;
  cabOuter.holes.push(createRectHolePathCW(0, 0, cabWellW, cabWellH));

  const cabFrameGeo = new THREE.ExtrudeGeometry(cabOuter, {
    depth: cabD,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: cabBevel,
    bevelThickness: cabBevel,
  });
  cabFrameGeo.translate(0, 0, -cabD * 0.5);
  cabFrameGeo.computeVertexNormals();
  disposables.push(cabFrameGeo);

  const cabFrameMesh = new THREE.Mesh(cabFrameGeo, steelCabinetMat);
  cabFrameMesh.name = 'RecessedSteelCabinetBody';
  cabFrameMesh.position.set(0, mountHeightM, 0.075);
  cabFrameMesh.castShadow = true;
  cabFrameMesh.receiveShadow = true;

  const cabBackGeo = new THREE.BoxGeometry(cabW - 0.01, cabH - 0.01, 0.014);
  const cabShelfGeo = new THREE.BoxGeometry(cabWellW, 0.012, cabD - 0.02);
  const strobeDomeGeo = new THREE.CylinderGeometry(0.024, 0.03, 0.036, 16);
  disposables.push(cabBackGeo, cabShelfGeo, strobeDomeGeo);

  const cabBackMesh = new THREE.Mesh(cabBackGeo, steelCabinetMat);
  cabBackMesh.position.set(0, mountHeightM, 0.075 - cabD * 0.5 + 0.005);
  const cabShelfMesh = new THREE.Mesh(cabShelfGeo, chromeHardwareMat);
  cabShelfMesh.position.set(0, mountHeightM - cabWellH * 0.5 + 0.014, 0.078);
  const strobeMesh = new THREE.Mesh(strobeDomeGeo, strobeRedMat);
  strobeMesh.position.set(0, mountHeightM + cabH * 0.5 + cabBevel + 0.018, 0.095);
  tier0.add(cabFrameMesh, cabBackMesh, cabShelfMesh, strobeMesh);

  tagInteractivePart(cabFrameMesh, {
    partId: 'aed_recessed_cabinet_shell',
    label: 'Recessed Cold-Rolled Steel AED Cabinet',
    roleSummary: 'ADA-height protective wall enclosure with door-ajar strobe alarm.',
    materialSpec: '18-gauge powder-coated steel · roughness 0.26 · clearcoat 0.55',
    loadOrRatingSpec: 'ADA reach range 1.18 m center · magnetic reed door alarm switch',
    proceduralGeometryNote: 'Built via det = +1 ExtrudeGeometry with a true clockwise THREE.Path aperture in shape.holes (never a flat fake plate).',
    realWorldMechanismNote: 'Opening the cabinet triggers the overhead strobe/chime to alert nearby trained responders while keeping the unit dust-free.',
  });

  // Hinged Polycarbonate Cabinet Door Pivot (left-hinged around Y axis)
  const doorFaceZ = 0.075 + cabD * 0.5 + cabBevel;
  const cabinetDoorPivot = new THREE.Group();
  cabinetDoorPivot.name = 'CabinetDoorPivot';
  cabinetDoorPivot.position.set(-cabW * 0.5 + 0.016, mountHeightM, doorFaceZ + 0.004);

  const doorOuter = createRoundedRectShapeCCW(cabW - 0.02, cabH - 0.02, 0.014);
  doorOuter.holes.push(createRectHolePathCW(0, 0, cabWellW - 0.05, cabWellH - 0.05));
  const doorFrameGeo = new THREE.ExtrudeGeometry(doorOuter, {
    depth: 0.014,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.003,
    bevelThickness: 0.003,
  });
  doorFrameGeo.computeVertexNormals();
  const glassPaneGeo = new THREE.BoxGeometry(cabWellW - 0.04, cabWellH - 0.04, 0.005);
  const doorHandleGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.11, 14);
  disposables.push(doorFrameGeo, glassPaneGeo, doorHandleGeo);

  const doorCenterOffsetX = cabW * 0.5 - 0.016;
  const doorFrameMesh = new THREE.Mesh(doorFrameGeo, steelCabinetMat);
  doorFrameMesh.position.set(doorCenterOffsetX, 0, 0);
  doorFrameMesh.castShadow = true;

  const glassPaneMesh = new THREE.Mesh(glassPaneGeo, polyGlassMat);
  glassPaneMesh.position.set(doorCenterOffsetX, 0, 0.007);
  glassPaneMesh.renderOrder = 3;

  const doorHandleMesh = new THREE.Mesh(doorHandleGeo, chromeHardwareMat);
  doorHandleMesh.position.set(doorCenterOffsetX + cabW * 0.41, 0, 0.026);
  cabinetDoorPivot.add(doorFrameMesh, glassPaneMesh, doorHandleMesh);

  tagInteractivePart(cabinetDoorPivot, {
    partId: 'aed_cabinet_door_pivot',
    label: 'Hinged Polycarbonate Cabinet Door',
    roleSummary: '108° piano-hinge inspection door with magnetic latch and chrome pull handle.',
    materialSpec: 'Impact-resistant Lexan polycarbonate glazing + brushed chrome pull bar',
    loadOrRatingSpec: '0°–108° swing · 18 N magnetic breakaway pull force',
    proceduralGeometryNote: 'Windowed door frame extruded with CW shape.holes + depthWrite:false glass pane parented to CabinetDoorPivot for zero-drift Y-axis rotation.',
    realWorldMechanismNote: 'Clear glazing lets facility checks confirm the AED readiness indicator without breaking the door seal.',
    trainingReminder: TRAINING_DISCLAIMER,
    joint: {
      jointId: 'aed_cabinet_door_hinge',
      kind: 'hinge',
      axis: [0, 1, 0],
      pivotLocal: [-cabW * 0.5 + 0.016, mountHeightM, doorFaceZ + 0.004],
      minLimit: 0,
      maxLimit: 1.88,
      currentValue: cabinetOpen01 * 1.88,
      recipeParamKey: 'cabinetOpen01',
      dispatchActionId: 'emg_aed_toggle_cabinet',
      actionLabel: 'Open / Close Cabinet Door',
    },
  });
  tier0.add(cabinetDoorPivot);
  root.add(tier0);

  // Tier 1: Portable AED Defibrillator Unit + Flip-Open Lid + Live ECG Screen + Shock Button
  const tier1 = new THREE.Group();
  tier1.name = 'Tier1_PortableAedUnit';
  const shelfTopY = mountHeightM - cabWellH * 0.5 + 0.02;
  const aedCenterZ = 0.078;

  const aedBaseShape = createRoundedRectShapeCCW(0.24, 0.21, 0.032);
  const aedBaseGeo = new THREE.ExtrudeGeometry(aedBaseShape, {
    depth: 0.078,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.008,
    bevelThickness: 0.008,
  });
  aedBaseGeo.rotateX(-Math.PI / 2);
  aedBaseGeo.computeVertexNormals();
  const bumperGeo = new THREE.BoxGeometry(0.26, 0.034, 0.22);
  const screenPlaneGeo = new THREE.PlaneGeometry(0.135, 0.068);
  screenPlaneGeo.rotateX(-Math.PI / 2);
  const shockBtnGeo = new THREE.CylinderGeometry(0.019, 0.021, 0.014, 20);
  disposables.push(aedBaseGeo, bumperGeo, screenPlaneGeo, shockBtnGeo);

  const aedBodyMesh = new THREE.Mesh(aedBaseGeo, aedYellowMat);
  aedBodyMesh.name = 'AedMainChassis';
  aedBodyMesh.position.set(0, shelfTopY + 0.008, aedCenterZ);
  aedBodyMesh.castShadow = true;
  aedBodyMesh.receiveShadow = true;

  const aedBumperMesh = new THREE.Mesh(bumperGeo, graphiteRubberMat);
  aedBumperMesh.position.set(0, shelfTopY + 0.024, aedCenterZ);
  tier1.add(aedBodyMesh, aedBumperMesh);

  // Moulded top carry handle via Bishop tube
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.075, shelfTopY + 0.065, aedCenterZ - 0.105),
    new THREE.Vector3(-0.055, shelfTopY + 0.072, aedCenterZ - 0.145),
    new THREE.Vector3(0.055, shelfTopY + 0.072, aedCenterZ - 0.145),
    new THREE.Vector3(0.075, shelfTopY + 0.065, aedCenterZ - 0.105),
  ]);
  const carryHandleGeo = buildBishopTubeGeometry(handleCurve, 18, 10, () => 0.012);
  disposables.push(carryHandleGeo);
  const carryHandleMesh = new THREE.Mesh(carryHandleGeo, graphiteRubberMat);
  tier1.add(carryHandleMesh);

  const deckTopY = shelfTopY + 0.095;
  const screenMesh = new THREE.Mesh(screenPlaneGeo, screenMat);
  screenMesh.name = 'AedEcgMonitorScreen';
  screenMesh.position.set(-0.025, deckTopY + 0.002, aedCenterZ + 0.01);
  tagInteractivePart(screenMesh, {
    partId: 'aed_ecg_rhythm_display',
    label: 'Biphasic ECG Rhythm & Prompt Display',
    roleSummary: 'Real-time impedance & Ventricular Fibrillation / Sinus rhythm analyzer screen.',
    materialSpec: 'Backlit transflective LCD · dynamic 256×128 ECG CanvasTexture',
    loadOrRatingSpec: '150 J – 200 J adult biphasic truncated exponential waveform',
    proceduralGeometryNote: 'Dynamic 2D CanvasTexture synthesizing chaotic multi-harmonic V-Fib vs. P-QRS-T sinus waves in real time.',
    realWorldMechanismNote: 'Automated rhythm analysis checks whether the cardiac rhythm is shockable (V-Fib / pulseless V-Tach) and instructs bystanders to stand clear.',
    trainingReminder: TRAINING_DISCLAIMER,
  });
  tier1.add(screenMesh);

  const shockBtnMesh = new THREE.Mesh(shockBtnGeo, shockOrangeMat);
  shockBtnMesh.name = 'AedShockButton';
  shockBtnMesh.position.set(0.078, deckTopY + 0.006, aedCenterZ + 0.036);
  tagInteractivePart(shockBtnMesh, {
    partId: 'aed_shock_delivery_button',
    label: 'Illuminated Biphasic Shock Button',
    roleSummary: 'Guarded momentary discharge switch active only after rhythm analysis advises shock.',
    materialSpec: 'High-visibility safety orange polycarbonate + internal LED ring',
    loadOrRatingSpec: '150 J biphasic discharge · hardware safety interlock until charged',
    proceduralGeometryNote: 'Emissive PBR cylinder mounted above beveled deck top (depth + bevelThickness offset so bevels never bury the button).',
    realWorldMechanismNote: 'Before pressing Shock, visually and verbally confirm nobody is touching the patient ("Everybody clear!"), then immediately resume 30:2 chest compressions.',
    trainingReminder: TRAINING_DISCLAIMER,
    joint: {
      jointId: 'aed_shock_button_press',
      kind: 'spring',
      axis: [0, -1, 0],
      pivotLocal: [0.078, deckTopY + 0.006, aedCenterZ + 0.036],
      minLimit: 0,
      maxLimit: 0.005,
      currentValue: rhythmStage === 3 ? 0.003 : 0,
      recipeParamKey: 'rhythmStage',
      dispatchActionId: 'emg_aed_advance_stage',
      actionLabel: 'Advance Analyze / Clear / Shock Sequence',
    },
  });
  tier1.add(shockBtnMesh);

  // Flip-Open Protective AED Clamshell Lid Pivot
  const aedLidPivot = new THREE.Group();
  aedLidPivot.name = 'AedLidPivot';
  aedLidPivot.position.set(0, deckTopY, aedCenterZ - 0.095);

  const lidGeo = new THREE.BoxGeometry(0.236, 0.018, 0.195);
  disposables.push(lidGeo);
  const lidMesh = new THREE.Mesh(lidGeo, aedYellowMat);
  lidMesh.position.set(0, 0.009, 0.097);
  lidMesh.castShadow = true;
  aedLidPivot.add(lidMesh);

  tagInteractivePart(aedLidPivot, {
    partId: 'aed_clamshell_lid_pivot',
    label: 'Power-On Flip Clamshell Lid',
    roleSummary: 'Protective dust/splash cover with Hall-effect auto-power-on hinge.',
    materialSpec: 'IP55 polycarbonate/ABS housing · roughness 0.28',
    loadOrRatingSpec: '0°–115° rear hinge · automatic self-test & voice prompt trigger',
    proceduralGeometryNote: 'Parented to AedLidPivot at rear hinge line so rotating around -X exposes the ECG display and Shock button cleanly.',
    realWorldMechanismNote: 'Many public-access AEDs power on automatically the instant the lid flips open so rescuers waste zero time searching for a power switch.',
    trainingReminder: TRAINING_DISCLAIMER,
    joint: {
      jointId: 'aed_clamshell_lid_hinge',
      kind: 'hinge',
      axis: [-1, 0, 0],
      pivotLocal: [0, deckTopY, aedCenterZ - 0.095],
      minLimit: 0,
      maxLimit: 2.0,
      currentValue: lidOpen01 * 2.0,
      recipeParamKey: 'lidOpen01',
      dispatchActionId: 'emg_aed_toggle_lid',
      actionLabel: 'Flip Open / Close AED Lid',
    },
  });
  tier1.add(aedLidPivot);
  root.add(tier1);

  // Tier 2: Pre-Connected Bishop-Coiled Defibrillation Electrode Pads
  const tier2 = new THREE.Group();
  tier2.name = 'Tier2_ElectrodePadsAndLeads';
  const electrodePadsGroup = new THREE.Group();
  electrodePadsGroup.name = 'ElectrodePadsGroup';

  const padShape = createRoundedRectShapeCCW(0.082, 0.112, 0.02);
  const padGeo = new THREE.ExtrudeGeometry(padShape, {
    depth: 0.006,
    bevelEnabled: false,
  });
  padGeo.rotateX(-Math.PI / 2);
  padGeo.computeVertexNormals();
  disposables.push(padGeo);

  for (const side of [-1, 1]) {
    const leadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.05, deckTopY + 0.004, aedCenterZ - 0.04),
      new THREE.Vector3(side * 0.11, deckTopY + 0.024, aedCenterZ + 0.04),
      new THREE.Vector3(side * 0.13, shelfTopY + 0.035, aedCenterZ + 0.12),
      new THREE.Vector3(side * 0.075, shelfTopY + 0.015, aedCenterZ + 0.17),
    ]);
    const leadGeo = buildBishopTubeGeometry(leadCurve, 22, 8, () => 0.0038);
    disposables.push(leadGeo);
    const leadMesh = new THREE.Mesh(leadGeo, leadWireMat);
    electrodePadsGroup.add(leadMesh);

    const padMesh = new THREE.Mesh(padGeo, padFoamMat);
    padMesh.position.set(side * 0.068, shelfTopY + 0.012, aedCenterZ + 0.175);
    padMesh.castShadow = true;
    electrodePadsGroup.add(padMesh);
  }

  tagInteractivePart(electrodePadsGroup, {
    partId: 'aed_biphasic_electrode_pads',
    label: 'Pre-Connected Adult Sternum & Apex Electrode Pads',
    roleSummary: 'Hydrogel adhesive ECG sensing & defibrillation pads with twist-free lead cables.',
    materialSpec: 'Medical foam backing + conductive Ag/AgCl hydrogel + PVC leads',
    loadOrRatingSpec: 'Anterolateral vector: Upper-Right Chest (below clavicle) + Lower-Left Side (below armpit)',
    proceduralGeometryNote: 'Lead cables swept using Parallel-Transport (Bishop) frames so multi-bend curves never suffer Frenet torsion pops.',
    realWorldMechanismNote: 'Peel backing and press firmly onto bare, dry chest skin so the electrical vector crosses the ventricles cleanly. Toggle 1.70m VRM figure to inspect anatomical placement!',
    trainingReminder: TRAINING_DISCLAIMER,
    joint: {
      jointId: 'aed_pads_tray_slide',
      kind: 'slide',
      axis: [0, 0, 1],
      pivotLocal: [0, shelfTopY + 0.012, aedCenterZ + 0.15],
      minLimit: 0,
      maxLimit: 0.14,
      currentValue: padsDeployed01 * 0.14,
      recipeParamKey: 'padsDeployed01',
      dispatchActionId: 'emg_aed_toggle_pads',
      actionLabel: 'Deploy Pads & Show VRM Chest Placement',
    },
  });
  tier2.add(electrodePadsGroup);
  root.add(tier2);

  const applyJointTransforms = () => {
    cabinetDoorPivot.rotation.y = -animCab * 1.88;
    aedLidPivot.rotation.x = -animLid * 2.0;
    electrodePadsGroup.position.z = animPads * 0.12;
    strobeRedMat.emissiveIntensity = animCab > 0.15 ? 0.85 : 0.15;
    shockOrangeMat.emissiveIntensity = rhythmStage === 2 ? 1.25 : 0.25;
  };
  applyJointTransforms();

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'aed_cabinet_pull_handle',
      role: 'hand_grip_l',
      occupant: 'rider',
      position: [0.18, mountHeightM, doorFaceZ + 0.04],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'aed_unit_carry_handle',
      role: 'hand_grip_r',
      occupant: 'rider',
      position: [0, shelfTopY + 0.075, aedCenterZ + 0.06],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'aed_monitor_sightline',
      role: 'look_target',
      position: [0, mountHeightM, aedCenterZ],
      rotationEuler: [0, 0, 0],
    },
  ];

  const getStageReadout = (s: AedRhythmStage): { primary: string; secondary: string; badge: string } => {
    if (s === 0) {
      return {
        primary: 'STAGE 1 · APPLY PADS',
        secondary: 'Upper-Right Sternum + Lower-Left Lateral Chest',
        badge: 'STANDBY',
      };
    }
    if (s === 1) {
      return {
        primary: 'STAGE 2 · ANALYZING ECG',
        secondary: 'Do Not Touch Patient · Coarse V-Fib Detected',
        badge: 'ANALYZING',
      };
    }
    if (s === 2) {
      return {
        primary: 'STAGE 3 · SHOCK ADVISED (150 J)',
        secondary: 'Call "Everybody Clear!" -> Press Orange Shock Button',
        badge: 'CHARGED 150J',
      };
    }
    return {
      primary: 'STAGE 4 · SHOCK DELIVERED',
      secondary: 'Sinus Rhythm Restored · Immediately Resume 30:2 CPR',
      badge: 'RESUME CPR',
    };
  };

  const interactiveBridge: AssetInteractiveBridge = {
    getState: (): EmergencyKitOverlaySnapshot => {
      const rd = getStageReadout(rhythmStage);
      return {
        kind: 'emergency_kit',
        toolKind: 'aed',
        title: 'Wall-Mounted AED Station',
        subtitle: 'Public-Access Biphasic Defibrillator & VRM Pad Trainer',
        readoutPrimary: rd.primary,
        readoutSecondary: rd.secondary,
        statusLabel: rd.badge,
        currentStepIndex: rhythmStage,
        aedPadsDeployed: padsDeployed01 > 0.4,
        steps: [
          {
            id: 'open_aed',
            label: '1. Open Cabinet & Flip AED Lid',
            detail: 'Pull cabinet handle (triggers strobe alert) and flip yellow lid to power on.',
            completed: cabinetOpen01 > 0.5 && lidOpen01 > 0.5,
          },
          {
            id: 'apply_pads',
            label: '2. Apply Pads to Bare Chest (1.70m VRM)',
            detail: 'Upper-right chest below collarbone + lower-left side below armpit.',
            completed: padsDeployed01 > 0.4 || rhythmStage >= 1,
          },
          {
            id: 'analyze_clear',
            label: '3. Analyze Rhythm — Stand Clear',
            detail: 'Stop touching patient while AED analyzes ECG impedance & rhythm.',
            completed: rhythmStage >= 2,
          },
          {
            id: 'shock_cpr',
            label: '4. Press Shock & Resume 30:2 CPR',
            detail: 'Verify everyone is clear, press flashing Shock button, and resume compressions.',
            completed: rhythmStage === 3,
          },
        ],
        actions: [
          {
            id: 'emg_aed_toggle_cabinet',
            label: cabinetOpen01 > 0.5 ? 'Close Cabinet' : 'Open Cabinet',
            active: cabinetOpen01 > 0.5,
            accent: 'sky',
          },
          {
            id: 'emg_aed_toggle_lid',
            label: lidOpen01 > 0.5 ? 'Close AED Lid' : 'Flip Open Lid',
            active: lidOpen01 > 0.5,
            accent: 'amber',
          },
          {
            id: 'emg_aed_toggle_pads',
            label: padsDeployed01 > 0.4 ? 'Stow Pads' : 'Deploy VRM Pads',
            active: padsDeployed01 > 0.4,
            accent: 'emerald',
          },
          {
            id: 'emg_aed_advance_stage',
            label:
              rhythmStage === 0
                ? 'Analyze Rhythm'
                : rhythmStage === 1
                  ? 'Charge 150J (Clear!)'
                  : rhythmStage === 2
                    ? 'Deliver Shock'
                    : 'Reset Trainer',
            active: rhythmStage >= 2,
            accent: rhythmStage === 2 ? 'rose' : 'amber',
          },
        ],
        trainingDisclaimer: TRAINING_DISCLAIMER,
        lastEvent,
      };
    },
    dispatchAction: (action: string) => {
      if (action === 'emg_aed_toggle_cabinet') {
        cabinetOpen01 = cabinetOpen01 > 0.5 ? 0 : 1;
        lastEvent = cabinetOpen01 > 0.5 ? 'Cabinet door opened (108°) — strobe alert active.' : 'Cabinet door closed.';
        return { toast: lastEvent };
      }
      if (action === 'emg_aed_toggle_lid') {
        lidOpen01 = lidOpen01 > 0.5 ? 0 : 1;
        if (lidOpen01 > 0.5 && cabinetOpen01 < 0.5) cabinetOpen01 = 1;
        lastEvent = lidOpen01 > 0.5 ? 'AED lid flipped open — unit powered on.' : 'AED lid closed.';
        return { toast: lastEvent };
      }
      if (action === 'emg_aed_toggle_pads') {
        padsDeployed01 = padsDeployed01 > 0.4 ? 0 : 1;
        if (padsDeployed01 > 0.4) {
          cabinetOpen01 = 1;
          lidOpen01 = 1;
          if (rhythmStage === 0) rhythmStage = 1;
        }
        ecgHandle.redraw(rhythmStage, 0);
        lastEvent =
          padsDeployed01 > 0.4
            ? 'Electrode pads deployed — inspect Upper-Right Sternum & Lower-Left Apex markers on 1.70m VRM!'
            : 'Electrode pads returned to tray.';
        return { toast: lastEvent };
      }
      if (action === 'emg_aed_advance_stage') {
        cabinetOpen01 = 1;
        lidOpen01 = 1;
        rhythmStage = ((rhythmStage + 1) % 4) as AedRhythmStage;
        if (rhythmStage >= 1) padsDeployed01 = 1;
        ecgHandle.redraw(rhythmStage, 0);
        const msgMap: Record<AedRhythmStage, string> = {
          0: 'AED trainer reset to Standby — apply pads to bare chest.',
          1: 'Analyzing cardiac rhythm — do not touch the patient.',
          2: 'Shock Advised (150 J charged) — call "Everybody Clear!" and press Shock.',
          3: '150 J Biphasic Shock delivered — Sinus rhythm restored, start 30:2 CPR!',
        };
        lastEvent = msgMap[rhythmStage];
        return { toast: lastEvent };
      }
    },
  };

  let ecgAccum = 0;
  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt: number, elapsed: number, explodeM: number) => {
      const k = 1 - Math.exp(-10 * Math.min(dt, 0.05));
      animCab = THREE.MathUtils.lerp(animCab, cabinetOpen01, k);
      animLid = THREE.MathUtils.lerp(animLid, lidOpen01, k);
      animPads = THREE.MathUtils.lerp(animPads, padsDeployed01, k);
      applyJointTransforms();

      tier1.position.z = explodeM * 0.65;
      tier2.position.z = explodeM * 1.25;

      ecgAccum += dt;
      if (ecgAccum >= 0.12) {
        ecgAccum = 0;
        ecgHandle.redraw(rhythmStage, elapsed);
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

// ============================================================================
// 2. CUTAWAY FIRE EXTINGUISHER — PASS TRAINER (`emg_fire_extinguisher_pass`)
// ============================================================================
export function buildFireExtinguisherPassAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'CutawayFireExtinguisherPass_AssetRoot';
  const disposables: Array<{ dispose: () => void }> = [];

  const gp = recipe.geometryParams;
  let pinPulled01 = THREE.MathUtils.clamp(gp.pinPulled01 ?? 0, 0, 1);
  let hoseAim01 = THREE.MathUtils.clamp(gp.hoseAim01 ?? 0.35, 0, 1);
  let leverSqueeze01 = THREE.MathUtils.clamp(gp.leverSqueeze01 ?? 0, 0, 1);
  let sweepAngleDeg = THREE.MathUtils.clamp(gp.sweepAngleDeg ?? 0, -28, 28);
  const cutawayWindow01 = THREE.MathUtils.clamp(gp.cutawayWindow01 ?? 0.85, 0, 1);
  const pressurePsi = THREE.MathUtils.clamp(gp.pressurePsi ?? 195, 90, 260);

  let animPin = pinPulled01;
  let animAim = hoseAim01;
  let animSqueeze = leverSqueeze01;
  let animSweepRad = THREE.MathUtils.degToRad(sweepAngleDeg);
  let autoSweepActive = false;
  let lastEvent = 'PASS Trainer ready — Pull pin -> Aim hose -> Squeeze lever -> Sweep base of fire.';

  const redShellMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(recipe.materialParams.baseColor || '#dc2626'),
    roughness: 0.22,
    metalness: 0.24,
    clearcoat: 0.82,
    side: THREE.DoubleSide,
  });
  const brassValveMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d4a348'),
    roughness: 0.20,
    metalness: 0.90,
  });
  const chromeLeverMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e2e8f0'),
    roughness: 0.16,
    metalness: 0.94,
  });
  const rubberHoseMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#181c22'),
    roughness: 0.82,
    metalness: 0.05,
  });
  const powderChargeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fde047'),
    roughness: 0.88,
    metalness: 0.02,
  });
  const cutawayRimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#475569'),
    roughness: 0.42,
    metalness: 0.72,
  });
  const sprayMistMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#fef9c3'),
    roughness: 0.65,
    metalness: 0.0,
    transparent: true,
    opacity: isSoftwareGl ? 0.35 : 0.48,
    depthWrite: false,
  });

  const gaugeTex = createExtinguisherGaugeTexture(pressurePsi);
  const labelTex = createExtinguisherPassLabelTexture();
  const gaugeFaceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: gaugeTex,
    roughness: 0.18,
    metalness: 0.08,
  });
  const decalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: labelTex,
    roughness: 0.34,
    metalness: 0.04,
  });

  disposables.push(
    redShellMat,
    brassValveMat,
    chromeLeverMat,
    rubberHoseMat,
    powderChargeMat,
    cutawayRimMat,
    sprayMistMat,
    gaugeTex,
    labelTex,
    gaugeFaceMat,
    decalMat,
  );

  // Turntable Sweep Pivot at floor base
  const sweepPivot = new THREE.Group();
  sweepPivot.name = 'SweepPivot';
  root.add(sweepPivot);

  // Tier 0: Seamless Drawn-Steel Pressure Cylinder (`LatheGeometry` with configurable cutaway arc)
  const tier0 = new THREE.Group();
  tier0.name = 'Tier0_PressureCylinderShell';

  const baseRingGeo = new THREE.CylinderGeometry(0.104, 0.112, 0.036, 28);
  disposables.push(baseRingGeo);
  const baseRingMesh = new THREE.Mesh(baseRingGeo, rubberHoseMat);
  baseRingMesh.position.set(0, 0.018, 0);
  baseRingMesh.castShadow = true;
  baseRingMesh.receiveShadow = true;
  tier0.add(baseRingMesh);

  const rCyl = 0.098;
  const lathePts = [
    new THREE.Vector2(0.001, 0.032),
    new THREE.Vector2(rCyl * 0.88, 0.032),
    new THREE.Vector2(rCyl, 0.062),
    new THREE.Vector2(rCyl, 0.44),
    new THREE.Vector2(rCyl * 0.86, 0.505),
    new THREE.Vector2(0.036, 0.548),
    new THREE.Vector2(0.030, 0.578),
  ];
  const cutArc = cutawayWindow01 * Math.PI * 0.62; // up to ~112 deg front-right window
  const phiStart = cutArc * 0.5 + 0.15;
  const phiLength = Math.PI * 2 - cutArc;
  const tankGeo = new THREE.LatheGeometry(lathePts, 36, phiStart, phiLength);
  tankGeo.computeVertexNormals();
  disposables.push(tankGeo);

  const tankMesh = new THREE.Mesh(tankGeo, redShellMat);
  tankMesh.name = 'DrawnSteelCylinderBody';
  tankMesh.castShadow = true;
  tankMesh.receiveShadow = true;
  tagInteractivePart(tankMesh, {
    partId: 'extinguisher_steel_cylinder',
    label: 'Seamless Drawn-Steel 10-lb Pressure Vessel',
    roleSummary: 'Stored-pressure Class A:B:C dry-chemical tank hydrostatically tested to 585 PSI.',
    materialSpec: 'Cold-drawn carbon steel + TGIC polyester safety-red powder coat',
    loadOrRatingSpec: '195 PSI working nitrogen charge · UL Rating 4-A:80-B:C · 4.5 kg agent',
    proceduralGeometryNote: 'Revolved via LatheGeometry(points, 36, phiStart, phiLength) so adjusting Cutaway Window opens a true geometric section without boolean artifacts.',
    realWorldMechanismNote: 'Dry-chemical monoammonium phosphate smothers Class A embers, Class B liquid fires, and Class C energized electrical fires.',
    trainingReminder: TRAINING_DISCLAIMER,
  });
  tier0.add(tankMesh);

  // Curved PASS operating decal wrapped around rear-left cylinder arc
  const decalGeo = new THREE.CylinderGeometry(rCyl + 0.0015, rCyl + 0.0015, 0.21, 24, 1, true, Math.PI * 0.82, Math.PI * 0.72);
  disposables.push(decalGeo);
  const decalMesh = new THREE.Mesh(decalGeo, decalMat);
  decalMesh.position.set(0, 0.28, 0);
  tier0.add(decalMesh);
  sweepPivot.add(tier0);

  // Tier 1: Internal Siphon Tube, Dry-Chemical Powder Bed & Valve Spring Anatomy
  const tier1 = new THREE.Group();
  tier1.name = 'Tier1_InternalSiphonAndCharge';

  const powderGeo = new THREE.CylinderGeometry(rCyl - 0.007, rCyl - 0.009, 0.30, 28, 1, false, phiStart, phiLength);
  const siphonGeo = new THREE.CylinderGeometry(0.0095, 0.0095, 0.495, 16);
  const valveStemGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.075, 12);
  disposables.push(powderGeo, siphonGeo, valveStemGeo);

  const powderMesh = new THREE.Mesh(powderGeo, powderChargeMat);
  powderMesh.position.set(0, 0.195, 0);
  const siphonMesh = new THREE.Mesh(siphonGeo, brassValveMat);
  siphonMesh.name = 'InternalBrassSiphonTube';
  siphonMesh.position.set(0, 0.31, 0);
  const valveStemMesh = new THREE.Mesh(valveStemGeo, chromeLeverMat);
  valveStemMesh.position.set(0, 0.59, 0);

  // Internal helical return spring around valve stem
  const springPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 36; i++) {
    const t = i / 36;
    const ang = t * Math.PI * 2 * 4.5;
    springPts.push(new THREE.Vector3(Math.cos(ang) * 0.011, 0.555 + t * 0.042, Math.sin(ang) * 0.011));
  }
  const valveSpringGeo = buildBishopTubeGeometry(new THREE.CatmullRomCurve3(springPts), 36, 6, () => 0.002);
  disposables.push(valveSpringGeo);
  const valveSpringMesh = new THREE.Mesh(valveSpringGeo, chromeLeverMat);

  tier1.add(powderMesh, siphonMesh, valveStemMesh, valveSpringMesh);
  tagInteractivePart(tier1, {
    partId: 'extinguisher_internal_siphon_tube',
    label: 'Internal Brass Siphon Tube & Dry-Chemical Charge',
    roleSummary: 'Bottom-draw dip tube driven by compressed 195 PSI dry nitrogen headspace.',
    materialSpec: 'C36000 free-cutting brass siphon + fluidizing monoammonium phosphate agent',
    loadOrRatingSpec: '195 PSI N2 propellant headspace · 14–18 sec continuous discharge',
    proceduralGeometryNote: 'Concentric cylinder charge + Bishop-frame helical return spring revealed inside the LatheGeometry cutaway sector.',
    realWorldMechanismNote: 'Because nitrogen pressure pushes down on the top of the yellow powder bed, agent is forced UP the siphon tube from the bottom — which is why upright orientation matters!',
    trainingReminder: TRAINING_DISCLAIMER,
  });
  sweepPivot.add(tier1);

  // Tier 2: Forged Brass Valve Head, Bourdon Gauge, Safety Pin (P), Aim Hose (A), Squeeze Lever (S)
  const tier2 = new THREE.Group();
  tier2.name = 'Tier2_ValveHeadAndPassControls';

  const valveBodyGeo = new THREE.CylinderGeometry(0.026, 0.032, 0.068, 20);
  const lowerHandleGeo = new THREE.BoxGeometry(0.026, 0.014, 0.145);
  disposables.push(valveBodyGeo, lowerHandleGeo);

  const valveBodyMesh = new THREE.Mesh(valveBodyGeo, brassValveMat);
  valveBodyMesh.position.set(0, 0.605, 0);
  valveBodyMesh.castShadow = true;

  const lowerHandleMesh = new THREE.Mesh(lowerHandleGeo, chromeLeverMat);
  lowerHandleMesh.position.set(0, 0.608, -0.068);
  lowerHandleMesh.rotation.x = -0.14;
  lowerHandleMesh.castShadow = true;
  tier2.add(valveBodyMesh, lowerHandleMesh);

  // Bourdon Pressure Gauge (`195 PSI`)
  const gaugeBezelGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.016, 22);
  gaugeBezelGeo.rotateX(Math.PI / 2);
  const gaugeDialGeo = new THREE.CircleGeometry(0.021, 22);
  disposables.push(gaugeBezelGeo, gaugeDialGeo);

  const gaugeGroup = new THREE.Group();
  gaugeGroup.name = 'BourdonPressureGauge';
  gaugeGroup.position.set(0.028, 0.608, 0.018);
  gaugeGroup.rotation.y = 0.42;
  const gaugeBezel = new THREE.Mesh(gaugeBezelGeo, brassValveMat);
  const gaugeDial = new THREE.Mesh(gaugeDialGeo, gaugeFaceMat);
  gaugeDial.position.z = 0.0085;
  gaugeGroup.add(gaugeBezel, gaugeDial);

  tagInteractivePart(gaugeGroup, {
    partId: 'extinguisher_bourdon_pressure_gauge',
    label: '195 PSI Bourdon Tube Pressure Gauge',
    roleSummary: 'Monthly readiness inspection dial showing operable green nitrogen charge zone.',
    materialSpec: 'Stamped brass housing + polycarbonate lens + sRGB dial CanvasTexture',
    loadOrRatingSpec: `Current reading: ${Math.round(pressurePsi)} PSI (Operable green arc: 175–215 PSI)`,
    proceduralGeometryNote: 'Dynamic 256×256 CanvasTexture needle angle computed directly from recipe.geometryParams.pressurePsi.',
    realWorldMechanismNote: 'During monthly inspections, verify the needle sits inside the narrow vertical green band (195 PSI) and that the tamper seal and nozzle bore are clear.',
    trainingReminder: TRAINING_DISCLAIMER,
  });
  tier2.add(gaugeGroup);

  // P — Pull Safety Pin & Ring (`SafetyPinPivot`)
  const safetyPinPivot = new THREE.Group();
  safetyPinPivot.name = 'SafetyPinPivot';
  safetyPinPivot.position.set(0.015, 0.628, -0.012);

  const pinShaftGeo = new THREE.CylinderGeometry(0.0024, 0.0024, 0.048, 10);
  pinShaftGeo.rotateZ(Math.PI / 2);
  const pinRingGeo = new THREE.TorusGeometry(0.018, 0.0028, 10, 22);
  pinRingGeo.rotateY(Math.PI / 2);
  disposables.push(pinShaftGeo, pinRingGeo);

  const pinShaftMesh = new THREE.Mesh(pinShaftGeo, chromeLeverMat);
  const pinRingMesh = new THREE.Mesh(pinRingGeo, chromeLeverMat);
  pinRingMesh.position.set(0.036, 0, 0);
  safetyPinPivot.add(pinShaftMesh, pinRingMesh);

  tagInteractivePart(safetyPinPivot, {
    partId: 'extinguisher_safety_pull_pin',
    label: '[P] Pull-Ring Safety Cotter Pin',
    roleSummary: 'Step 1 of P.A.S.S. — mechanical cross-pin blocking accidental squeeze-lever travel.',
    materialSpec: '304 stainless steel spring pin + breakaway nylon tamper tie',
    loadOrRatingSpec: '35 N tamper-seal break force · 7.5 cm lateral extraction stroke',
    proceduralGeometryNote: 'Torus pull-ring + coaxial cross-shaft parented to SafetyPinPivot for linear X-axis extraction.',
    realWorldMechanismNote: 'Release your grip on the top squeeze lever while pulling the ring straight out—gripping both levers together pinches the pin and prevents extraction!',
    trainingReminder: TRAINING_DISCLAIMER,
    joint: {
      jointId: 'extinguisher_safety_pin_slide',
      kind: 'slide',
      axis: [1, 0, 0],
      pivotLocal: [0.015, 0.628, -0.012],
      minLimit: 0,
      maxLimit: 0.075,
      currentValue: pinPulled01 * 0.075,
      recipeParamKey: 'pinPulled01',
      dispatchActionId: 'emg_pass_pull_pin',
      actionLabel: 'P · Pull / Re-Insert Safety Pin',
    },
  });
  tier2.add(safetyPinPivot);

  // S — Squeeze Operating Lever (`SqueezeLeverPivot`)
  const squeezeLeverPivot = new THREE.Group();
  squeezeLeverPivot.name = 'SqueezeLeverPivot';
  squeezeLeverPivot.position.set(0, 0.638, 0.006);

  const upperLeverGeo = new THREE.BoxGeometry(0.028, 0.014, 0.165);
  disposables.push(upperLeverGeo);
  const upperLeverMesh = new THREE.Mesh(upperLeverGeo, chromeLeverMat);
  upperLeverMesh.position.set(0, 0.006, -0.078);
  upperLeverMesh.rotation.x = 0.12;
  upperLeverMesh.castShadow = true;
  squeezeLeverPivot.add(upperLeverMesh);

  tagInteractivePart(squeezeLeverPivot, {
    partId: 'extinguisher_squeeze_operating_lever',
    label: '[S] Upper Squeeze Operating Lever',
    roleSummary: 'Step 3 of P.A.S.S. — depresses spring-loaded valve stem once safety pin is pulled.',
    materialSpec: 'Stamped chrome-plated steel lever · mechanical advantage 4.2:1',
    loadOrRatingSpec: '0°–18° downward travel · mechanically locked while safety pin is inserted',
    proceduralGeometryNote: 'Pivots around local X axis at front clevis pin while depressing the internal valve stem mesh synchronously.',
    realWorldMechanismNote: 'Squeeze smoothly and completely to open the valve port; releasing the lever stops discharge immediately to conserve agent.',
    trainingReminder: TRAINING_DISCLAIMER,
    joint: {
      jointId: 'extinguisher_squeeze_lever_hinge',
      kind: 'hinge',
      axis: [-1, 0, 0],
      pivotLocal: [0, 0.638, 0.006],
      minLimit: 0,
      maxLimit: 0.31,
      currentValue: leverSqueeze01 * 0.31,
      recipeParamKey: 'leverSqueeze01',
      dispatchActionId: 'emg_pass_squeeze_lever',
      actionLabel: 'S · Squeeze / Release Operating Lever',
    },
  });
  tier2.add(squeezeLeverPivot);

  // A — Aim EPDM Discharge Hose & Antistatic Horn (`HoseAimPivot`)
  const hoseAimPivot = new THREE.Group();
  hoseAimPivot.name = 'HoseAimPivot';
  hoseAimPivot.position.set(0, 0.606, 0.032);

  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.045, -0.04, 0.085),
    new THREE.Vector3(-0.055, -0.18, 0.125),
    new THREE.Vector3(-0.035, -0.29, 0.175),
  ]);
  const hoseGeo = buildBishopTubeGeometry(hoseCurve, 26, 12, () => 0.0115);
  const hornGeo = new THREE.CylinderGeometry(0.024, 0.013, 0.095, 18);
  hornGeo.rotateX(Math.PI * 0.38);
  const sprayConeGeo = new THREE.ConeGeometry(0.16, 0.58, 20, 1, true);
  sprayConeGeo.rotateX(-Math.PI / 2);
  disposables.push(hoseGeo, hornGeo, sprayConeGeo);

  const hoseMesh = new THREE.Mesh(hoseGeo, rubberHoseMat);
  hoseMesh.castShadow = true;
  const hornMesh = new THREE.Mesh(hornGeo, rubberHoseMat);
  hornMesh.position.set(-0.03, -0.315, 0.215);
  hornMesh.castShadow = true;

  const sprayConeMesh = new THREE.Mesh(sprayConeGeo, sprayMistMat);
  sprayConeMesh.name = 'DryChemicalDischargeCone';
  sprayConeMesh.position.set(-0.03, -0.35, 0.53);
  sprayConeMesh.userData.ignoreCollider = true;
  sprayConeMesh.renderOrder = 4;

  hoseAimPivot.add(hoseMesh, hornMesh, sprayConeMesh);

  tagInteractivePart(hoseAimPivot, {
    partId: 'extinguisher_epdm_hose_and_horn',
    label: '[A] Reinforced EPDM Discharge Hose & Horn',
    roleSummary: 'Step 2 of P.A.S.S. — directs dry-chemical stream at the base of flames (not the smoke).',
    materialSpec: 'Braided EPDM synthetic rubber hose + flared antistatic HD polyethylene nozzle',
    loadOrRatingSpec: '3.5–6.0 m effective discharge range · aim low at fuel source base',
    proceduralGeometryNote: 'Swept along a 3D Catmull-Rom spline using Parallel-Transport (Bishop) frames for twist-free rubber curvature.',
    realWorldMechanismNote: 'Always grip near the nozzle tip (never middle of slack hose) so 195 PSI reaction thrust cannot whip the hose out of aim.',
    trainingReminder: TRAINING_DISCLAIMER,
    joint: {
      jointId: 'extinguisher_hose_aim_pitch',
      kind: 'hinge',
      axis: [-1, 0, 0],
      pivotLocal: [0, 0.606, 0.032],
      minLimit: 0,
      maxLimit: 1.05,
      currentValue: hoseAim01 * 1.05,
      recipeParamKey: 'hoseAim01',
      dispatchActionId: 'emg_pass_aim_hose',
      actionLabel: 'A · Aim Hose at Base of Fire',
    },
  });
  tier2.add(hoseAimPivot);
  sweepPivot.add(tier2);

  const applyJointTransforms = () => {
    safetyPinPivot.position.x = 0.015 + animPin * 0.075;
    hoseAimPivot.rotation.x = -animAim * 1.05;
    const effectiveSqueeze = animPin > 0.6 ? animSqueeze : Math.min(animSqueeze, 0.08);
    squeezeLeverPivot.rotation.x = -effectiveSqueeze * 0.31;
    valveStemMesh.position.y = 0.59 - effectiveSqueeze * 0.014;
    sweepPivot.rotation.y = animSweepRad;
    const discharging = animPin > 0.6 && effectiveSqueeze > 0.35 && pressurePsi >= 120;
    sprayConeMesh.visible = discharging;
    sprayConeMesh.scale.setScalar(0.75 + effectiveSqueeze * 0.35);
  };
  applyJointTransforms();

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'extinguisher_carry_lever_grip_r',
      role: 'hand_grip_r',
      occupant: 'rider',
      position: [0, 0.61, -0.07],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'extinguisher_nozzle_aim_grip_l',
      role: 'hand_grip_l',
      occupant: 'rider',
      position: [-0.035, 0.38, 0.22],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'extinguisher_gauge_sightline',
      role: 'look_target',
      position: [0.028, 0.608, 0.025],
      rotationEuler: [0, 0, 0],
    },
  ];

  const interactiveBridge: AssetInteractiveBridge = {
    getState: (): EmergencyKitOverlaySnapshot => {
      const discharging = pinPulled01 > 0.6 && leverSqueeze01 > 0.35;
      const stepIdx =
        pinPulled01 <= 0.6
          ? 0
          : hoseAim01 <= 0.5
            ? 1
            : leverSqueeze01 <= 0.35
              ? 2
              : 3;
      return {
        kind: 'emergency_kit',
        toolKind: 'extinguisher',
        title: 'Cutaway Fire Extinguisher (P.A.S.S.)',
        subtitle: '10-lb ABC Stored-Pressure Siphon & Valve Cutaway',
        readoutPrimary: discharging
          ? `DISCHARGING · ${Math.round(pressurePsi)} PSI`
          : pinPulled01 > 0.6
            ? `ARMED (PIN OUT) · ${Math.round(pressurePsi)} PSI`
            : `PIN LOCKED · ${Math.round(pressurePsi)} PSI`,
        readoutSecondary:
          pressurePsi >= 175 && pressurePsi <= 215
            ? 'Gauge in Operable Green Zone (195 PSI Nominal)'
            : 'Gauge Outside Green Zone — Inspection Alert!',
        statusLabel: discharging ? 'SWEEPING' : pinPulled01 > 0.6 ? 'ARMED' : 'SAFE / PIN IN',
        currentStepIndex: stepIdx,
        steps: [
          {
            id: 'pass_p',
            label: 'P — Pull Safety Cotter Pin',
            detail: 'Break nylon tamper seal and pull ring straight out without squeezing top lever.',
            completed: pinPulled01 > 0.6,
          },
          {
            id: 'pass_a',
            label: 'A — Aim Nozzle Low at Base of Fire',
            detail: 'Grip forward nozzle horn (not middle of hose) and aim at fuel source.',
            completed: hoseAim01 > 0.5,
          },
          {
            id: 'pass_s1',
            label: 'S — Squeeze Operating Lever',
            detail: 'Depress upper lever so 195 PSI nitrogen drives dry-chemical up brass siphon tube.',
            completed: pinPulled01 > 0.6 && leverSqueeze01 > 0.35,
          },
          {
            id: 'pass_s2',
            label: 'S — Sweep Side to Side Across Fuel Base',
            detail: 'Sweep 15–30° horizontally from 2.5–3 m back while keeping clear exit behind you.',
            completed: autoSweepActive || Math.abs(sweepAngleDeg) >= 12,
          },
        ],
        actions: [
          {
            id: 'emg_pass_pull_pin',
            label: pinPulled01 > 0.6 ? 'Insert Pin' : 'P · Pull Pin',
            active: pinPulled01 > 0.6,
            accent: 'amber',
          },
          {
            id: 'emg_pass_aim_hose',
            label: hoseAim01 > 0.5 ? 'Stow Hose' : 'A · Aim Hose',
            active: hoseAim01 > 0.5,
            accent: 'sky',
          },
          {
            id: 'emg_pass_squeeze_lever',
            label: leverSqueeze01 > 0.35 ? 'Release Lever' : 'S · Squeeze',
            active: leverSqueeze01 > 0.35 && pinPulled01 > 0.6,
            accent: 'rose',
          },
          {
            id: 'emg_pass_toggle_sweep',
            label: autoSweepActive ? 'Stop Sweep' : 'S · Sweep Cone',
            active: autoSweepActive,
            accent: 'emerald',
          },
        ],
        trainingDisclaimer: TRAINING_DISCLAIMER,
        lastEvent,
      };
    },
    dispatchAction: (action: string) => {
      if (action === 'emg_pass_pull_pin') {
        pinPulled01 = pinPulled01 > 0.6 ? 0 : 1;
        if (pinPulled01 < 0.5) {
          leverSqueeze01 = 0;
          autoSweepActive = false;
        }
        lastEvent =
          pinPulled01 > 0.6
            ? 'P — Safety pin pulled clear of clevis; operating lever unlocked.'
            : 'Safety pin re-inserted; valve mechanically locked.';
        return { toast: lastEvent };
      }
      if (action === 'emg_pass_aim_hose') {
        hoseAim01 = hoseAim01 > 0.5 ? 0.15 : 0.92;
        lastEvent =
          hoseAim01 > 0.5
            ? 'A — EPDM hose aimed forward toward base of fuel source.'
            : 'Hose lowered to stowed carry posture.';
        return { toast: lastEvent };
      }
      if (action === 'emg_pass_squeeze_lever') {
        if (pinPulled01 <= 0.6) {
          lastEvent = 'Safety interlock: Pull the safety pin [P] first before squeezing the lever!';
          return { toast: lastEvent };
        }
        leverSqueeze01 = leverSqueeze01 > 0.35 ? 0 : 1;
        if (leverSqueeze01 > 0.35 && hoseAim01 < 0.5) hoseAim01 = 0.88;
        lastEvent =
          leverSqueeze01 > 0.35
            ? 'S — Valve stem depressed; 195 PSI nitrogen forcing dry-chemical up internal siphon tube!'
            : 'Operating lever released — valve closed.';
        return { toast: lastEvent };
      }
      if (action === 'emg_pass_toggle_sweep') {
        if (pinPulled01 <= 0.6) pinPulled01 = 1;
        if (hoseAim01 < 0.6) hoseAim01 = 0.92;
        if (leverSqueeze01 < 0.5) leverSqueeze01 = 1;
        autoSweepActive = !autoSweepActive;
        if (!autoSweepActive) sweepAngleDeg = 0;
        else sweepAngleDeg = 18;
        lastEvent = autoSweepActive
          ? 'S — Sweeping dry-chemical fan side-to-side across base of fire.'
          : 'Side-to-side sweep paused.';
        return { toast: lastEvent };
      }
    },
  };

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt: number, elapsed: number, explodeM: number) => {
      const k = 1 - Math.exp(-10 * Math.min(dt, 0.05));
      animPin = THREE.MathUtils.lerp(animPin, pinPulled01, k);
      animAim = THREE.MathUtils.lerp(animAim, hoseAim01, k);
      animSqueeze = THREE.MathUtils.lerp(animSqueeze, leverSqueeze01, k);
      const targetSweep = autoSweepActive
        ? Math.sin(elapsed * 2.6) * THREE.MathUtils.degToRad(22)
        : THREE.MathUtils.degToRad(sweepAngleDeg);
      animSweepRad = THREE.MathUtils.lerp(animSweepRad, targetSweep, k);
      applyJointTransforms();

      tier1.position.x = explodeM * 0.65;
      tier2.position.y = explodeM * 0.9;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

// ============================================================================
// 3. TRAUMA & AUTO-INJECTOR TRAINER KIT (`emg_trauma_autoinjector_kit`)
// ============================================================================
export function buildTraumaAutoInjectorKitAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'TraumaAutoInjectorTrainerKit_AssetRoot';
  const disposables: Array<{ dispose: () => void }> = [];

  const gp = recipe.geometryParams;
  let strapCinch01 = THREE.MathUtils.clamp(gp.strapCinch01 ?? 0.5, 0, 1);
  let windlassTurns01 = THREE.MathUtils.clamp(gp.windlassTurns01 ?? 0.35, 0, 1);
  let clipLocked01 = THREE.MathUtils.clamp(gp.clipLocked01 ?? 0, 0, 1);
  let safetyCapOff01 = THREE.MathUtils.clamp(gp.safetyCapOff01 ?? 0, 0, 1);
  let tipPressed01 = THREE.MathUtils.clamp(gp.tipPressed01 ?? 0, 0, 1);

  let animCinch = strapCinch01;
  let animWindlass = windlassTurns01;
  let animClip = clipLocked01;
  let animCap = safetyCapOff01;
  let animTip = tipPressed01;
  let lastEvent = 'Trauma & Auto-Injector Trainer ready — click windlass rod, blue safety cap, or orange thigh shroud.';

  const trayMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1e2530'),
    roughness: 0.62,
    metalness: 0.22,
  });
  const limbPhantomMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#94a3b8'),
    roughness: 0.72,
    metalness: 0.08,
  });
  const nylonStrapMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#111827'),
    roughness: 0.86,
    metalness: 0.03,
  });
  const redTabMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#dc2626'),
    roughness: 0.45,
    metalness: 0.1,
  });
  const anodizedRodMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(recipe.materialParams.accentColor || '#cbd5e1'),
    roughness: 0.20,
    metalness: 0.92,
    clearcoat: 0.35,
  });
  const timeStrapMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f8fafc'),
    roughness: 0.74,
    metalness: 0.02,
  });
  const clearBarrelMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e0f2fe'),
    roughness: 0.08,
    metalness: 0.04,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.34 : 0.9,
    depthWrite: false,
    clearcoat: 1.0,
  });
  const blueCapMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2563eb'),
    roughness: 0.30,
    metalness: 0.12,
  });
  const orangeTipMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ea580c'),
    roughness: 0.28,
    metalness: 0.1,
  });
  const trainerLabelTex = createAutoInjectorTrainerLabelTexture();
  const trainerLabelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: trainerLabelTex,
    roughness: 0.32,
    metalness: 0.04,
  });

  disposables.push(
    trayMat,
    limbPhantomMat,
    nylonStrapMat,
    redTabMat,
    anodizedRodMat,
    timeStrapMat,
    clearBarrelMat,
    blueCapMat,
    orangeTipMat,
    trainerLabelTex,
    trainerLabelMat,
  );

  // Tier 0: Grounded Medical Trainer Presentation Base & Limb-Cuff Cylinder Phantom
  const tier0 = new THREE.Group();
  tier0.name = 'Tier0_TrainerBaseAndLimbPhantom';

  const baseShape = createRoundedRectShapeCCW(0.54, 0.34, 0.028);
  const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.005,
    bevelThickness: 0.005,
  });
  baseGeo.rotateX(-Math.PI / 2);
  baseGeo.computeVertexNormals();

  const limbGeo = new THREE.CylinderGeometry(0.056, 0.062, 0.24, 26);
  limbGeo.rotateZ(Math.PI / 2);
  const cradlePostGeo = new THREE.BoxGeometry(0.024, 0.075, 0.09);
  disposables.push(baseGeo, limbGeo, cradlePostGeo);

  const baseMesh = new THREE.Mesh(baseGeo, trayMat);
  baseMesh.position.set(0, 0.005, 0);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  tier0.add(baseMesh);

  const limbX = -0.13;
  const limbY = 0.115;
  for (const sx of [-0.095, 0.095]) {
    const post = new THREE.Mesh(cradlePostGeo, trayMat);
    post.position.set(limbX + sx, 0.068, 0);
    tier0.add(post);
  }
  const limbMesh = new THREE.Mesh(limbGeo, limbPhantomMat);
  limbMesh.name = 'TrainingLimbPhantom';
  limbMesh.position.set(limbX, limbY, 0);
  limbMesh.castShadow = true;
  tagInteractivePart(limbMesh, {
    partId: 'trauma_limb_compression_phantom',
    label: 'Proximal Limb Compression Phantom',
    roleSummary: '11.8 cm diameter limb trainer cylinder demonstrating circumferential strap occlusion.',
    materialSpec: 'Silicone-durometer training core over rigid ABS mandrel',
    loadOrRatingSpec: 'Place tourniquet 5–8 cm (2–3 in) proximal to wound — never directly over a joint',
    proceduralGeometryNote: 'Horizontal cylinder elevated on dual cradle stanchions so the 360° tourniquet band wraps cleanly around it.',
    realWorldMechanismNote: 'High-and-tight or 5–8 cm above a life-threatening extremity bleed compresses the artery against underlying bone.',
    trainingReminder: TRAINING_DISCLAIMER,
  });
  tier0.add(limbMesh);
  root.add(tier0);

  // Tier 1: Articulated Windlass Tourniquet (`CinchStrapGroup`, `WindlassRodPivot`, `RetentionClipPivot`)
  const tier1 = new THREE.Group();
  tier1.name = 'Tier1_ArticulatedWindlassTourniquet';

  const cinchStrapGroup = new THREE.Group();
  cinchStrapGroup.name = 'CinchStrapGroup';
  cinchStrapGroup.position.set(limbX, limbY, 0);

  const bandGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.038, 28, 1, true);
  bandGeo.rotateZ(Math.PI / 2);
  const buckleGeo = new THREE.BoxGeometry(0.044, 0.016, 0.028);
  const redTipGeo = new THREE.BoxGeometry(0.034, 0.006, 0.075);
  disposables.push(bandGeo, buckleGeo, redTipGeo);

  const bandMesh = new THREE.Mesh(bandGeo, nylonStrapMat);
  const buckleMesh = new THREE.Mesh(buckleGeo, anodizedRodMat);
  buckleMesh.position.set(0, 0.046, 0.048);
  const redTipMesh = new THREE.Mesh(redTipGeo, redTabMat);
  redTipMesh.position.set(0, 0.018, 0.088);
  redTipMesh.rotation.x = 0.65;
  cinchStrapGroup.add(bandMesh, buckleMesh, redTipMesh);

  tagInteractivePart(cinchStrapGroup, {
    partId: 'tourniquet_circumferential_cinch_strap',
    label: 'Self-Adhering Circumferential Cinch Strap & Red Tip',
    roleSummary: 'Step 1 — removes all slack through the routing buckle before twisting the windlass.',
    materialSpec: '38 mm mil-spec ballistic nylon webbing + inner free-moving tension band + red elliptical tab',
    loadOrRatingSpec: 'Remove slack tightly (< 3 fingers fit under band) so <= 3 windlass turns achieve occlusion',
    proceduralGeometryNote: 'Concentric cylindrical cuff scaling radially with strapCinch01 so tightening visibly hugs the limb phantom.',
    realWorldMechanismNote: 'Removing slack during the initial pull is the #1 key to effective tourniquet placement—loose straps run out of windlass travel.',
    trainingReminder: TRAINING_DISCLAIMER,
    joint: {
      jointId: 'tourniquet_strap_cinch',
      kind: 'slide',
      axis: [0, -1, 0],
      pivotLocal: [limbX, limbY, 0],
      minLimit: 0,
      maxLimit: 1,
      currentValue: strapCinch01,
      recipeParamKey: 'strapCinch01',
      dispatchActionId: 'emg_trauma_cinch_strap',
      actionLabel: '1 · Pull & Cinch Slack Tight',
    },
  });
  tier1.add(cinchStrapGroup);

  // Windlass Rod Pivot (rotates 0°..540° around local Y)
  const windlassRodPivot = new THREE.Group();
  windlassRodPivot.name = 'WindlassRodPivot';
  windlassRodPivot.position.set(limbX, limbY + 0.072, 0);

  const rodPts = [
    new THREE.Vector2(0.001, -0.072),
    new THREE.Vector2(0.007, -0.068),
    new THREE.Vector2(0.0075, -0.02),
    new THREE.Vector2(0.006, 0),
    new THREE.Vector2(0.0075, 0.02),
    new THREE.Vector2(0.007, 0.068),
    new THREE.Vector2(0.001, 0.072),
  ];
  const rodGeo = new THREE.LatheGeometry(rodPts, 18);
  rodGeo.rotateX(Math.PI / 2);
  rodGeo.computeVertexNormals();
  disposables.push(rodGeo);

  const rodMesh = new THREE.Mesh(rodGeo, anodizedRodMat);
  rodMesh.castShadow = true;
  windlassRodPivot.add(rodMesh);

  tagInteractivePart(windlassRodPivot, {
    partId: 'tourniquet_aluminum_windlass_rod',
    label: 'Knurled 6061-T6 Aluminum Windlass Torque Rod',
    roleSummary: 'Step 2 — twists inner tension ribbon to multiply circumferential arterial compression.',
    materialSpec: 'CNC-lathed 6061-T6 anodized aluminum rod · knurled grip ends',
    loadOrRatingSpec: '0°–540° (1.5 turns) · ~300+ mmHg limb occlusion pressure',
    proceduralGeometryNote: 'Revolved via LatheGeometry with center tension-slot waist and mounted on WindlassRodPivot for multi-turn Y-axis twist.',
    realWorldMechanismNote: 'Twist until bright-red bleeding stops and distal pulse disappears, then immediately capture one end inside the C-clip so it cannot unwind.',
    trainingReminder: TRAINING_DISCLAIMER,
    joint: {
      jointId: 'tourniquet_windlass_twist',
      kind: 'twist',
      axis: [0, 1, 0],
      pivotLocal: [limbX, limbY + 0.072, 0],
      minLimit: 0,
      maxLimit: Math.PI * 3,
      currentValue: windlassTurns01 * Math.PI * 3,
      recipeParamKey: 'windlassTurns01',
      dispatchActionId: 'emg_trauma_twist_windlass',
      actionLabel: '2 · Twist Windlass Rod',
    },
  });
  tier1.add(windlassRodPivot);

  // Windlass Retention C-Clip & TIME: Velcro Strap
  const retentionClipPivot = new THREE.Group();
  retentionClipPivot.name = 'RetentionClipPivot';
  retentionClipPivot.position.set(limbX - 0.018, limbY + 0.068, -0.048);

  const clipWingGeo = new THREE.BoxGeometry(0.036, 0.024, 0.016);
  const timeVelcroGeo = new THREE.BoxGeometry(0.048, 0.004, 0.024);
  disposables.push(clipWingGeo, timeVelcroGeo);

  const clipWingMesh = new THREE.Mesh(clipWingGeo, nylonStrapMat);
  clipWingMesh.position.set(0.018, 0, 0);
  const timeVelcroMesh = new THREE.Mesh(timeVelcroGeo, timeStrapMat);
  timeVelcroMesh.position.set(0.022, 0.014, 0);
  retentionClipPivot.add(clipWingMesh, timeVelcroMesh);

  tagInteractivePart(retentionClipPivot, {
    partId: 'tourniquet_retention_clip_time_strap',
    label: 'Windlass Retention C-Clip & "TIME:" Security Strap',
    roleSummary: 'Step 3 — locks windlass rod against unwinding during patient transport and records application time.',
    materialSpec: 'Glass-filled nylon C-hooks + write-on white hook-and-loop TIME tab',
    loadOrRatingSpec: 'Positive mechanical rod capture · write exact 24-hr application timestamp',
    proceduralGeometryNote: 'Hinged retention strap pivoting closed across the C-clip horns once windlass rotation aligns.',
    realWorldMechanismNote: 'Emergency surgical teams rely on the written TIME stamp on the white strap to manage limb ischemia duration safely.',
    trainingReminder: TRAINING_DISCLAIMER,
    joint: {
      jointId: 'tourniquet_clip_lock_latch',
      kind: 'latch',
      axis: [0, 0, -1],
      pivotLocal: [limbX - 0.018, limbY + 0.068, -0.048],
      minLimit: 0,
      maxLimit: 1.1,
      currentValue: clipLocked01 * 1.1,
      recipeParamKey: 'clipLocked01',
      dispatchActionId: 'emg_trauma_lock_clip',
      actionLabel: '3 · Lock C-Clip & Record TIME',
    },
  });
  tier1.add(retentionClipPivot);
  root.add(tier1);

  // Tier 2: Spring-Mechanism Auto-Injector Cutaway Trainer (`TRAINER — NO NEEDLE`)
  const tier2 = new THREE.Group();
  tier2.name = 'Tier2_CutawayAutoInjectorTrainer';
  const injX = 0.145;
  const injBaseY = 0.055;

  // Angled 90-degree outer-thigh trainer stand cradle
  const standGeo = new THREE.BoxGeometry(0.11, 0.028, 0.14);
  disposables.push(standGeo);
  const standMesh = new THREE.Mesh(standGeo, trayMat);
  standMesh.position.set(injX, 0.042, 0);
  tier2.add(standMesh);

  const autoInjectorGroup = new THREE.Group();
  autoInjectorGroup.name = 'AutoInjectorCutawayGroup';
  autoInjectorGroup.position.set(injX, injBaseY + 0.105, 0);

  // Cutaway clear polycarbonate barrel + rear label wrap (`TRAINER — NO NEEDLE`)
  const barrelGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.145, 24, 1, false, 0.45, Math.PI * 1.45);
  const barrelLabelGeo = new THREE.CylinderGeometry(0.0184, 0.0184, 0.115, 20, 1, true, Math.PI * 0.72, Math.PI * 0.95);
  const plungerGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.046, 16);
  disposables.push(barrelGeo, barrelLabelGeo, plungerGeo);

  const barrelMesh = new THREE.Mesh(barrelGeo, clearBarrelMat);
  barrelMesh.renderOrder = 3;
  const barrelLabelMesh = new THREE.Mesh(barrelLabelGeo, trainerLabelMat);
  const plungerMesh = new THREE.Mesh(plungerGeo, anodizedRodMat);
  plungerMesh.name = 'AutoInjectorPlungerCarriage';
  autoInjectorGroup.add(barrelMesh, barrelLabelMesh, plungerMesh);

  // Internal Helical Drive Spring (Bishop tube helix!)
  const helixPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 48; i++) {
    const t = i / 48;
    const ang = t * Math.PI * 2 * 6.5;
    helixPts.push(new THREE.Vector3(Math.cos(ang) * 0.0105, 0.01 + t * 0.055, Math.sin(ang) * 0.0105));
  }
  const driveSpringGeo = buildBishopTubeGeometry(new THREE.CatmullRomCurve3(helixPts), 48, 7, () => 0.0019);
  disposables.push(driveSpringGeo);
  const driveSpringMesh = new THREE.Mesh(driveSpringGeo, anodizedRodMat);
  driveSpringMesh.name = 'HelicalDriveSpringMesh';
  tagInteractivePart(driveSpringMesh, {
    partId: 'autoinjector_helical_drive_spring',
    label: 'Cutaway Helical Compression Drive Spring (Trainer)',
    roleSummary: 'Stored-energy mechanical spring collet visible through the optical cutaway barrel.',
    materialSpec: '17-7 PH stainless music wire + clear polycarbonate cutaway window',
    loadOrRatingSpec: 'TRAINER DEVICE — NO NEEDLE · simulates latch click & 3–10 sec hold timing',
    proceduralGeometryNote: '6.5-turn 3D helix swept with Parallel-Transport Bishop frames and scaled axially during actuation.',
    realWorldMechanismNote: 'Pulling the top blue safety pin unlocks the collet fingers; pressing the orange shroud at 90° against the outer mid-thigh trips the sear and releases the spring.',
    trainingReminder: TRAINING_DISCLAIMER,
  });
  autoInjectorGroup.add(driveSpringMesh);

  // Top Blue Safety Release Cap (`BlueSafetyCapPivot`)
  const blueSafetyCapPivot = new THREE.Group();
  blueSafetyCapPivot.name = 'BlueSafetyCapPivot';
  blueSafetyCapPivot.position.set(0, 0.078, 0);

  const blueCapGeo = new THREE.CylinderGeometry(0.0205, 0.019, 0.028, 20);
  const safetyPinTailGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.032, 10);
  disposables.push(blueCapGeo, safetyPinTailGeo);
  const blueCapMesh = new THREE.Mesh(blueCapGeo, blueCapMat);
  const safetyTailMesh = new THREE.Mesh(safetyPinTailGeo, blueCapMat);
  safetyTailMesh.position.y = -0.022;
  blueSafetyCapPivot.add(blueCapMesh, safetyTailMesh);

  tagInteractivePart(blueSafetyCapPivot, {
    partId: 'autoinjector_blue_safety_release',
    label: 'Blue Top Safety Release Cap ("Blue to the Sky")',
    roleSummary: 'Internal collet blocker preventing premature trigger release in pocket or kit.',
    materialSpec: 'Medical-grade blue polypropylene cap + central locking pin',
    loadOrRatingSpec: '48 mm upward axial pull · form fist around barrel before pulling straight off',
    proceduralGeometryNote: 'Coaxial cap + internal blocker pin translating along +Y on BlueSafetyCapPivot.',
    realWorldMechanismNote: 'Mnemonic: "Blue to the Sky, Orange to the Thigh" — never put a thumb over either end of an auto-injector.',
    trainingReminder: TRAINING_DISCLAIMER,
    joint: {
      jointId: 'autoinjector_blue_cap_slide',
      kind: 'slide',
      axis: [0, 1, 0],
      pivotLocal: [0, 0.078, 0],
      minLimit: 0,
      maxLimit: 0.048,
      currentValue: safetyCapOff01 * 0.048,
      recipeParamKey: 'safetyCapOff01',
      dispatchActionId: 'emg_trauma_pull_cap',
      actionLabel: 'Pull / Reset Blue Safety Cap',
    },
  });
  autoInjectorGroup.add(blueSafetyCapPivot);

  // Bottom Orange Safety Shroud (`OrangeTipShroudPivot`)
  const orangeTipShroudPivot = new THREE.Group();
  orangeTipShroudPivot.name = 'OrangeTipShroudPivot';
  orangeTipShroudPivot.position.set(0, -0.082, 0);

  const orangeTipGeo = new THREE.CylinderGeometry(0.0165, 0.0155, 0.036, 20);
  disposables.push(orangeTipGeo);
  const orangeTipMesh = new THREE.Mesh(orangeTipGeo, orangeTipMat);
  orangeTipShroudPivot.add(orangeTipMesh);

  tagInteractivePart(orangeTipShroudPivot, {
    partId: 'autoinjector_orange_thigh_shroud',
    label: '90° Orange Trigger & Post-Use Safety Shroud',
    roleSummary: 'Spring-actuated outer-thigh contact trigger & automatic telescopic shield.',
    materialSpec: 'High-visibility safety-orange acetal copolymer shroud (TRAINER — NO NEEDLE)',
    loadOrRatingSpec: '90° perpendicular angle to anterolateral (outer mid) thigh · hold 3–10 sec after click',
    proceduralGeometryNote: 'Translates along +Y on contact compression (when blue cap is removed) while releasing the internal plunger carriage.',
    realWorldMechanismNote: 'Pressing firmly at 90° against the outer mid-thigh (even through clothing if necessary, avoiding seams/pockets) clicks the collet release.',
    trainingReminder: TRAINING_DISCLAIMER,
    joint: {
      jointId: 'autoinjector_orange_shroud_press',
      kind: 'spring',
      axis: [0, 1, 0],
      pivotLocal: [0, -0.082, 0],
      minLimit: 0,
      maxLimit: 0.016,
      currentValue: tipPressed01 * 0.016,
      recipeParamKey: 'tipPressed01',
      dispatchActionId: 'emg_trauma_press_thigh',
      actionLabel: 'Press Orange Tip (90° Click Sim)',
    },
  });
  autoInjectorGroup.add(orangeTipShroudPivot);
  tier2.add(autoInjectorGroup);
  root.add(tier2);

  const applyJointTransforms = () => {
    const radialScale = 1.0 - animCinch * 0.09;
    bandMesh.scale.set(1, radialScale, radialScale);
    windlassRodPivot.rotation.y = animWindlass * Math.PI * 3;
    retentionClipPivot.rotation.z = -animClip * 1.1;

    blueSafetyCapPivot.position.y = 0.078 + animCap * 0.048;
    const effectiveFire = animCap > 0.6 ? animTip : 0;
    orangeTipShroudPivot.position.y = -0.082 + effectiveFire * 0.014;
    plungerMesh.position.y = 0.012 - effectiveFire * 0.042;
    driveSpringMesh.scale.y = 1.0 + effectiveFire * 0.52;
  };
  applyJointTransforms();

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'tourniquet_windlass_grip_l',
      role: 'hand_grip_l',
      occupant: 'rider',
      position: [limbX, limbY + 0.08, 0.04],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'autoinjector_fist_grip_r',
      role: 'hand_grip_r',
      occupant: 'rider',
      position: [injX, injBaseY + 0.105, 0.02],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'trauma_kit_sightline',
      role: 'look_target',
      position: [0, 0.14, 0],
      rotationEuler: [0, 0, 0],
    },
  ];

  const interactiveBridge: AssetInteractiveBridge = {
    getState: (): EmergencyKitOverlaySnapshot => {
      const tqDone = strapCinch01 > 0.7 && windlassTurns01 > 0.6 && clipLocked01 > 0.6;
      const injDone = safetyCapOff01 > 0.6 && tipPressed01 > 0.6;
      const stepIdx = !tqDone ? (strapCinch01 <= 0.7 ? 0 : 1) : !injDone ? (safetyCapOff01 <= 0.6 ? 2 : 3) : 3;
      return {
        kind: 'emergency_kit',
        toolKind: 'trauma',
        title: 'Trauma & Auto-Injector Trainer Kit',
        subtitle: 'Windlass Limb Tourniquet + Cutaway No-Needle Auto-Injector',
        readoutPrimary: `WINDLASS ${Math.round(windlassTurns01 * 540)}° · ${clipLocked01 > 0.6 ? 'CLIP LOCKED' : 'UNLOCKED'}`,
        readoutSecondary:
          safetyCapOff01 > 0.6
            ? tipPressed01 > 0.6
              ? 'AUTO-INJECTOR CLICKED · HOLD 3–10 SEC @ 90° OUTER THIGH'
              : 'BLUE CAP OFF — READY FOR 90° OUTER-THIGH PRESS'
            : 'BLUE SAFETY CAP IN PLACE (TRAINER — NO NEEDLE)',
        statusLabel: tqDone && injDone ? 'BOTH COMPLETE' : tqDone ? 'TQ LOCKED' : 'TRAINING',
        currentStepIndex: stepIdx,
        steps: [
          {
            id: 'tq_cinch',
            label: '1. Tourniquet: Pull & Cinch Slack Tight',
            detail: 'Place 5–8 cm above bleed (never over a joint) and pull strap tight.',
            completed: strapCinch01 > 0.7,
          },
          {
            id: 'tq_windlass_lock',
            label: '2. Twist Windlass Rod & Lock C-Clip + TIME',
            detail: 'Twist rod until bleeding stops, hook into C-clip, and write TIME.',
            completed: windlassTurns01 > 0.6 && clipLocked01 > 0.6,
          },
          {
            id: 'inj_blue_cap',
            label: '3. Auto-Injector: Fist Grip & Pull Blue Cap',
            detail: '"Blue to the Sky" — keep fingers/thumbs clear of both ends.',
            completed: safetyCapOff01 > 0.6,
          },
          {
            id: 'inj_orange_thigh',
            label: '4. Press Orange Tip 90° to Outer Mid-Thigh',
            detail: '"Orange to the Thigh" — press until click and hold 3–10 seconds.',
            completed: safetyCapOff01 > 0.6 && tipPressed01 > 0.6,
          },
        ],
        actions: [
          {
            id: 'emg_trauma_cinch_strap',
            label: strapCinch01 > 0.7 ? 'Loosen Strap' : '1 · Cinch Strap',
            active: strapCinch01 > 0.7,
            accent: 'sky',
          },
          {
            id: 'emg_trauma_twist_windlass',
            label: windlassTurns01 > 0.6 ? 'Unwind Rod' : '2 · Twist Rod',
            active: windlassTurns01 > 0.6,
            accent: 'amber',
          },
          {
            id: 'emg_trauma_lock_clip',
            label: clipLocked01 > 0.6 ? 'Unlock C-Clip' : 'Lock C-Clip',
            active: clipLocked01 > 0.6,
            accent: 'emerald',
          },
          {
            id: 'emg_trauma_pull_cap',
            label: safetyCapOff01 > 0.6 ? 'Reset Blue Cap' : '3 · Pull Blue Cap',
            active: safetyCapOff01 > 0.6,
            accent: 'sky',
          },
          {
            id: 'emg_trauma_press_thigh',
            label: tipPressed01 > 0.6 ? 'Reset Plunger' : '4 · 90° Click Sim',
            active: tipPressed01 > 0.6 && safetyCapOff01 > 0.6,
            accent: 'rose',
          },
        ],
        trainingDisclaimer: TRAINING_DISCLAIMER,
        lastEvent,
      };
    },
    dispatchAction: (action: string) => {
      if (action === 'emg_trauma_cinch_strap') {
        strapCinch01 = strapCinch01 > 0.7 ? 0.25 : 1;
        lastEvent =
          strapCinch01 > 0.7
            ? 'Circumferential strap cinched tight around limb phantom — slack removed.'
            : 'Tourniquet strap loosened.';
        return { toast: lastEvent };
      }
      if (action === 'emg_trauma_twist_windlass') {
        if (strapCinch01 < 0.7) strapCinch01 = 1;
        windlassTurns01 = windlassTurns01 > 0.6 ? 0 : 1;
        if (windlassTurns01 < 0.5) clipLocked01 = 0;
        lastEvent =
          windlassTurns01 > 0.6
            ? 'Windlass rod twisted 540° (1.5 turns) — lock into retention C-clip next!'
            : 'Windlass rod unwound.';
        return { toast: lastEvent };
      }
      if (action === 'emg_trauma_lock_clip') {
        if (strapCinch01 < 0.7) strapCinch01 = 1;
        if (windlassTurns01 < 0.6) windlassTurns01 = 1;
        clipLocked01 = clipLocked01 > 0.6 ? 0 : 1;
        lastEvent =
          clipLocked01 > 0.6
            ? 'Windlass locked in C-clip and white TIME strap secured.'
            : 'Windlass retention clip opened.';
        return { toast: lastEvent };
      }
      if (action === 'emg_trauma_pull_cap') {
        safetyCapOff01 = safetyCapOff01 > 0.6 ? 0 : 1;
        if (safetyCapOff01 < 0.5) tipPressed01 = 0;
        lastEvent =
          safetyCapOff01 > 0.6
            ? 'Blue safety release pulled straight off ("Blue to the Sky").'
            : 'Auto-injector trainer reset with blue safety cap installed.';
        return { toast: lastEvent };
      }
      if (action === 'emg_trauma_press_thigh') {
        if (safetyCapOff01 <= 0.6) {
          lastEvent = 'Safety collet locked: Pull the Blue Safety Cap first before pressing the orange tip!';
          return { toast: lastEvent };
        }
        tipPressed01 = tipPressed01 > 0.6 ? 0 : 1;
        lastEvent =
          tipPressed01 > 0.6
            ? 'CLICK! Helical drive spring released at 90° outer-thigh angle — hold 3–10 seconds.'
            : 'Auto-injector trainer plunger reset.';
        return { toast: lastEvent };
      }
    },
  };

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt: number, _elapsed: number, explodeM: number) => {
      const k = 1 - Math.exp(-10 * Math.min(dt, 0.05));
      animCinch = THREE.MathUtils.lerp(animCinch, strapCinch01, k);
      animWindlass = THREE.MathUtils.lerp(animWindlass, windlassTurns01, k);
      animClip = THREE.MathUtils.lerp(animClip, clipLocked01, k);
      animCap = THREE.MathUtils.lerp(animCap, safetyCapOff01, k);
      animTip = THREE.MathUtils.lerp(animTip, tipPressed01, k);
      applyJointTransforms();

      tier1.position.y = explodeM * 0.75;
      tier2.position.x = explodeM * 0.65;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

// ============================================================================
// 4. VEHICLE ESCAPE MULTI-TOOL (`emg_vehicle_escape_tool`)
// ============================================================================
export function buildVehicleEscapeToolAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'VehicleEscapeMultiTool_AssetRoot';
  const disposables: Array<{ dispose: () => void }> = [];

  const gp = recipe.geometryParams;
  let beltCut01 = THREE.MathUtils.clamp(gp.beltCut01 ?? 0, 0, 1);
  let punchCycle01 = THREE.MathUtils.clamp(gp.punchCycle01 ?? 0, 0, 1);
  const cutawayHousing01 = THREE.MathUtils.clamp(gp.cutawayHousing01 ?? 0.85, 0, 1);

  let animCut = beltCut01;
  let animPunch = punchCycle01;
  let lastEvent = 'Vehicle Escape Multi-Tool ready — click seatbelt cutter, tungsten punch, or glazing samples.';

  const rescueOrangeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(recipe.materialParams.baseColor || '#f97316'),
    roughness: 0.30,
    metalness: 0.08,
    clearcoat: 0.55,
  });
  const rubberGripMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#181c24'),
    roughness: 0.86,
    metalness: 0.04,
  });
  const surgicalSteelMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e2e8f0'),
    roughness: 0.12,
    metalness: 0.96,
  });
  const tungstenCarbideMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#475569'),
    roughness: 0.18,
    metalness: 0.94,
  });
  const webbingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#334155'),
    roughness: 0.78,
    metalness: 0.06,
  });
  const clearCutawayMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e2e8f0'),
    roughness: 0.08,
    metalness: 0.04,
    transmission: isSoftwareGl ? 0 : 0.74,
    transparent: true,
    opacity: isSoftwareGl ? 0.32 : 0.85,
    depthWrite: false,
  });

  let temperedTex = createSafetyGlassSampleTexture('tempered', punchCycle01 > 0.5);
  let laminatedTex = createSafetyGlassSampleTexture('laminated', punchCycle01 > 0.5);
  const temperedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: temperedTex,
    roughness: 0.12,
    metalness: 0.1,
  });
  const laminatedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: laminatedTex,
    roughness: 0.14,
    metalness: 0.1,
  });

  disposables.push(
    rescueOrangeMat,
    rubberGripMat,
    surgicalSteelMat,
    tungstenCarbideMat,
    webbingMat,
    clearCutawayMat,
    temperedTex,
    laminatedTex,
    temperedMat,
    laminatedMat,
  );

  // Tier 0: Grounded Display Stand + Tempered Side-Window vs. Laminated Windshield Glazing Coupons
  const tier0 = new THREE.Group();
  tier0.name = 'Tier0_GlazingComparisonBench';

  const benchGeo = new THREE.BoxGeometry(0.46, 0.026, 0.28);
  const glassPaneGeo = new THREE.BoxGeometry(0.135, 0.135, 0.008);
  disposables.push(benchGeo, glassPaneGeo);

  const benchMesh = new THREE.Mesh(benchGeo, rubberGripMat);
  benchMesh.position.set(0, 0.013, 0);
  benchMesh.castShadow = true;
  benchMesh.receiveShadow = true;
  tier0.add(benchMesh);

  // Tempered Side-Window Coupon (Left Rear)
  const temperedPane = new THREE.Mesh(glassPaneGeo, temperedMat);
  temperedPane.name = 'TemperedSideGlassCoupon';
  temperedPane.position.set(-0.125, 0.095, -0.088);
  temperedPane.castShadow = true;
  tagInteractivePart(temperedPane, {
    partId: 'escape_tempered_side_window_coupon',
    label: 'Tempered Automotive Side-Window Glass Coupon',
    roleSummary: 'YES — Primary escape target! Dices instantly into dull pebbles when corner-struck.',
    materialSpec: '4 mm thermally tempered soda-lime glass (> 69 MPa surface compression / high core tension)',
    loadOrRatingSpec: 'FMVSS 205 / ECE R43 tempered glazing · strike lower corner (not flexible center)',
    proceduralGeometryNote: 'Procedural fracture-crazing CanvasTexture swaps live when the tungsten center-punch fires.',
    realWorldMechanismNote: 'Because a tempered pane stores balanced internal tensile energy, piercing its outer compressive skin by < 1 mm at a rigid corner releases the entire sheet into blunt ~5 mm cubes.',
    trainingReminder: TRAINING_DISCLAIMER,
  });
  tier0.add(temperedPane);

  // Laminated Windshield / Acoustic Glass Coupon (Right Rear)
  const laminatedPane = new THREE.Mesh(glassPaneGeo, laminatedMat);
  laminatedPane.name = 'LaminatedWindshieldCoupon';
  laminatedPane.position.set(0.125, 0.095, -0.088);
  laminatedPane.castShadow = true;
  tagInteractivePart(laminatedPane, {
    partId: 'escape_laminated_windshield_coupon',
    label: 'Laminated PVB Windshield Glass Coupon',
    roleSummary: 'NO — Center-punches will NOT shatter laminated windshields (requires glass saw or tempered side/rear window).',
    materialSpec: '2.1 mm glass + 0.76 mm polyvinyl butyral (PVB) viscoelastic interlayer + 2.1 mm glass',
    loadOrRatingSpec: 'Resists penetration by spring punches & hammers (produces localized spider-star only)',
    proceduralGeometryNote: 'Cross-hatched PVB interlayer CanvasTexture demonstrates localized star-crack retention vs. full tempered dicing.',
    realWorldMechanismNote: 'Check the lower corner etching of your car side windows ("TEMPERED" vs. "LAMINATED") BEFORE an emergency so you know which window a punch will clear!',
    trainingReminder: TRAINING_DISCLAIMER,
  });
  tier0.add(laminatedPane);
  root.add(tier0);

  // Tier 1: High-Visibility Rescue Multi-Tool Handle with TRUE CW `shape.holes` Recessed Seatbelt Hook
  const tier1 = new THREE.Group();
  tier1.name = 'Tier1_RescueHandleAndBeltCutter';

  // Sketch side profile in XY with a true CW finger-safe seatbelt throat opening + lanyard ring hole
  const handleShape = new THREE.Shape();
  handleShape.moveTo(-0.095, 0.045);
  handleShape.lineTo(0.085, 0.045);
  handleShape.quadraticCurveTo(0.105, 0.045, 0.105, 0.068);
  handleShape.lineTo(0.105, 0.115);
  handleShape.quadraticCurveTo(0.105, 0.132, 0.085, 0.132);
  handleShape.lineTo(-0.095, 0.132);
  handleShape.quadraticCurveTo(-0.112, 0.132, -0.112, 0.112);
  handleShape.lineTo(-0.112, 0.065);
  handleShape.quadraticCurveTo(-0.112, 0.045, -0.095, 0.045);

  // True CW recessed seatbelt cutter slot aperture (`shape.holes`) — fingers cannot enter 5.5mm throat!
  handleShape.holes.push(createRectHolePathCW(-0.042, 0.064, 0.056, 0.016));
  // True CW rear lanyard key-ring hole
  handleShape.holes.push(createRectHolePathCW(-0.092, 0.108, 0.016, 0.016));

  const bodyDepth = 0.028;
  const handleGeo = new THREE.ExtrudeGeometry(handleShape, {
    depth: bodyDepth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.004,
    bevelThickness: 0.004,
  });
  handleGeo.translate(0, 0, -bodyDepth * 0.5);
  handleGeo.computeVertexNormals();

  // Recessed 45° surgical 440C stainless steel razor blade nested safely inside the CW slot
  const bladeGeo = new THREE.BoxGeometry(0.024, 0.018, 0.0018);
  const cradleBlockGeo = new THREE.BoxGeometry(0.06, 0.036, 0.044);
  disposables.push(handleGeo, bladeGeo, cradleBlockGeo);

  const toolZ = 0.058;
  const cradleMesh = new THREE.Mesh(cradleBlockGeo, rubberGripMat);
  cradleMesh.position.set(0, 0.036, toolZ);
  tier1.add(cradleMesh);

  const handleMesh = new THREE.Mesh(handleGeo, rescueOrangeMat);
  handleMesh.name = 'RescueToolHandleBody';
  handleMesh.position.set(0, 0.035, toolZ);
  handleMesh.castShadow = true;
  tier1.add(handleMesh);

  const bladeMesh = new THREE.Mesh(bladeGeo, surgicalSteelMat);
  bladeMesh.name = 'Recessed440CSeatbeltBlade';
  bladeMesh.position.set(-0.02, 0.099, toolZ);
  bladeMesh.rotation.z = Math.PI * 0.24; // 43-degree diagonal shearing angle!
  tier1.add(bladeMesh);

  tagInteractivePart(handleMesh, {
    partId: 'escape_recessed_seatbelt_cutter_hook',
    label: 'Finger-Safe Recessed 45° 440C Seatbelt Cutter',
    roleSummary: 'Narrow 16 mm throat guides jammed 47 mm polyester webbing onto a diagonal razor edge while shielding skin.',
    materialSpec: 'Glass-reinforced high-vis nylon body + TiN-honed 440C surgical stainless blade (58 HRC)',
    loadOrRatingSpec: 'Slices 27 kN locked pretensioner seatbelt webbing in a single diagonal pull',
    proceduralGeometryNote: 'Extruded with det = +1 and true clockwise THREE.Path apertures in shape.holes for both the finger-safe cutter throat and lanyard eyelet.',
    realWorldMechanismNote: 'Holding the blade at ~45° to the webbing fibers shears filaments progressively instead of pushing flat against taut belt tension.',
    trainingReminder: TRAINING_DISCLAIMER,
    joint: {
      jointId: 'escape_seatbelt_webbing_slice',
      kind: 'slide',
      axis: [1, 0, 0],
      pivotLocal: [-0.042, 0.099, toolZ],
      minLimit: 0,
      maxLimit: 1,
      currentValue: beltCut01,
      recipeParamKey: 'beltCut01',
      dispatchActionId: 'emg_escape_slice_belt',
      actionLabel: 'Slice / Reset Test Seatbelt Webbing',
    },
  });

  // Test 47mm Polyester Seatbelt Webbing Rig threaded through the throat
  const seatbeltGroup = new THREE.Group();
  seatbeltGroup.name = 'SeatbeltWebbingGroup';
  const strapHalfGeo = new THREE.BoxGeometry(0.004, 0.047, 0.085);
  disposables.push(strapHalfGeo);
  const beltFront = new THREE.Mesh(strapHalfGeo, webbingMat);
  const beltRear = new THREE.Mesh(strapHalfGeo, webbingMat);
  seatbeltGroup.add(beltFront, beltRear);
  tagInteractivePart(seatbeltGroup, {
    partId: 'escape_polyester_seatbelt_webbing',
    label: '47 mm High-Tensile Polyester Seatbelt Webbing',
    roleSummary: 'Test strap demonstrating diagonal progressive filament shearing.',
    materialSpec: '300-thread woven polyester automotive restraint webbing',
    loadOrRatingSpec: '26.7 kN tensile breaking strength · cuts cleanly at 45° shear angle',
    proceduralGeometryNote: 'Split webbing halves separate cleanly across the recessed blade plane when beltCut01 actuates.',
    realWorldMechanismNote: 'Rollover pretensioners can jam a seatbelt latch under body weight; cut diagonally across the shoulder/lap belt away from the neck.',
    trainingReminder: TRAINING_DISCLAIMER,
    joint: {
      jointId: 'escape_seatbelt_webbing_slice_rig',
      kind: 'slide',
      axis: [0, 0, 1],
      pivotLocal: [-0.048, 0.099, toolZ],
      minLimit: 0,
      maxLimit: 0.045,
      currentValue: beltCut01 * 0.045,
      recipeParamKey: 'beltCut01',
      dispatchActionId: 'emg_escape_slice_belt',
      actionLabel: 'Slice / Reset Test Seatbelt Webbing',
    },
  });
  tier1.add(seatbeltGroup);
  root.add(tier1);

  // Tier 2: Cutaway Spring-Loaded 92 HRA Tungsten-Carbide Window Center-Punch
  const tier2 = new THREE.Group();
  tier2.name = 'Tier2_SpringTungstenWindowPunch';

  const punchGroup = new THREE.Group();
  punchGroup.name = 'WindowPunchAssembly';
  punchGroup.position.set(0.112, 0.123, toolZ);

  const shroudArc = Math.PI * 2 - cutawayHousing01 * Math.PI * 0.85;
  const punchShroudGeo = new THREE.CylinderGeometry(0.017, 0.019, 0.068, 22, 1, false, 0.4, shroudArc);
  punchShroudGeo.rotateZ(-Math.PI / 2);
  const windowSleeveGeo = new THREE.CylinderGeometry(0.0175, 0.0175, 0.056, 20);
  windowSleeveGeo.rotateZ(-Math.PI / 2);
  const strikerMassGeo = new THREE.CylinderGeometry(0.0105, 0.0105, 0.026, 16);
  strikerMassGeo.rotateZ(-Math.PI / 2);
  const carbideSpikeGeo = new THREE.ConeGeometry(0.0055, 0.022, 16);
  carbideSpikeGeo.rotateZ(-Math.PI / 2);
  disposables.push(punchShroudGeo, windowSleeveGeo, strikerMassGeo, carbideSpikeGeo);

  const punchShroudMesh = new THREE.Mesh(punchShroudGeo, rubberGripMat);
  const windowSleeveMesh = new THREE.Mesh(windowSleeveGeo, clearCutawayMat);
  windowSleeveMesh.renderOrder = 3;

  const strikerCarrier = new THREE.Group();
  const strikerMesh = new THREE.Mesh(strikerMassGeo, surgicalSteelMat);
  const carbideSpikeMesh = new THREE.Mesh(carbideSpikeGeo, tungstenCarbideMat);
  carbideSpikeMesh.position.set(0.022, 0, 0);
  strikerCarrier.add(strikerMesh, carbideSpikeMesh);

  // Internal heavy striker coil spring (Bishop tube helix along X!)
  const punchHelixPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const ang = t * Math.PI * 2 * 5.5;
    punchHelixPts.push(new THREE.Vector3(-0.032 + t * 0.038, Math.cos(ang) * 0.0085, Math.sin(ang) * 0.0085));
  }
  const punchSpringGeo = buildBishopTubeGeometry(new THREE.CatmullRomCurve3(punchHelixPts), 40, 6, () => 0.0018);
  disposables.push(punchSpringGeo);
  const punchSpringMesh = new THREE.Mesh(punchSpringGeo, surgicalSteelMat);

  punchGroup.add(punchShroudMesh, windowSleeveMesh, strikerCarrier, punchSpringMesh);

  tagInteractivePart(punchGroup, {
    partId: 'escape_tungsten_spring_center_punch',
    label: 'Spring-Loaded 92 HRA Tungsten-Carbide Center Punch',
    roleSummary: 'Zero-swing automatic striker — works underwater or in cramped rollovers without arm swing clearance.',
    materialSpec: 'WC-Co cemented tungsten carbide conical point (92 HRA / ~1600 HV) + hardened steel striker spring',
    loadOrRatingSpec: '~90 N push preload -> instantaneous > 450 MPa point contact stress on tempered glass',
    proceduralGeometryNote: 'Cutaway barrel + Bishop-frame helical striker spring + conical WC spike translating along +X.',
    realWorldMechanismNote: 'Unlike swing hammers (which lose velocity underwater or inside tight cabins), pressing a spring center-punch flat against the corner of a tempered side window cocks and fires automatically.',
    trainingReminder: TRAINING_DISCLAIMER,
    joint: {
      jointId: 'escape_center_punch_striker',
      kind: 'spring',
      axis: [1, 0, 0],
      pivotLocal: [0.112, 0.123, toolZ],
      minLimit: 0,
      maxLimit: 0.022,
      currentValue: punchCycle01 * 0.022,
      recipeParamKey: 'punchCycle01',
      dispatchActionId: 'emg_escape_fire_punch',
      actionLabel: 'Fire / Reset Spring Tungsten Punch',
    },
  });
  tier2.add(punchGroup);
  root.add(tier2);

  const refreshGlassTextures = (crazed: boolean) => {
    const nextTemp = createSafetyGlassSampleTexture('tempered', crazed);
    const nextLam = createSafetyGlassSampleTexture('laminated', crazed);
    temperedMat.map = nextTemp;
    temperedMat.needsUpdate = true;
    laminatedMat.map = nextLam;
    laminatedMat.needsUpdate = true;
    disposables.push(nextTemp, nextLam);
    temperedTex = nextTemp;
    laminatedTex = nextLam;
  };

  const applyJointTransforms = () => {
    const sep = animCut * 0.036;
    beltFront.position.set(-0.052 - animCut * 0.015, 0.099, toolZ + 0.045 + sep);
    beltRear.position.set(-0.052 - animCut * 0.015, 0.099, toolZ - 0.045 - sep);

    strikerCarrier.position.x = 0.014 + animPunch * 0.022;
    punchSpringMesh.scale.x = 1.0 + animPunch * 0.36;
  };
  applyJointTransforms();

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'escape_tool_palm_grip_r',
      role: 'hand_grip_r',
      occupant: 'rider',
      position: [0.0, 0.125, toolZ],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'escape_webbing_hold_grip_l',
      role: 'hand_grip_l',
      occupant: 'rider',
      position: [-0.06, 0.10, toolZ + 0.08],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'escape_glazing_sightline',
      role: 'look_target',
      position: [0, 0.10, 0],
      rotationEuler: [0, 0, 0],
    },
  ];

  const interactiveBridge: AssetInteractiveBridge = {
    getState: (): EmergencyKitOverlaySnapshot => {
      const stepIdx = beltCut01 <= 0.5 ? 0 : punchCycle01 <= 0.5 ? 1 : 2;
      return {
        kind: 'emergency_kit',
        toolKind: 'escape',
        title: 'Vehicle Escape Multi-Tool',
        subtitle: 'Recessed 440C Belt Cutter + 92 HRA Tungsten Punch & Glazing Lab',
        readoutPrimary:
          beltCut01 > 0.5 && punchCycle01 > 0.5
            ? 'BELT SLICED · TEMPERED GLASS DICED'
            : beltCut01 > 0.5
              ? 'SEATBELT SLICED — READY FOR CORNER PUNCH'
              : 'READY · BELT FIRST, THEN WINDOW CORNER',
        readoutSecondary: 'Rule: Cut restraint belt BEFORE breaking tempered side window (never laminated windshield).',
        statusLabel: punchCycle01 > 0.5 ? 'SHATTERED' : beltCut01 > 0.5 ? 'BELT CUT' : 'STANDBY',
        currentStepIndex: stepIdx,
        steps: [
          {
            id: 'escape_belt',
            label: '1. Slice Jammed Seatbelt Diagonally (45°)',
            detail: 'Hook finger-safe recessed slot over taut strap and pull diagonally away from neck.',
            completed: beltCut01 > 0.5,
          },
          {
            id: 'escape_glass_id',
            label: '2. Target Lower Corner of Tempered Side Window',
            detail: 'Avoid center of pane (flexes) and avoid laminated windshield (PVB holds together).',
            completed: punchCycle01 > 0.5,
          },
          {
            id: 'escape_punch',
            label: '3. Press Spring Tungsten-Carbide Punch Until Snap',
            detail: '92 HRA carbide tip pierces compressive skin -> entire tempered sheet dices into dull cubes.',
            completed: beltCut01 > 0.5 && punchCycle01 > 0.5,
          },
        ],
        actions: [
          {
            id: 'emg_escape_slice_belt',
            label: beltCut01 > 0.5 ? 'Reset Webbing' : '1 · Slice Seatbelt',
            active: beltCut01 > 0.5,
            accent: 'amber',
          },
          {
            id: 'emg_escape_fire_punch',
            label: punchCycle01 > 0.5 ? 'Reset Punch & Glass' : '2 · Fire Tungsten Punch',
            active: punchCycle01 > 0.5,
            accent: 'sky',
          },
        ],
        trainingDisclaimer: TRAINING_DISCLAIMER,
        lastEvent,
      };
    },
    dispatchAction: (action: string) => {
      if (action === 'emg_escape_slice_belt') {
        beltCut01 = beltCut01 > 0.5 ? 0 : 1;
        lastEvent =
          beltCut01 > 0.5
            ? '47 mm polyester seatbelt sliced cleanly through finger-safe 45° recessed 440C throat!'
            : 'Seatbelt test webbing reset.';
        return { toast: lastEvent };
      }
      if (action === 'emg_escape_fire_punch') {
        punchCycle01 = punchCycle01 > 0.5 ? 0 : 1;
        refreshGlassTextures(punchCycle01 > 0.5);
        lastEvent =
          punchCycle01 > 0.5
            ? 'SNAP! 92 HRA tungsten-carbide spike shattered the Tempered Side Glass coupon (while Laminated PVB resisted).'
            : 'Spring center-punch and glazing coupons reset.';
        return { toast: lastEvent };
      }
    },
  };

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt: number, _elapsed: number, explodeM: number) => {
      const k = 1 - Math.exp(-12 * Math.min(dt, 0.05));
      animCut = THREE.MathUtils.lerp(animCut, beltCut01, k);
      animPunch = THREE.MathUtils.lerp(animPunch, punchCycle01, k);
      applyJointTransforms();

      tier1.position.y = explodeM * 0.55;
      tier2.position.x = explodeM * 0.75;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
