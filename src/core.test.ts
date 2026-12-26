import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  evaluateSpatialRealityProfile,
  getSpatialRealitySpec,
  quantizeHexToRobloxBrickColor,
  SPATIAL_REALITY_STYLES,
} from './config/spatialRealities';
import { buildEngineeringPdfReport } from './export/engineeringPdfReport';
import { buildMaterialBundle } from './materials/pbrForge';
import {
  applyUniversalCadBevelsToAsset,
  bevelRawPrimitiveGeometry,
  classifyCadBevelProfile,
} from './utils/universalCadBeveler';
import {
  getPresetLightingDefaults,
  kelvinToHexColor,
} from './viewport/lookdev';
import {
  applyTaubinRingGridSmoothing,
  computeNeckPoseTargets,
  createNeckPhysicsState,
  evaluateNeckMuscleDeformation,
  evaluateNeckSpineFrame,
  HORSE_BREED_ORDER,
  HORSE_GAIT_ORDER,
  sampleHorseGaitPose,
  solveHorseLegIk,
  stepNeckPhysics,
} from './customAssets/livestock/horseMath';
import { LIVESTOCK_HORSE_CUSTOM_ASSET } from './customAssets/livestock/horseCatalog';
import {
  classifyUsageCategory,
  resolveUniversalVrmAnchors,
  summarizeVrmSocketCoverage,
} from './config/vrmSockets';
import {
  getAllRelationshipEntries,
  getAssetRelationships,
} from './config/objectRelationships';
import {
  buildPartSocketGizmos,
  checkPartSocketCompatibility,
  computePartSocketSnapTransform,
  offsetPartSockets,
  resolvePartSockets,
} from './config/partSockets';
import {
  AttachedAssemblyChild,
  buildMachineAssemblyManifest,
  computeAttachedChildTransform,
  computeSimVisualEffects,
  findCompatibleMatesForAsset,
} from './config/assemblyEngine';
import { auditPartSockets } from './audit/sanityGate';
import {
  applyVrmSocketConstraintToObject,
  auditVrmKinematicConstraints,
  clampQuaternionToConeTwist,
  getDefaultKinematicConstraint,
  solveVrmSocketConstraint,
} from './config/vrmKinematics';
import {
  computeAssetEngineeringTidbits,
  formatKinematicConstraintSummary,
  formatMetersAsImperial,
  formatPartSocketSpecSummary,
  frequencyToMusicalNote,
  matchSocketsForSubPart,
} from './config/inspectorTidbits';
import {
  auditProceduralPatentCoverage,
  getAssetPatentReference,
} from './config/patentReferences';
import { getAssetQuickTricks } from './config/quickTricks';
import {
  createInitialCalculatorState,
  mapKeyboardKeyToCalcKey,
  stepCalculatorState,
} from './customAssets/electronics/calculatorMath';
import { CALCULATOR_CUSTOM_ASSET } from './customAssets/electronics/calculatorCatalog';
import {
  computeLoadcellGridPoint,
  createInitialPrusaMk4sState,
  dispatchPrusaMk4sAction,
  evaluatePrusaToolpathKinematics,
  PRUSA_MK4S_SPECS,
  stepPrusaMk4sSim,
} from './customAssets/electronics/prusaMk4sMath';
import {
  HOUSEKEEPING_ASSET_IDS,
  HOUSEKEEPING_CUSTOM_ASSETS,
} from './customAssets/housekeeping/housekeepingCatalog';
import {
  MEDICAL_ASSET_IDS,
  MEDICAL_CUSTOM_ASSETS,
} from './customAssets/medical/medicalCatalog';
import { EXPANSION_ASSET_IDS } from './customAssets/expansion/expansionCatalog';
import {
  buildHouseRoomSchedule,
  computeHouseBillOfMaterials,
  cycleRoomTypeForSlot,
  evaluateHouseDisasterTelemetry,
  evaluateLoadBearingStudStress,
  generateProceduralRoomOverrides,
  getHouseHeavyLoadSpec,
  getHouseRoomTemplate,
  HOUSE_HEAVY_LOAD_CATALOG,
  HOUSE_ROOM_TEMPLATES,
  resolveSmartSlotForRoomTemplate,
  sampleDisasterKinematics,
  sampleStudStressColorRgb,
} from './customAssets/construction/houseBuilderSim';
import {
  ConstructionBatcher,
  CONSTRUCTION_UV_PER_METER,
  createConstructionMaterials,
} from './customAssets/construction/constructionCommon';
import {
  getHomeDepotSkuByIndex,
  HOME_DEPOT_AISLES,
  searchHomeDepotSkus,
  synthesizeRecipeForHomeDepotSku,
  TOTAL_HOME_DEPOT_SKU_COUNT,
} from './config/homeDepotSkuCatalog';
import {
  addSkuToCart,
  computeProjectCartTotals,
  formatProjectCartCsv,
  importHouseBomToCart,
  updateCartItemQty,
} from './config/projectCart';
import {
  computeDeterministicD20Roll,
  createInitialDiceTowerState,
  createInitialDrillState,
  createInitialEspressoState,
  createInitialQuadcopterState,
  createInitialSolarStationState,
  createInitialWasherState,
  sampleD20Trajectory,
  stepCordlessDrillSim,
  stepDiceTowerSim,
  stepEspressoSim,
  stepQuadcopterSim,
  stepSolarStationSim,
  stepWasherDryerSim,
  triggerD20Roll,
} from './customAssets/expansion/expansionMath';
import { buildWeaponVrmAnchors } from './customAssets/weapons/weaponSockets';
import {
  computeDavisResistanceKn,
  computeWalschaertsLinkage,
  createInitialTrainState,
  dispatchTrainAction,
  stepTrainSim,
  TRAIN_STANDARD_GAUGE_M,
} from './customAssets/rail/trainMath';
import {
  buildPresetCaliperSpans,
  classifyIsoCalibrationDomain,
  computeCaliperMeasurement,
  computeVrmAnthropometrics,
  evaluateIsoDimensionalAudit,
  formatCalibrationLength,
  getIso2768MediumToleranceMm,
  VRM_STATURE_PRESETS,
} from './calibration/isoCalibration';
import {
  buildCaliperGizmoGroup,
  buildIsoDimensionCageGroup,
} from './viewport/calibrationGizmos';
import { getStudioLightingPreset, STUDIO_LIGHTING_PRESETS } from './viewport/lookdev';
import { hash01, hashRange, tileableFbm2D } from './utils/hash';
import {
  buildHardCreaseSweepGeometry,
  computeBishopFrames,
  createMirroredGeometry,
  groundHeightAt,
  solveThreeBoneIK,
  solveTwoBoneIK,
} from './utils/geometryMath';
import {
  createChamferedBoxGeometry,
  createChamferedCylinderGeometry,
  createCrownedYachtRoofGeometry,
  createRoundedPlateGeometry,
  createRoundOverBoxGeometry,
  createRoundOverCylinderGeometry,
} from './utils/chamferGeometry';
import {
  buildVrmScaleAvatar,
  computeSolidAssetBox,
  groundAssetRoot,
  groundAssetRootWithOffset,
  offsetVrmAnchors,
  poseVrmScaleAvatar,
  setVrmAvatarAedPadsVisible,
  synthesizeColliders,
} from './physics/colliders';
import {
  animateVrmWalkStride,
  getPrimaryWalkSpawn,
  offsetWalkableZones,
  sampleWalkableFloor,
  WalkableZone,
} from './physics/walkableSurface';
import {
  buildElysiumMultiLodExportPackage,
  extractAssetPartsAndJoints,
  resolveClickedPartMetadata,
} from './export/elysiumSchema';
import { EMERGENCY_ASSET_IDS } from './customAssets/emergency/emergencyCatalog';
import {
  buildToasterFoodSlotSpecs,
  checkBreadFitsToasterSlot,
  computeToasterCycleSpec,
  computeToasterDimensions,
  STANDARD_BREAD_SLICE_ENVELOPE_M,
} from './customAssets/appliances/toasterMath';
import {
  computeBreadNutrition,
  computeMaillardToastPalette,
  verifyBreadToasterCompatibility,
} from './customAssets/food/breadMath';
import { FOOD_BAKERY_ASSET_IDS } from './customAssets/food/breadCatalog';
import { CULINARY_DISH_ASSET_IDS } from './customAssets/food/culinaryDishesCatalog';
import { computeDishNutrition, computeRoastStageLabel } from './customAssets/food/culinaryDishesMath';
import * as d3 from 'd3';
import {
  computeCowToCheeseYield,
  computeDoughFormula,
  computePizzaMacronutrientBreakdown,
  computePizzaNutritionAndBake,
  computeTomatoSauceYield,
  createInitialPizzaSimState,
  FDA_DAILY_VALUES,
  nextPizzaStage,
  PIZZA_PROCESS_STAGES,
  resolvePizzaIngredientFromPartId,
  stepPullOrEatPizzaSlice,
} from './customAssets/food/pizzaMath';
import {
  ARTISAN_PIZZA_CUSTOM_ASSET,
  PIZZA_MAIN_ASSET_ID,
  PIZZA_SUBPART_ASSET_IDS,
  PIZZA_SUBPART_CUSTOM_ASSETS,
} from './customAssets/food/pizzaCatalog';
import {
  COW_BREEDS,
  COW_MILKING_SOCKETS,
  COW_PRIMAL_CUTS,
  getPrimalCutById,
  stepCowMilkingPull,
} from './customAssets/livestock/cowMath';
import {
  computePcbLiveTelemetry,
  computePcbSpecs,
  PCB_FORM_FACTORS,
  PCB_PROBE_CHANNELS,
  PCB_SOLDER_MASKS,
} from './customAssets/electronics/pcbMath';
import {
  addScratchComponent,
  addScratchTrace,
  computeScratchMetricsAndDrc,
  createBlankScratchLayout,
  createScratchTemplate,
  PCB_SCRATCH_PALETTE,
  removeScratchComponent,
  rotateScratchComponent,
  snapNormToGrid,
} from './customAssets/electronics/pcbScratch';
import {
  createDefaultBreakerStates,
  evaluateServicePanelTelemetry,
  getBreakersForArchetype,
  SERVICE_PANEL_ARCHETYPES,
} from './customAssets/electrical/servicePanelMath';
import {
  CIRCUIT_BREAKER_ARCHETYPES,
  createInitialBreakerSimState,
  stepBreakerPhysics,
  triggerBreakerGfciTest,
  triggerBreakerManualToggle,
} from './customAssets/electrical/circuitBreakerMath';
import {
  computeDesktopPcSpecs,
  createInitialDesktopPcSimState,
  DESKTOP_PC_ARCHETYPES,
  stepDesktopPcPhysics,
  triggerDesktopPcPowerButton,
} from './customAssets/electronics/desktopPcMath';
import {
  createInitialGoldenGp162State,
  dispatchGoldenGp162Action,
  evaluateNvr2DisplayAndSafety,
  GOLDEN_COMFORT_ADJUSTMENTS,
  GOLDEN_MAINTENANCE_CHECKLIST,
  GOLDEN_MODEL_SPECS,
  NVR2_FAULT_CODES,
  solveGoldenDifferentialDrive,
  stepGoldenGp162Sim,
} from './customAssets/robotics/goldenGp162Math';
import { MUSIC_INSTRUMENT_ASSET_IDS } from './customAssets/music/instrumentCatalog';
import { HARP_SCALES, midiToFreq } from './customAssets/music/instrumentAudio';
import { getProfessionProfile, PROFESSION_PROFILES } from './config/professions';
import {
  buildSpatialHandoffPayload,
  computeSpatialPlacementPose,
  DEFAULT_BUBBLE_TABLE_SURFACE,
  getElysiumInteractionContract,
} from './config/elysiumInteraction';
import {
  getDepartmentForEntry,
  getDepartmentForProfession,
  groupMainEntriesByDepartment,
  LIBRARY_DEPARTMENTS,
  recordRecentId,
  searchQuickJumpEntries,
  toggleFavoriteId,
  togglePinnedAssetId,
} from './config/libraryPrefs';
import {
  getAssetLifespanProfile,
  matchSubPartLifespan,
} from './config/consumableLifespans';
import {
  applyPlantFeeding,
  applyPlantWatering,
  createInitialLivingPlantState,
  getPlantHorticultureProfile,
  stepLivingPlantDays,
} from './config/plantGrowSim';
import {
  getAssetSimulationProfile,
  simulateAssetConditions,
} from './config/simulationData';
import { auditVrmRidingAnchors, getRequiredVrmMountKind, runSanityGateAudit } from './audit/sanityGate';
import {
  applyWeaponCycleMode,
  applyWeaponEjectMag,
  applyWeaponFire,
  applyWeaponInsertMag,
  applyWeaponLoadRound,
  applyWeaponRackBolt,
  applyWeaponReload,
  applyWeaponToggleSafety,
  computeEffectiveWeaponStats,
  createInitialWeaponState,
  getMunitionSpec,
  getMuzzleSpec,
  getOpticSpec,
  getUnderbarrelSpec,
  getWeaponFieldStripParts,
  getWeaponSpec,
  MUNITION_SPECS,
  MUZZLE_SPECS,
  OPTIC_SPECS,
  SANCTUARY_ATTACHMENT_SPECS,
  UNDERBARREL_SPECS,
  WEAPON_SPECS,
} from './customAssets/weapons/weaponMath';
import {
  createWeaponSkinTextureSet,
  getWearConditionInfo,
  getWeaponSkinSpec,
  WEAPON_SKIN_SPECS,
} from './customAssets/weapons/weaponSkins';
import {
  computeEngineTelemetry,
  ENGINE_SPECS,
  evaluateFourStroke,
  sampleEpitrochoidPoints,
  sampleWankelRotorPoints,
  solveSliderCrank,
} from './customAssets/engines/engineMath';
import {
  B747_DIMS,
  B747_LIVERIES,
  getB747EngineMounts,
  getB747LandingGearSpecs,
  sampleB747FuselageStation,
} from './customAssets/aircraft/b747Math';
import { buildCleanGlbExportGroup } from './export/exporter';
import { generateAssetForRecipe } from './families';
import { FAMILY_DEFINITIONS, getDefaultRecipe } from './types/recipe';
import {
  generateCorePrimitivesModule,
  generateEngineKitBundle,
  generateStandaloneThreeModule,
  parseImportedRecipeJson,
} from './export/threeCodegen';
import {
  CUSTOM_PARAMETRIC_ASSETS,
  getCustomParametricAsset,
  getDefaultCustomAssetRecipe,
  getMainCustomAssets,
  getParentMainAssetId,
  getSubPartsForMainAsset,
} from './customAssets';
import { buildProceduralCatalog, filterProceduralCatalog, getCatalogCategories } from './customAssets/catalog';
import {
  resetVegetableHarvestBaskets,
  VEGETABLE_ASSET_IDS,
  VEGETABLE_CUSTOM_ASSETS,
} from './customAssets/vegetables/vegetableCatalog';
import {
  evaluateGrowthCurves,
  getVegetableKcal,
  VegetableHarvestSim,
} from './customAssets/vegetables/vegetableGrowthEngine';
import {
  SEATING_ASSET_IDS,
  SEATING_CUSTOM_ASSETS,
} from './customAssets/seating/seatingCatalog';
import {
  SeatingPoseSim,
  solveFutonPose,
  solveOfficeChairPose,
  solveReclinerPose,
} from './customAssets/seating/seatingKinematics';
import {
  TABLE_ASSET_IDS,
  TABLE_CUSTOM_ASSETS,
} from './customAssets/tables/tableCatalog';
import {
  solveDiningLeafPose,
  solveFoldingTablePose,
  solveNestingSpreadPose,
  solveStandingDeskPose,
  solveUmbrellaCanopyPose,
} from './customAssets/tables/tableKinematics';
import {
  FRUIT_ASSET_IDS,
  FRUIT_CUSTOM_ASSETS,
  resetFruitHarvestBaskets,
} from './customAssets/fruits/fruitCatalog';
import {
  evaluateFruitGrowthCurves,
  FruitDropSim,
  getFruitKcal,
} from './customAssets/fruits/fruitGrowthEngine';
import {
  VEHICLE_CONTROL_ASSET_IDS,
  VEHICLE_CONTROL_CUSTOM_ASSETS,
} from './customAssets/vehicleControls/controlCatalog';
import {
  solveGuardedTogglePose,
  solveHPatternGearPose,
  solveRotaryDetentAngleRad,
  VehicleControlSim,
} from './customAssets/vehicleControls/controlLogic';
import {
  PHOTO_FRAME_ASSET_IDS,
  PHOTO_FRAME_CUSTOM_ASSETS,
} from './customAssets/photoFrames/frameCatalog';
import {
  clampFrameAspect,
  computeAutoFrameDimensions,
  computeImageDrawRect,
  solveEaselStandKinematics,
} from './customAssets/photoFrames/framePhotoMath';
import { photoFrameStore } from './customAssets/photoFrames/photoFrameStore';
import { computeTireClearanceEnvelope, computeVehicleHardpoints } from './customAssets/vehicleHardpoints';
import {
  evaluateTrackStadiumPose,
  solveAckermannAngles,
  solveFourBarDogboneLinkage,
} from './customAssets/heavyEquipmentMath';
import {
  getVtolHullEnvelopeStations,
  sampleVtolHullAtZ,
  solveVtolHardpoints,
} from './customAssets/vtolHardpoints';
import { buildVtolFuselageParts } from './customAssets/vtolFuselageWing';
import { solveHeliHardpoints } from './customAssets/heliHardpoints';
import { solveMotoHardpoints } from './customAssets/motoHardpoints';
import { solveTrexDigitigradeLegIK } from './customAssets/trexLimbsTail';
import { buildLoftedAnatomicalShell } from './customAssets/trexSkullJaw';
import { solveBrachioColumnarLegIK } from './customAssets/brachioLegsTail';
import { buildOrientedAnatomicalTube } from './customAssets/brachioHeadNeck';
import { buildPlanterVesselAssembly } from './customAssets/planterVessel';
import {
  buildCurvedPetalGeo,
  buildSculptedLeafGeo,
  buildTrailingVineSpline,
} from './customAssets/planterBotany';
import { createKeypadLockController } from './customAssets/keypadLogic';
import { createAppleOrchardController } from './customAssets/appleTreeLogic';
import { buildSculptedAppleGeo } from './customAssets/appleTreeComplete';

test('stateless 32-bit avalanche hash is 100% deterministic and in [0, 1)', () => {
  const a1 = hash01('fastener_12', 4207);
  const a2 = hash01('fastener_12', 4207);
  const b1 = hash01('fastener_13', 4207);
  assert.equal(a1, a2);
  assert.notEqual(a1, b1);
  assert.ok(a1 >= 0 && a1 < 1);
  const ranged = hashRange('gear_tooth', 991, -1.5, 2.5);
  assert.ok(ranged >= -1.5 && ranged <= 2.5);
  const fbm = tileableFbm2D(0.25, 0.75, 4, 1337, 4);
  assert.ok(fbm >= 0 && fbm <= 1);
});

test('Parallel-Transport Bishop frames stay orthonormal and twist-free across S-curve inflections', () => {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.5, 0, 0),
    new THREE.Vector3(-0.2, 0.4, 0.1),
    new THREE.Vector3(0.0, 0.8, 0.0), // inflection point
    new THREE.Vector3(0.2, 1.2, -0.1),
    new THREE.Vector3(0.5, 1.6, 0),
  ]);
  const frames = computeBishopFrames(curve, 32);
  assert.equal(frames.length, 33);

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    assert.ok(Math.abs(f.tangent.dot(f.normal)) < 1e-5, 'T·N must be 0');
    assert.ok(Math.abs(f.normal.dot(f.binormal)) < 1e-5, 'N·B must be 0');
    const cross = new THREE.Vector3().crossVectors(f.tangent, f.normal);
    assert.ok(cross.distanceTo(f.binormal) < 1e-5, 'T×N must equal B (det=+1)');
    if (i > 0) {
      // Continuity check: no sudden 180-deg Frenet flip
      assert.ok(f.normal.dot(frames[i - 1].normal) > 0.85, 'Normal must not flip across inflection');
    }
  }
});

test('Hard-crease sweep builds sharp unshared facets and positive outward concave caps', () => {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.5, 0.1),
    new THREE.Vector3(0.1, 1.0, 0),
  ]);
  // Concave L-shape profile
  const profile = [
    new THREE.Vector2(-0.1, -0.1),
    new THREE.Vector2(0.1, -0.1),
    new THREE.Vector2(0.1, 0.0),
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.0, 0.1),
    new THREE.Vector2(-0.1, 0.1),
  ];
  const geo = buildHardCreaseSweepGeometry(curve, profile, 12);
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  assert.ok(pos.count > 0 && pos.count % 3 === 0);
  for (let i = 0; i < norm.count; i++) {
    const len = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
    assert.ok(Math.abs(len - 1) < 1e-4, 'Every emitted normal must be unit length');
  }
  geo.dispose();
});

test('createMirroredGeometry flips X and swaps triangle winding to preserve outward normals', () => {
  const src = new THREE.BoxGeometry(0.4, 0.6, 0.2);
  const mirrored = createMirroredGeometry(src);
  const pos = mirrored.getAttribute('position');
  const idx = mirrored.getIndex()!;

  // Compute signed volume of closed mirrored mesh; positive signed volume confirms outward winding
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const cross = new THREE.Vector3();
  let signedVol6 = 0;
  for (let i = 0; i < idx.count; i += 3) {
    v0.fromBufferAttribute(pos, idx.getX(i));
    v1.fromBufferAttribute(pos, idx.getX(i + 1));
    v2.fromBufferAttribute(pos, idx.getX(i + 2));
    cross.crossVectors(v1, v2);
    signedVol6 += v0.dot(cross);
  }
  const volume = signedVol6 / 6;
  assert.ok(volume > 0.047 && volume < 0.049, `Expected positive outward volume ~0.048, got ${volume}`);
  src.dispose();
  mirrored.dispose();
});

test('Analytical 2-bone and 3-bone IK reaches exact target within 1e-4m', () => {
  const hip = new THREE.Vector3(0, 0.5, 0);
  const target = new THREE.Vector3(0.42, 0.05, 0.12);
  const lenU = 0.4;
  const lenL = 0.45;
  const { knee, foot, reachable } = solveTwoBoneIK(hip, target, lenU, lenL, new THREE.Vector3(0, 1, 0));

  assert.equal(reachable, true);
  assert.ok(foot.distanceTo(target) < 1e-4);
  assert.ok(Math.abs(hip.distanceTo(knee) - lenU) < 1e-4);
  assert.ok(Math.abs(knee.distanceTo(foot) - lenL) < 1e-4);

  const ik3 = solveThreeBoneIK(new THREE.Vector3(0, 0.45, 0), new THREE.Vector3(0.55, 0.0, 0.1), 0.14, 0.36, 0.44);
  assert.ok(ik3.foot.distanceTo(new THREE.Vector3(0.55, 0.0, 0.1)) < 1e-4);
});

test('groundAssetRoot + synthesizeColliders + SanityGate pass on grounded composite mesh and detect ungrounded mesh', () => {
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.4), new THREE.MeshStandardMaterial());
  body.position.set(0.25, 0.72, -0.15); // intentionally floating & off-center
  root.add(body);

  const recipe = getDefaultRecipe('cad_hard_surface');
  // Before grounding, Sanity Gate should fail grounding check
  const badColliders = synthesizeColliders(root, recipe);
  const badAudit = runSanityGateAudit(root, badColliders);
  assert.equal(badAudit.checks[0].status, 'FAIL');

  // Ground to y = 0 bottom-center
  groundAssetRoot(root, 0);
  const goodColliders = synthesizeColliders(root, recipe);
  const goodAudit = runSanityGateAudit(root, goodColliders);
  assert.equal(goodAudit.overall, 'PASS');
  assert.ok(Math.abs(goodAudit.boundsM.minY) < 0.0001);
  assert.ok(goodColliders.tightnessRatioPct >= 80);

  // Verify terrain height boundary smoothly falls to 0 outside radius
  const edgeH = groundHeightAt(2.5, 0, { seed: 7319, radius: 1.25, elevation: 0.6, ruggedness: 0.6 });
  assert.equal(edgeH, 0);
});

test('Three.js Engine Port codegen emits valid zero-dependency modules for all 6 families and parses recipes safely', () => {
  for (const fam of FAMILY_DEFINITIONS) {
    const recipe = getDefaultRecipe(fam.id);
    const code = generateStandaloneThreeModule(recipe, null);
    assert.ok(code.includes("import * as THREE from 'three';"), `${fam.id} must import pure three`);
    assert.ok(!code.includes('Math.random'), `${fam.id} must never emit Math.random()`);
    assert.ok(code.includes('export function create'), `${fam.id} must export factory function`);
    assert.ok(code.includes('groundGroupAtZero(root);'), `${fam.id} must ground at y = 0`);
    assert.ok(code.includes(`"seed": ${recipe.seed}`), `${fam.id} must bake active seed`);
  }

  const prims = generateCorePrimitivesModule();
  assert.ok(prims.includes('computeBishopFrames') && prims.includes('createMirroredGeometry') && prims.includes('solveTwoBoneIK'));

  const cad = getDefaultRecipe('cad_hard_surface');
  const wrappedSidecar = JSON.stringify({ exporter: 'MERAKI_GENESIS_FORGE_v1.0', recipe: { ...cad, name: 'Custom Valve', seed: 7777 } });
  const parsed = parseImportedRecipeJson(wrappedSidecar);
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.recipe?.name, 'Custom Valve');
  assert.equal(parsed.recipe?.seed, 7777);

  const invalid = parseImportedRecipeJson('{"family":"unknown_family"}');
  assert.ok(Boolean(invalid.error));

  const kit = generateEngineKitBundle([
    {
      id: 'bp_1',
      savedAtIso: new Date().toISOString(),
      recipe: cad,
      colliders: null,
      boundsLabel: '0.78×0.60×0.48m',
      triangles: 4200,
      sanityOverall: 'PASS',
    },
  ]);
  assert.ok(kit.tsCode.includes('export const MERAKI_ASSET_KIT'));
  assert.ok(kit.jsonManifest.includes('MERAKI_GENESIS_FORGE_ENGINE_KIT_v1.0'));
});

test('Custom Parametric Asset registry serves Tire & Wheel object-specific sliders, presets, and standalone Three.js codegen', () => {
  const tireDef = getCustomParametricAsset('tire_wheel');
  assert.equal(tireDef.id, 'tire_wheel');
  const keys = tireDef.sliders.map((s) => s.key);
  for (const requiredKey of ['outerRadius', 'tireWidth', 'rimRatio', 'treadRibs', 'treadDepth', 'treadAngle', 'spokeCount', 'sidewallBulge']) {
    assert.ok(keys.includes(requiredKey), `Tire must expose ${requiredKey} slider`);
  }
  assert.ok(tireDef.presets.length >= 3);

  const tireRecipe = getDefaultCustomAssetRecipe('tire_wheel');
  assert.equal(tireRecipe.family, 'custom_asset');
  assert.equal(tireRecipe.customAssetId, 'tire_wheel');

  const tsCode = generateStandaloneThreeModule(tireRecipe, null);
  assert.ok(tsCode.includes("import * as THREE from 'three';"));
  assert.ok(tsCode.includes('treadRibs') && tsCode.includes('sidewallBulge') && tsCode.includes('spokeCount'));
  assert.ok(!tsCode.includes('Math.random'));

  const reimported = parseImportedRecipeJson(JSON.stringify({ ...tireRecipe, geometryParams: { ...tireRecipe.geometryParams, treadRibs: 36 } }));
  assert.equal(reimported.error, undefined);
  assert.equal(reimported.recipe?.customAssetId, 'tire_wheel');
  assert.equal(reimported.recipe?.geometryParams.treadRibs, 36);

  // Verify unified in-engine procedural catalog indexing & hierarchical main-object / sub-part search
  const catalog = buildProceduralCatalog([]);
  assert.ok(catalog.length >= 136, 'Catalog should contain 130 custom assets + all 6 core families');

  // Default Main Objects browse view should hide standalone sub-parts and nest them under their parent objects
  const mainBrowse = filterProceduralCatalog(catalog, '', 'main_objects');
  assert.equal(mainBrowse.some((c) => c.isSubPart), false, 'Empty-query Main Objects view must not clutter with standalone sub-parts');
  const vehicleMain = mainBrowse.find((c) => c.id === 'custom:vehicle_complete_v8');
  const tractorMain = mainBrowse.find((c) => c.id === 'custom:tractor_complete_v8');
  const excavatorMain = mainBrowse.find((c) => c.id === 'custom:excavator_complete_v8');
  const vtolMain = mainBrowse.find((c) => c.id === 'custom:vtol_aircraft_v2');
  const heliMain = mainBrowse.find((c) => c.id === 'custom:helicopter_complete_v2');
  const motoMain = mainBrowse.find((c) => c.id === 'custom:motorcycle_complete_v2');
  const keytarMain = mainBrowse.find((c) => c.id === 'custom:keytar_synth_v2');
  const towerMain = mainBrowse.find((c) => c.id === 'custom:radio_tower_v2');
  const lighthouseMain = mainBrowse.find((c) => c.id === 'custom:lighthouse_beacon_v2');
  const ovenMain = mainBrowse.find((c) => c.id === 'custom:heritage_oven_feast_v2');
  const toriiMain = mainBrowse.find((c) => c.id === 'custom:torii_shrine_v2');
  const stairMain = mainBrowse.find((c) => c.id === 'custom:staircase_system_v2');
  const luminaMain = mainBrowse.find((c) => c.id === 'custom:luminaire_fixture_v2');
  const elevatorMain = mainBrowse.find((c) => c.id === 'custom:elevator_hoistway_v2');
  const trexMain = mainBrowse.find((c) => c.id === 'custom:trex_creature_v2');
  const brachioMain = mainBrowse.find((c) => c.id === 'custom:brachiosaurus_creature_v2');
  const planterMain = mainBrowse.find((c) => c.id === 'custom:flower_planter_v2');
  const keypadMain = mainBrowse.find((c) => c.id === 'custom:keypad_lock_v2');
  const appleMain = mainBrowse.find((c) => c.id === 'custom:apple_tree_v2');
  assert.equal(vehicleMain?.subParts.length, 22, 'Off-Road Vehicle Rig must nest all 22 automotive sub-parts');
  assert.equal(tractorMain?.subParts.length, 2, 'Utility Tractor v8 must nest its 2 sub-parts');
  assert.equal(excavatorMain?.subParts.length, 2, 'Tracked Excavator v8 must nest its 2 sub-parts');
  assert.equal(vtolMain?.subParts.length, 6, 'Parametric VTOL Aircraft must nest all 6 aerospace sub-parts');
  assert.equal(heliMain?.subParts.length, 4, 'Parametric Helicopter must nest all 4 rotorcraft sub-parts');
  assert.equal(motoMain?.subParts.length, 4, 'Parametric Motorcycle must nest all 4 motorcycle sub-parts');
  assert.equal(keytarMain?.subParts.length, 2, 'Cyber-Blade Keytar must nest its 2 sub-parts');
  assert.equal(towerMain?.subParts.length, 2, '5G Radio & Cell Tower must nest its 2 sub-parts');
  assert.equal(lighthouseMain?.subParts.length, 2, 'Maritime Lighthouse must nest its 2 sub-parts');
  assert.equal(ovenMain?.subParts.length, 2, 'Heritage Range & Feast must nest its 2 sub-parts');
  assert.equal(toriiMain?.subParts.length, 2, 'Shinto Torii Shrine must nest its 2 sub-parts');
  assert.equal(stairMain?.subParts.length, 2, 'Parametric Stair & Spiral must nest its 2 sub-parts');
  assert.equal(luminaMain?.subParts.length, 2, 'Parametric Luminaire & Post must nest its 2 sub-parts');
  assert.equal(elevatorMain?.subParts.length, 2, 'Parametric Elevator & Sling must nest its 2 sub-parts');
  assert.equal(trexMain?.subParts.length, 2, 'Procedural T-Rex must nest its 2 sub-parts');
  assert.equal(brachioMain?.subParts.length, 2, 'Procedural Brachiosaurus must nest its 2 sub-parts');
  assert.equal(planterMain?.subParts.length, 2, 'Procedural Flower Planter must nest its 2 sub-parts');
  assert.equal(keypadMain?.subParts.length, 1, 'Smart Keypad Lock must nest its solenoid sub-part');
  assert.equal(appleMain?.subParts.length, 1, 'Orchard Apple Tree must nest its harvest crate sub-part');
  const goldenMain = mainBrowse.find((c) => c.id === 'custom:robo_golden_gp162_chassis_v1');
  assert.equal(goldenMain?.subParts.length, 5, 'Golden GP161/GP162 Chassis must nest all 5 tool-less disassembly sub-parts');
  assert.equal(getMainCustomAssets().length, 306);
  assert.equal(getSubPartsForMainAsset('const_house_kit_v1').length, 11);
  assert.equal(getSubPartsForMainAsset('tank_tiger_british_v1').length, 4);
  assert.equal(getSubPartsForMainAsset('food_artisan_pizza_v1').length, 2);
  assert.equal(getSubPartsForMainAsset('robo_golden_gp162_chassis_v1').length, 5);
  assert.equal(getSubPartsForMainAsset('vehicle_complete_v8').length, 22);
  assert.equal(getSubPartsForMainAsset('vtol_aircraft_v2').length, 6);
  assert.equal(getSubPartsForMainAsset('helicopter_complete_v2').length, 4);
  assert.equal(getSubPartsForMainAsset('motorcycle_complete_v2').length, 4);
  assert.equal(getSubPartsForMainAsset('torii_shrine_v2').length, 2);
  assert.equal(getSubPartsForMainAsset('staircase_system_v2').length, 2);
  assert.equal(getSubPartsForMainAsset('luminaire_fixture_v2').length, 2);
  assert.equal(getSubPartsForMainAsset('elevator_hoistway_v2').length, 2);
  assert.equal(getSubPartsForMainAsset('trex_creature_v2').length, 2);
  assert.equal(getSubPartsForMainAsset('brachiosaurus_creature_v2').length, 2);
  assert.equal(getSubPartsForMainAsset('flower_planter_v2').length, 2);
  assert.equal(getSubPartsForMainAsset('keypad_lock_v2').length, 1);
  assert.equal(getSubPartsForMainAsset('apple_tree_v2').length, 1);
  assert.equal(getParentMainAssetId('stinger_bumper'), 'vehicle_complete_v8');
  assert.equal(getParentMainAssetId('lighthouse_fresnel_lantern'), 'lighthouse_beacon_v2');
  assert.equal(getParentMainAssetId('vtol_tilt_nacelle'), 'vtol_aircraft_v2');
  assert.equal(getParentMainAssetId('heli_rotor_swashplate'), 'helicopter_complete_v2');
  assert.equal(getParentMainAssetId('moto_usd_fork'), 'motorcycle_complete_v2');
  assert.equal(getParentMainAssetId('torii_shimenawa_suzu'), 'torii_shrine_v2');
  assert.equal(getParentMainAssetId('stair_trick_mechanism'), 'staircase_system_v2');
  assert.equal(getParentMainAssetId('lumina_recessed_puck'), 'luminaire_fixture_v2');
  assert.equal(getParentMainAssetId('elevator_cop_console'), 'elevator_hoistway_v2');
  assert.equal(getParentMainAssetId('trex_skull_jaw'), 'trex_creature_v2');
  assert.equal(getParentMainAssetId('trex_hindlimb_talon'), 'trex_creature_v2');
  assert.equal(getParentMainAssetId('brachio_head_neck'), 'brachiosaurus_creature_v2');
  assert.equal(getParentMainAssetId('brachio_columnar_leg'), 'brachiosaurus_creature_v2');

  // Searching pops up matching Sub-Objects immediately with their parent breadcrumb
  const byRibs = filterProceduralCatalog(catalog, 'ribs', 'all');
  assert.ok(byRibs.some((c) => c.id === 'custom:tire_wheel' && c.isSubPart && c.parentShortLabel === 'Off-Road Vehicle Rig'), 'Searching "ribs" should pop up Tire & Wheel sub-part');
  const byHeim = filterProceduralCatalog(catalog, 'coilover', 'all');
  assert.ok(byHeim.some((c) => c.id === 'custom:suspension_corner' && c.isSubPart), 'Searching "coilover" should pop up Suspension & Coilover');
  const byWinch = filterProceduralCatalog(catalog, 'winch', 'main_objects');
  assert.ok(byWinch.some((c) => c.id === 'custom:stinger_bumper' && c.isSubPart && c.parentShortLabel === 'Off-Road Vehicle Rig'), 'Searching "winch" even from Main Objects view must pop up Stinger Bumper sub-part');
  const bySnorkel = filterProceduralCatalog(catalog, 'snorkel', 'all');
  assert.ok(bySnorkel.some((c) => c.id === 'custom:offroad_trim_kit'), 'Searching "snorkel" should find Sliders, Rack & Trim');
  const byExcavator = filterProceduralCatalog(catalog, 'excavator', 'all');
  assert.ok(byExcavator.some((c) => c.id === 'custom:excavator_complete_v8' && !c.isSubPart), 'Searching "excavator" should find Tracked Excavator v8');
  const byTractor = filterProceduralCatalog(catalog, 'tractor', 'all');
  assert.ok(byTractor.some((c) => c.id === 'custom:tractor_complete_v8' && !c.isSubPart), 'Searching "tractor" should find Utility Tractor v8');
  const byPto = filterProceduralCatalog(catalog, 'pto', 'all');
  assert.ok(byPto.some((c) => c.id === 'custom:tractor_3pt_pto' && c.parentShortLabel === 'Utility Tractor v8'), 'Searching "pto" should pop up 3-Pt Hitch & PTO under Utility Tractor v8');
  const byKeytar = filterProceduralCatalog(catalog, 'ribbon', 'all');
  assert.ok(byKeytar.some((c) => c.id === 'custom:keytar_neck_ribbon' && c.parentShortLabel === 'Cyber-Blade Keytar'), 'Searching "ribbon" should pop up Performance Neck & Ribbon');
  const byMicrowave = filterProceduralCatalog(catalog, 'microwave', 'all');
  assert.ok(byMicrowave.some((c) => c.id === 'custom:tower_rf_array' && c.parentShortLabel === '5G Radio & Cell Tower'), 'Searching "microwave" should pop up 5G MIMO & Microwave Head');
  const byFresnel = filterProceduralCatalog(catalog, 'fresnel', 'all');
  assert.ok(byFresnel.some((c) => c.id === 'custom:lighthouse_fresnel_lantern' && c.parentShortLabel === 'Maritime Lighthouse'), 'Searching "fresnel" should pop up Fresnel Lens & Cupola');
  const byTurkey = filterProceduralCatalog(catalog, 'turkey', 'all');
  assert.ok(byTurkey.some((c) => c.id === 'custom:holiday_roast_turkey' && c.parentShortLabel === 'Heritage Range & Feast'), 'Searching "turkey" should pop up Roast Turkey & Roaster');
  const byNacelle = filterProceduralCatalog(catalog, 'nacelle', 'main_objects');
  assert.ok(byNacelle.some((c) => c.id === 'custom:vtol_tilt_nacelle' && c.parentShortLabel === 'Parametric VTOL Aircraft'), 'Searching "nacelle" should pop up Tilt-Rotor / Ducted Fan under Parametric VTOL Aircraft');
  const byOleo = filterProceduralCatalog(catalog, 'oleo', 'all');
  assert.ok(byOleo.some((c) => c.id === 'custom:vtol_landing_gear' && c.parentShortLabel === 'Parametric VTOL Aircraft'), 'Searching "oleo" should pop up Oleo Landing Gear');
  const byFlir = filterProceduralCatalog(catalog, 'flir', 'all');
  assert.ok(byFlir.some((c) => c.id === 'custom:vtol_mission_pod' && c.parentShortLabel === 'Parametric VTOL Aircraft'), 'Searching "flir" should pop up FLIR Turret & Payload Pods');
  const bySwash = filterProceduralCatalog(catalog, 'swashplate', 'main_objects');
  assert.ok(bySwash.some((c) => c.id === 'custom:heli_rotor_swashplate' && c.parentShortLabel === 'Parametric Helicopter'), 'Searching "swashplate" should pop up Main Rotor & Swashplate under Parametric Helicopter');
  const byFenestron = filterProceduralCatalog(catalog, 'fenestron', 'all');
  assert.ok(byFenestron.some((c) => c.id === 'custom:heli_tail_antitorque' && c.parentShortLabel === 'Parametric Helicopter'), 'Searching "fenestron" should pop up Tail Boom & Anti-Torque');
  const byFork = filterProceduralCatalog(catalog, 'triple', 'main_objects');
  assert.ok(byFork.some((c) => c.id === 'custom:moto_usd_fork' && c.parentShortLabel === 'Parametric Motorcycle'), 'Searching "triple" should pop up USD Fork & Cockpit under Parametric Motorcycle');
  const byWinglets = filterProceduralCatalog(catalog, 'winglets', 'all');
  assert.ok(byWinglets.some((c) => c.id === 'custom:moto_fairing_ergo' && c.parentShortLabel === 'Parametric Motorcycle'), 'Searching "winglets" should pop up Tank, Fairings & Saddle');
  const byShimenawa = filterProceduralCatalog(catalog, 'shimenawa', 'main_objects');
  assert.ok(byShimenawa.some((c) => c.id === 'custom:torii_shimenawa_suzu' && c.parentShortLabel === 'Shinto Torii Shrine'), 'Searching "shimenawa" must pop up Shimenawa & Suzu Bell under Shinto Torii Shrine');
  const byKitsune = filterProceduralCatalog(catalog, 'kitsune', 'all');
  assert.ok(byKitsune.some((c) => c.id === 'custom:torii_guardians_lantern' && c.parentShortLabel === 'Shinto Torii Shrine'), 'Searching "kitsune" must pop up Kitsune, Komainu & Tōrō');
  const byTrick = filterProceduralCatalog(catalog, 'trick', 'main_objects');
  assert.ok(byTrick.some((c) => c.id === 'custom:stair_trick_mechanism' && c.parentShortLabel === 'Parametric Stair & Spiral'), 'Searching "trick" must pop up Trick-Slide Step Linkage');
  const byPuck = filterProceduralCatalog(catalog, 'puck', 'main_objects');
  assert.ok(byPuck.some((c) => c.id === 'custom:lumina_recessed_puck' && c.parentShortLabel === 'Parametric Luminaire & Post'), 'Searching "puck" must pop up Finned Recessed Puck');
  const byBraille = filterProceduralCatalog(catalog, 'braille', 'main_objects');
  assert.ok(byBraille.some((c) => c.id === 'custom:elevator_cop_console' && c.parentShortLabel === 'Parametric Elevator & Sling'), 'Searching "braille" must pop up COP Button Panel & LED');
  const byPortcullis = filterProceduralCatalog(catalog, 'portcullis', 'all');
  assert.ok(byPortcullis.some((c) => c.id === 'custom:elevator_hoistway_v2'), 'Searching "portcullis" must find Parametric Elevator & Sling');
  const byTrex = filterProceduralCatalog(catalog, 'tyrannosaurus', 'main_objects');
  assert.ok(byTrex.some((c) => c.id === 'custom:trex_creature_v2' && !c.isSubPart), 'Searching "tyrannosaurus" must find Procedural T-Rex');
  const byBananaTeeth = filterProceduralCatalog(catalog, 'banana', 'main_objects');
  assert.ok(byBananaTeeth.some((c) => c.id === 'custom:trex_skull_jaw' && c.parentShortLabel === 'Procedural T-Rex'), 'Searching "banana" must pop up T-Rex Skull & Jaw under Procedural T-Rex');
  const byDigitigrade = filterProceduralCatalog(catalog, 'digitigrade', 'main_objects');
  assert.ok(byDigitigrade.some((c) => c.id === 'custom:trex_hindlimb_talon' && c.parentShortLabel === 'Procedural T-Rex'), 'Searching "digitigrade" must pop up Digitigrade Leg & Talons under Procedural T-Rex');
  const byBrachio = filterProceduralCatalog(catalog, 'brachiosaurus', 'main_objects');
  assert.ok(byBrachio.some((c) => c.id === 'custom:brachiosaurus_creature_v2' && !c.isSubPart), 'Searching "brachiosaurus" must find Procedural Brachiosaurus');
  const bySauropod = filterProceduralCatalog(catalog, 'spatulate', 'main_objects');
  assert.ok(bySauropod.some((c) => c.id === 'custom:brachio_head_neck' && c.parentShortLabel === 'Procedural Brachiosaurus'), 'Searching "spatulate" must pop up Brachio Head & Neck under Procedural Brachiosaurus');
  const byPlanter = filterProceduralCatalog(catalog, 'planter', 'main_objects');
  assert.ok(byPlanter.some((c) => c.id === 'custom:flower_planter_v2' && !c.isSubPart), 'Searching "planter" must find Procedural Flower Planter');
  const byKeypad = filterProceduralCatalog(catalog, 'keypad', 'main_objects');
  assert.ok(byKeypad.some((c) => c.id === 'custom:keypad_lock_v2' && !c.isSubPart), 'Searching "keypad" must find Smart Keypad Lock');
  const byApple = filterProceduralCatalog(catalog, 'honeycrisp', 'main_objects');
  assert.ok(byApple.some((c) => c.id === 'custom:apple_tree_v2' && !c.isSubPart), 'Searching "honeycrisp" must find Orchard Apple Tree');
  const byCeladon = filterProceduralCatalog(catalog, 'kokedama', 'main_objects');
  assert.ok(byCeladon.some((c) => c.id === 'custom:planter_botanical_bouquet' && c.parentShortLabel === 'Procedural Flower Planter'), 'Searching "kokedama" must pop up Botanical Bouquet & Vines under Procedural Flower Planter');
  const byNvr2 = filterProceduralCatalog(catalog, 'nvr2', 'main_objects');
  assert.ok(
    byNvr2.some((c) => c.id === 'custom:gp162_nvr2_joystick_pod' && c.parentShortLabel === 'Golden GP162 Rover'),
    'Searching "nvr2" from Main Objects must pop up the PG Drives nVR2 50A Joystick sub-part',
  );
  const customOnly = filterProceduralCatalog(catalog, '', 'custom_forge');
  assert.equal(customOnly.length, 395);
});

test('Heavy Equipment kinematic solvers compute exact Ackermann steering, 4-bar dogbone knee, and stadium track poses', () => {
  const ack = solveAckermannAngles(24, 2.35, 1.50);
  assert.ok(ack.leftRad > ack.rightRad && ack.rightRad > 0, 'Inner wheel must turn sharper than outer wheel in left turn');

  const fourBar = solveFourBarDogboneLinkage({
    stickLen: 1.85,
    guideBaseY: 0.06,
    guideBaseZ: 1.41,
    guideLen: 0.42,
    dogboneLen: 0.44,
    earLocalY: 0.24,
    earLocalZ: 0.16,
    bucketRotX: 0.55,
  });
  const distGuide = Math.hypot(fourBar.kneeY - 0.06, fourBar.kneeZ - 1.41);
  const distDog = Math.hypot(fourBar.earY - fourBar.kneeY, fourBar.earZ - fourBar.kneeZ);
  assert.ok(Math.abs(distGuide - 0.42) < 1e-3, `Guide link length must match 0.42m, got ${distGuide}`);
  assert.ok(Math.abs(distDog - 0.44) < 1e-3, `Dogbone link length must match 0.44m, got ${distDog}`);

  const topMid = evaluateTrackStadiumPose(0.15, 1.25, 0.34, 0.396);
  const botMid = evaluateTrackStadiumPose(0.65, 1.25, 0.34, 0.396);
  assert.ok(topMid.y > 0.72, 'Top track run should clear carrier arch height');
  assert.ok(Math.abs(botMid.y - 0.056) < 1e-3, 'Bottom track run should sit flush at shoe thickness above ground');
});

test('Shared vehicle hardpoint solver guarantees full steering-lock & suspension-bump tire clearance envelopes and VRM IK sockets', () => {
  const straightEnv = computeTireClearanceEnvelope({
    outerRadiusM: 0.38,
    tireWidthM: 0.3,
    maxSteerDeg: 18,
    bumpTravelM: 0.14,
    droopTravelM: 0.14,
  });
  const fullLockEnv = computeTireClearanceEnvelope({
    outerRadiusM: 0.38,
    tireWidthM: 0.3,
    maxSteerDeg: 42,
    bumpTravelM: 0.14,
    droopTravelM: 0.14,
  });
  assert.ok(fullLockEnv.minArchRadiusM > fullLockEnv.outerRadiusM + 0.03, 'Cleared arch radius must exceed outer tire radius + margin');
  assert.ok(fullLockEnv.sweptLateralWidthM > straightEnv.sweptLateralWidthM, 'Higher steering lock must widen swept lateral wheel-well clearance');
  assert.ok(fullLockEnv.fullBumpTopOffsetM > fullLockEnv.outerRadiusM + 0.14, 'Bump clearance must exceed outer radius + bump travel');

  const hp = computeVehicleHardpoints(2.68, 1.72, 0.28, { outerRadiusM: 0.4, maxSteerDeg: 40 });
  assert.equal(hp.wheelbaseM, 2.68);
  assert.ok(hp.handIKTargets.wheelLeftGrip[0] < hp.handIKTargets.wheelRightGrip[0], 'Left wheel IK grip must be left of right grip');
  assert.ok(hp.lightEmitters.headlightLeft[2] > hp.lightEmitters.taillightLeft[2], 'Headlights must be forward of taillights (+Z)');
  assert.ok(hp.exhaustExits.rearExitLeft[2] < 0, 'Rear exhaust exit anchor must lie behind vehicle center (-Z)');
});

test('VTOL aerospace hardpoint solver guarantees positive nacelle-to-fuselage clearance across twin and quad configurations', () => {
  const twin = solveVtolHardpoints({
    airframeStyle: 0,
    wingspanM: 2.74,
    fuselageLenM: 2.76,
    tailConfig: 0,
    gearMode: 0,
    gearDeploy: 1.0,
  });
  assert.equal(twin.nacelleMounts.length, 2);
  assert.ok(twin.minNacelleClearanceM > 0.2, `Twin nacelle clearance must stay positive, got ${twin.minNacelleClearanceM}`);
  assert.ok(twin.noseGearPos.z > twin.mainGearLeftPos.z, 'Nose gear must lie forward of main gear (+Z)');
  assert.ok(twin.vrmAnchors.some((a) => a.role === 'sit_bone'), 'VTOL must expose VRM pilot sit_bone anchor');
  assert.ok(twin.vrmAnchors.some((a) => a.role === 'passenger_sit_bone'), 'VTOL must expose VRM copilot/passenger sit_bone anchors');

  const quad = solveVtolHardpoints({
    airframeStyle: 1,
    wingspanM: 2.68,
    fuselageLenM: 2.52,
    tailConfig: 1,
    gearMode: 1,
    gearDeploy: 1.0,
  });
  assert.equal(quad.nacelleMounts.length, 4);
  assert.ok(quad.minNacelleClearanceM > 0.15, `Quad nacelle clearance must stay positive, got ${quad.minNacelleClearanceM}`);

  const stovl = solveVtolHardpoints({
    airframeStyle: 3,
    wingspanM: 2.48,
    fuselageLenM: 3.04,
    tailConfig: 0,
    gearMode: 0,
    gearDeploy: 1.0,
  });
  assert.equal(stovl.nacelleMounts.length, 0);
  assert.ok(stovl.liftFanPos.z > stovl.nozzle3bsmPos.z, 'STOVL dorsal LiftFan must sit forward of 3BSM rear nozzle');
});

test('Helicopter & Motorcycle CAD hardpoint solvers enforce exact rotor/boom clearances, Rake-Trail-Offset math, and Passenger/Pillion VRM anchors', () => {
  // Helicopter checks (Fenestron & Coaxial)
  const h135 = solveHeliHardpoints({ archetype: 0, rotorDiamM: 3.1, bladeCount: 4, gearMode: 0 });
  assert.ok(h135.mainRotorBoomClearanceM > 0.25, `Main rotor droop must clear tailboom, got ${h135.mainRotorBoomClearanceM}`);
  assert.ok(h135.skidHeelFlareDeg >= 14, `Skid heel-to-fin flare must be >= 14 deg, got ${h135.skidHeelFlareDeg}`);
  assert.ok(h135.vrmAnchors.some((a) => a.role === 'sit_bone' && a.occupant === 'pilot'), 'Heli must include pilot VRM anchor');
  assert.ok(h135.vrmAnchors.filter((a) => a.role === 'passenger_sit_bone').length >= 3, 'Heli must include copilot + 2 passenger VRM anchors');

  const coax = solveHeliHardpoints({ archetype: 1, rotorDiamM: 3.2, bladeCount: 3, gearMode: 1 });
  assert.equal(coax.isCoaxial, true);
  assert.ok(coax.coaxialGapM >= 0.24, `Coaxial vertical rotor separation must be >= 0.24m, got ${coax.coaxialGapM}`);

  // Motorcycle checks (exact trail = (R * sin(rake) - offset) / cos(rake) across archetypes)
  const sport = solveMotoHardpoints({ bikeClass: 0, rakeDeg: 24.0, clampOffsetM: 0.028 });
  const expectedSportTrail = (sport.frontTireR * Math.sin(sport.rakeRad) - 0.028) / Math.cos(sport.rakeRad);
  assert.ok(Math.abs(sport.trailM - expectedSportTrail) < 1e-6, 'Sport trail must match exact rake-trail-offset formula');
  assert.ok(sport.trailM >= 0.09 && sport.trailM <= 0.115, `Sport trail should be ~105mm, got ${(sport.trailM * 1000).toFixed(1)}mm`);
  assert.ok(sport.radiatorBumpClearanceM >= 0.02, 'Full-bump front tire must clear radiator >= 20mm');
  assert.ok(sport.vrmAnchors.some((a) => a.role === 'sit_bone' && a.occupant === 'rider'), 'Sport bike must expose rider VRM sit_bone');
  assert.ok(sport.vrmAnchors.some((a) => a.role === 'passenger_sit_bone' && a.occupant === 'pillion'), 'Sport bike must expose pillion passenger VRM sit_bone');

  const cruiser = solveMotoHardpoints({ bikeClass: 1 });
  assert.ok(cruiser.trailM > sport.trailM, 'Cruiser 32° rake must produce longer mechanical trail than 24° sport bike');

  const mx = solveMotoHardpoints({ bikeClass: 3 });
  assert.equal(mx.hasPillion, false, 'Single-seat Dirt MX should default to solo rider');
  assert.ok(mx.forkStrokeM >= 0.30, 'Dirt MX fork stroke must be >= 300mm');

  // Verify Off-Road Vehicle presets also carry passenger VRM anchors
  const vehDef = getCustomParametricAsset('vehicle_complete_v8');
  for (const p of vehDef.presets) {
    assert.ok(p.recipe.vrmAnchors.some((a) => a.role === 'passenger_sit_bone'), `${p.id} must include passenger VRM sit_bone`);
  }

  // Verify grounded VRM anchor offset keeps helicopter & STOVL VRM anchors centered inside grounded cockpit bounds,
  // and helicopter door topology switches cleanly between Civil/SAR (4 doors: 2 sliding + 2 hinged) and Gunship (2 gullwing doors)
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x8892a0 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x444b56 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xe59a38 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };

  const heliDef = getCustomParametricAsset('helicopter_complete_v2');
  const sarGen = heliDef.generate(heliDef.presets[0].recipe, dummyMats, false);
  const sarDoors = sarGen.root.getObjectByName('heli_doors_tier');
  assert.equal(sarDoors?.children.length, 4, 'Civil/SAR helicopter must build 2 sliding passenger doors + 2 front hinged cockpit doors');
  const sarWrap = new THREE.Group();
  sarWrap.add(sarGen.root);
  const sarOffset = groundAssetRootWithOffset(sarWrap, 0);
  assert.ok(Math.abs(sarOffset.dz) > 0.25, `Asymmetric tailboom helicopter should apply significant Z grounding shift, got ${sarOffset.dz}`);
  const sarGroundedAnchors = offsetVrmAnchors(sarGen.vrmAnchors ?? heliDef.presets[0].recipe.vrmAnchors, sarOffset);
  const sarBox = computeSolidAssetBox(sarWrap);
  for (const anc of sarGroundedAnchors) {
    assert.ok(
      anc.position[1] > 0.2 && anc.position[1] < sarBox.max.y && anc.position[2] > sarBox.min.z && anc.position[2] < sarBox.max.z,
      `Grounded helicopter VRM anchor ${anc.id} must lie inside grounded airframe bounds: ${JSON.stringify(anc.position)}`,
    );
  }
  sarGen.dispose();

  const gunGen = heliDef.generate(heliDef.presets[1].recipe, dummyMats, false);
  const gunDoors = gunGen.root.getObjectByName('heli_doors_tier');
  assert.equal(gunDoors?.children.length, 2, 'Coaxial gunship helicopter must build 2 upward-opening gullwing cockpit canopy doors');
  gunGen.dispose();

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('VTOL external hardware hardpoints anchor flush into hull/sponson/wing surfaces with zero air gaps and rear cargo bay articulates from sealed closed to walk-in open', () => {
  for (const style of [0, 1, 2, 3]) {
    const hp = solveVtolHardpoints({
      airframeStyle: style,
      wingspanM: style === 3 ? 2.48 : style === 1 ? 2.68 : style === 2 ? 2.86 : 2.74,
      fuselageLenM: style === 3 ? 3.04 : style === 1 ? 2.52 : style === 2 ? 2.94 : 2.76,
      tailConfig: style % 3,
      gearMode: style === 1 ? 1 : 0,
      gearDeploy: 1.0,
    });
    const stations = getVtolHullEnvelopeStations(hp.fuselageLen, hp.fuselageWidth, hp.fuselageHeight, style);

    // 1. Nose gear trunnion & Chin EO/IR FLIR turret must embed above hull keel yBottom (zero air gap!)
    const noseHull = sampleVtolHullAtZ(hp.noseGearPos.z, stations, hp.bellyY);
    assert.ok(hp.noseGearPos.y > noseHull.yBottom + 0.02, `Style ${style} noseGearPos.y must penetrate hull bottom`);
    const chinHull = sampleVtolHullAtZ(hp.chinTurretPos.z, stations, hp.bellyY);
    assert.ok(hp.chinTurretPos.y > chinHull.yBottom + 0.01, `Style ${style} chinTurretPos.y must penetrate forward chin`);

    // 2. Main gear trunnions must sit inside widened lower wheel-well sponsons
    const W = hp.fuselageWidth * 0.5;
    const H = hp.fuselageHeight * 0.5;
    const sponsonInnerX = W * 0.96 - W * 0.37;
    const sponsonOuterX = W * 0.96 + W * 0.37;
    const sponsonBotY = hp.bellyY + H * 0.36 - H * 0.22;
    const sponsonTopY = hp.bellyY + H * 0.36 + H * 0.22;
    assert.ok(
      hp.mainGearLeftPos.x > sponsonInnerX && hp.mainGearLeftPos.x + 0.064 < sponsonOuterX,
      `Style ${style} main gear & bay door X must lie inside wheel-well sponson`,
    );
    assert.ok(
      hp.mainGearLeftPos.y > sponsonBotY && hp.mainGearLeftPos.y < sponsonTopY,
      `Style ${style} main gear trunnion Y must embed inside wheel-well sponson`,
    );

    // 3. Vertical underwing stores pylon must reach up into main NACA-2412 wing thickness without protruding out upper wing skin
    const pylonSpanFrac = hp.pylonLeftPos.x / hp.halfSpan;
    const wingCenterY = hp.wingRootY + hp.dihedralY * pylonSpanFrac;
    const pylonTopY = hp.pylonLeftPos.y + hp.pylonStrutHeight + 0.022;
    assert.ok(pylonTopY > wingCenterY - 0.005 && pylonTopY < wingCenterY + 0.012, `Style ${style} pylonTopY (${pylonTopY}) must anchor inside wing spar (${wingCenterY})`);

    // 4. Tilt-nacelle mounts must bolt 1:1 onto exact wingtip / canard-tip trunnion coordinates
    for (const m of hp.nacelleMounts) {
      if (m.row === 'front') {
        assert.ok(Math.abs(Math.abs(m.position.x) - hp.canardSpan) < 1e-5, 'Front eVTOL nacelle must sit at exact canard tip X');
        assert.ok(Math.abs(m.position.y - (hp.canardY - 0.02)) < 1e-5, 'Front eVTOL nacelle must sit at exact canard tip Y');
      } else {
        assert.ok(Math.abs(Math.abs(m.position.x) - hp.halfSpan) < 1e-5, 'Main/rear nacelle must sit at exact main wingtip X');
        assert.ok(Math.abs(m.position.y - (hp.wingRootY + hp.dihedralY)) < 1e-5, 'Main/rear nacelle must sit at exact dihedral wingtip Y');
      }
    }

    // 5. Non-STOVL fuselages must keep turbine core above cargo ceiling and articulate sealed-closed -> boarding-open ramp
    if (style !== 3) {
      assert.ok(hp.turbineBayPos.y - 0.05 > hp.bellyY + H * 1.64, `Style ${style} turbine core must sit above open walk-in cargo bay ceiling`);
      const fus = buildVtolFuselageParts(hp.fuselageLen, hp.fuselageWidth, hp.fuselageHeight, style);
      assert.ok(fus.rampClosedAngleRad > 0.5, `Style ${style} closed ramp must fold UP (+rad) into beaver-tail portal`);
      assert.ok(fus.rampOpenAngleRad < -0.4, `Style ${style} open ramp must lower DOWN (-rad) to ground boarding level`);
      fus.hullGeo.dispose();
      fus.trimDarkGeo.dispose();
      fus.canopyGlassGeo.dispose();
      fus.cockpitInteriorGeo.dispose();
      fus.avionicsScreenGeo.dispose();
      fus.rampGeo.dispose();
      fus.rampHullGeo.dispose();
      fus.accentStripeGeo.dispose();
      fus.beaconGeo.dispose();
    }
  }
});

test('All 21 Vehicle Assemblies (Batches 1-7) build cleanly, pass 5-point Sanity Gate across every preset, expose named spin/mount sub-groups, and emit pure-Three modules', () => {
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x8892a0 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x444b56 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xe59a38 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.9 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };

  const requiredSubGroups: Record<string, string[]> = {
    steering_rack: ['rack_housing', 'pinion_input_spin', 'tie_rods_assembly'],
    big_brake_kit: ['rotor_spin', 'caliper_mount'],
    locking_diff_axle: ['diff_housing', 'pinion_yoke_spin', 'axle_shafts_spin'],
    crate_engine: ['engine_block_tier', 'crank_pulley_spin'],
    exhaust_headers: ['headers_primary_tier', 'exhaust_flow_tips'],
    racing_radiator: ['radiator_core_tier', 'fan_spin_left', 'fan_spin_right'],
    racing_seat: ['seat_side_brackets', 'five_point_harness_tier'],
    steering_cockpit: ['billet_pedal_box', 'wheel_spin'],
    stinger_bumper: ['stinger_bumper_armor', 'winch_drum_spin'],
    transmission_drivetrain: ['gearbox_housing', 'input_shaft_spin', 'driveshaft_spin'],
    fuel_power_pack: ['fuel_cell_body', 'surge_pump_tier', 'plumbing_lines_tier'],
    forced_induction_plumbing: ['intercooler_core_tier', 'charge_piping_tier', 'hardlines_loom_tier', 'turbo_impeller_spin'],
    underbody_armor_sway: ['skid_belly_pan_tier', 'sway_bar_tier', 'steering_shaft_spin'],
    race_dashboard: ['dash_cowl_tier', 'gauge_cluster_tier', 'switch_panel_tier'],
    lighting_windshield: ['windshield_frame_tier', 'headlights_tier', 'taillights_tier', 'wiper_left_spin', 'wiper_right_spin'],
    body_shell_panels: ['body_hood_fenders', 'wheel_well_liners', 'body_doors_roof'],
    aero_rear_bumper: ['rear_bumper_diffuser', 'aero_wing_tier', 'splitter_skirts_tier'],
    offroad_trim_kit: ['rock_sliders_tier', 'roof_rack_led_tier', 'snorkel_trim_tier'],
    tractor_fel_loader: ['fel_subframe_towers', 'fel_boom_pivot', 'fel_bucket_pivot', 'fel_cylinders_tier'],
    tractor_3pt_pto: ['hitch_rockshaft_housing', 'hitch_linkage_pivot', 'pto_shaft_spin'],
    excavator_track_drive: ['track_carbody_slew', 'track_grousers_left', 'track_grousers_right', 'sprocket_left_spin', 'sprocket_right_spin', 'dozer_blade_pivot'],
    excavator_boom_bucket: ['excavator_boom_pivot', 'excavator_stick_pivot', 'excavator_bucket_pivot', 'excavator_fourbar_linkage'],
    tractor_complete_v8: ['tractor_chassis_hood', 'tractor_cab_rops', 'tractor_front_loader', 'tractor_rear_hitch', 'tractor_wheels_spin', 'tractor_beacon_spin'],
    excavator_complete_v8: ['excavator_undercarriage', 'excavator_house_slew', 'excavator_boom_assembly', 'excavator_beacon_spin'],
    vehicle_complete_v8: ['vehicle_chassis_frame', 'vehicle_powertrain_bay', 'vehicle_cockpit_interior', 'vehicle_body_shell', 'vehicle_wheels_spin', 'vehicle_fans_spin'],
    keytar_keybed_deck: ['keybed_aluminum_frame', 'keybed_dsp_pcb_tier', 'keybed_keys_tier', 'keybed_control_deck'],
    keytar_neck_ribbon: ['neck_shell_tier', 'neck_ribbon_hardware', 'neck_mod_wheel_spin'],
    keytar_synth_v2: ['keytar_chassis_tub', 'keytar_dsp_electronics', 'keytar_keybed_assembly', 'keytar_bezel_and_neck', 'keytar_control_deck'],
    tower_rf_array: ['rf_mount_steel', 'rf_mimo_panels', 'rf_microwave_drums'],
    tower_bts_compound: ['bts_concrete_shelter', 'bts_icebridge_hvac', 'bts_backup_generator'],
    radio_tower_v2: ['tower_mast_structure', 'tower_faa_beacon', 'tower_5g_head_array', 'tower_bts_shelter_compound'],
    lighthouse_fresnel_lantern: ['lantern_glazed_room', 'lantern_cupola_dome', 'fresnel_lens_spin'],
    lighthouse_spiral_stair: ['spiral_cast_iron_treads', 'spiral_brass_handrail', 'clockwork_weight_tier'],
    lighthouse_beacon_v2: ['lighthouse_plinth_cottage', 'lighthouse_daymark_shaft', 'lighthouse_spiral_stair_interior', 'lighthouse_lantern_cupola', 'lighthouse_fresnel_spin'],
    holiday_roast_turkey: ['roaster_enamel_pan', 'roast_turkey_bird', 'roaster_foil_tent'],
    holiday_pies_sides: ['serving_board_tier', 'holiday_dishes_tier'],
    heritage_oven_feast_v2: ['oven_chassis_cooktop', 'oven_convection_fan_spin', 'oven_lower_rack', 'oven_hinged_door_pivot'],
    vtol_fuselage_cockpit: ['vtol_composite_hull', 'vtol_canopy_glass', 'vtol_cockpit_avionics', 'vtol_cargo_ramp'],
    vtol_wing_empennage: ['vtol_airfoil_skin', 'vtol_flaperons_controls', 'vtol_titanium_wingbox'],
    vtol_tilt_nacelle: ['nacelle_tilt_pivot', 'nacelle_rotor_spin'],
    vtol_landing_gear: ['gear_keel_bulkhead', 'gear_oleo_bogies'],
    vtol_turbine_core: ['turbine_gearbox_block', 'turbine_outer_shroud', 'turbine_compressor_port', 'turbine_compressor_stbd'],
    vtol_mission_pod: ['mission_flir_satcom', 'mission_pylon_payloads'],
    vtol_aircraft_v2: ['vtol_fuselage_tier', 'vtol_wing_empennage_tier', 'vtol_tilt_nacelles_tier', 'vtol_landing_gear_tier', 'vtol_turbine_core_tier', 'vtol_mission_avionics_tier'],
    heli_rotor_swashplate: ['heli_swashplate_servos', 'heli_main_rotor_spin', 'heli_coaxial_upper_spin'],
    heli_tail_antitorque: ['heli_tailboom_structure', 'heli_antitorque_rotor_spin'],
    heli_cabin_fuselage: ['heli_cabin_shell', 'heli_cockpit_interior', 'heli_sliding_doors'],
    heli_skids_mission: ['heli_landing_skids', 'heli_mission_hardpoints'],
    helicopter_complete_v2: ['heli_cabin_tier', 'heli_main_rotor_tier', 'heli_tail_antitorque_tier', 'heli_skids_mission_tier', 'heli_main_rotor_spin'],
    moto_wheel_brake: ['moto_wheel_spin'],
    moto_usd_fork: ['moto_fork_assembly'],
    moto_chassis_powertrain: ['moto_trellis_frame', 'moto_engine_exhaust'],
    moto_fairing_ergo: ['moto_body_fairings', 'moto_rider_pillion_saddle'],
    motorcycle_complete_v2: ['moto_chassis_tier', 'moto_fairing_tier', 'moto_front_end_pivot', 'moto_front_wheel_spin', 'moto_rear_wheel_spin'],
    torii_shimenawa_suzu: ['shimenawa_rope_tier', 'shide_streamers_sway', 'suzu_bell_pendulum'],
    torii_guardians_lantern: ['guardian_pedestal_tier', 'guardian_statues_tier', 'shrine_lantern_tier'],
    torii_shrine_v2: ['torii_precinct_base', 'torii_arch_colonnade', 'torii_shimenawa_suzu_tier', 'torii_guardians_lanterns_tier'],
    stair_trick_mechanism: ['stair_notched_stringers', 'stair_pivoting_treads', 'stair_actuator_linkage'],
    stair_balustrade_newel: ['newel_post_column', 'balustrade_spindles_rail', 'newel_crystal_finial'],
    staircase_system_v2: ['stair_support_structure', 'stair_treads_tier', 'stair_balustrade_rails', 'stair_newel_finials'],
    lumina_recessed_puck: ['puck_heatsink_canister', 'puck_torsion_clips', 'puck_gimbal_optics'],
    lumina_lantern_dimmer: ['lantern_cage_housing', 'lantern_optics_core', 'wall_dimmer_station'],
    luminaire_fixture_v2: ['lumina_mast_structure', 'lumina_emitter_heads', 'lumina_optics_glow', 'lumina_volumetric_beams'],
    elevator_cop_console: ['cop_faceplate_chassis', 'cop_pushbutton_matrix', 'cop_braille_service_tier'],
    elevator_sling_sheave: ['sling_crosshead_frame', 'hoistway_guide_rails', 'traction_sheave_spin', 'counterweight_assembly'],
    elevator_hoistway_v2: ['elevator_cab_enclosure', 'elevator_actuating_doors', 'elevator_cop_interior', 'elevator_sling_hoistway', 'elevator_traction_sheave_spin'],
    trex_skull_jaw: ['skull_cranium_tier', 'jaw_mandible_pivot', 'skull_dentition_tier'],
    trex_hindlimb_talon: ['hindlimb_pelvic_mount', 'hindlimb_leg_chain', 'hindlimb_tridactyl_pes'],
    trex_creature_v2: ['trex_torso_pelvis_tier', 'trex_neck_head_tier', 'trex_jaw_pivot', 'trex_tail_tier', 'trex_hindlimbs_ik_tier', 'trex_forelimbs_tier'],
    brachio_head_neck: ['brachio_neck_base_pivot', 'brachio_neck_upper_pivot', 'brachio_crested_head_group', 'brachio_jaw_pivot'],
    brachio_columnar_leg: ['brachio_leg_single'],
    brachiosaurus_creature_v2: ['brachio_torso_tier', 'brachio_neck_head_tier', 'brachio_head_pivot', 'brachio_jaw_pivot', 'brachio_tail_tier', 'brachio_columnar_legs_tier'],
    flower_planter_v2: ['planter_base_stand_tier', 'planter_vessel_shell_tier', 'planter_gravel_drainage_tier', 'planter_soil_substrate_tier', 'planter_botanical_flora_tier'],
    keypad_lock_v2: ['keypad_backplate_tier', 'keypad_electronics_pcb_tier', 'keypad_deadbolt_actuator_tier', 'keypad_housing_bezel_tier', 'keypad_tactile_matrix_tier'],
    apple_tree_v2: ['apple_tree_ground_mound_tier', 'apple_tree_trunk_boughs_tier', 'apple_tree_canopy_foliage_tier', 'apple_tree_fruit_harvest_tier'],
  };

  const allVehicleAssetIds = [
    'vehicle_complete_v8',
    'hub_upright',
    'chassis_frame',
    'suspension_corner',
    'steering_rack',
    'big_brake_kit',
    'locking_diff_axle',
    'crate_engine',
    'exhaust_headers',
    'racing_radiator',
    'racing_seat',
    'steering_cockpit',
    'stinger_bumper',
    'transmission_drivetrain',
    'fuel_power_pack',
    'forced_induction_plumbing',
    'underbody_armor_sway',
    'race_dashboard',
    'lighting_windshield',
    'body_shell_panels',
    'aero_rear_bumper',
    'offroad_trim_kit',
    'tractor_fel_loader',
    'tractor_3pt_pto',
    'excavator_track_drive',
    'excavator_boom_bucket',
    'tractor_complete_v8',
    'excavator_complete_v8',
    'keytar_keybed_deck',
    'keytar_neck_ribbon',
    'keytar_synth_v2',
    'tower_rf_array',
    'tower_bts_compound',
    'radio_tower_v2',
    'lighthouse_fresnel_lantern',
    'lighthouse_spiral_stair',
    'lighthouse_beacon_v2',
    'holiday_roast_turkey',
    'holiday_pies_sides',
    'heritage_oven_feast_v2',
    'vtol_fuselage_cockpit',
    'vtol_wing_empennage',
    'vtol_tilt_nacelle',
    'vtol_landing_gear',
    'vtol_turbine_core',
    'vtol_mission_pod',
    'vtol_aircraft_v2',
    'heli_rotor_swashplate',
    'heli_tail_antitorque',
    'heli_cabin_fuselage',
    'heli_skids_mission',
    'helicopter_complete_v2',
    'moto_wheel_brake',
    'moto_usd_fork',
    'moto_chassis_powertrain',
    'moto_fairing_ergo',
    'motorcycle_complete_v2',
    'torii_shimenawa_suzu',
    'torii_guardians_lantern',
    'torii_shrine_v2',
    'stair_trick_mechanism',
    'stair_balustrade_newel',
    'staircase_system_v2',
    'lumina_recessed_puck',
    'lumina_lantern_dimmer',
    'luminaire_fixture_v2',
    'elevator_cop_console',
    'elevator_sling_sheave',
    'elevator_hoistway_v2',
    'trex_skull_jaw',
    'trex_hindlimb_talon',
    'trex_creature_v2',
    'brachio_head_neck',
    'brachio_columnar_leg',
    'brachiosaurus_creature_v2',
    'flower_planter_v2',
    'keypad_lock_v2',
    'apple_tree_v2',
  ] as const;

  for (const assetId of allVehicleAssetIds) {
    const def = getCustomParametricAsset(assetId);
    assert.equal(def.id, assetId);
    assert.ok(def.sliders.length >= 6, `${assetId} should expose at least 6 dedicated mechanical sliders`);
    assert.ok(def.presets.length >= 3, `${assetId} should expose at least 3 presets`);

    for (const preset of def.presets) {
      const generated = def.generate(preset.recipe, dummyMats, false);
      const wrap = new THREE.Group();
      wrap.add(generated.root);
      groundAssetRoot(wrap, 0);
      const colliders = synthesizeColliders(wrap, preset.recipe);
      const audit = runSanityGateAudit(wrap, colliders);

      assert.equal(
        audit.overall,
        'PASS',
        `${assetId}/${preset.id} failed Sanity Gate: ${JSON.stringify(audit.checks.filter((c) => c.status !== 'PASS'))}`,
      );
      assert.ok(audit.triangles > 300 && audit.triangles < 65000, `${assetId}/${preset.id} tris=${audit.triangles}`);
      assert.ok(audit.drawCalls <= 48, `${assetId}/${preset.id} drawCalls=${audit.drawCalls}`);

      for (const reqName of requiredSubGroups[assetId] ?? []) {
        const found = generated.root.getObjectByName(reqName);
        assert.ok(Boolean(found), `${assetId}/${preset.id} missing named sub-group "${reqName}"`);
      }

      const code = generateStandaloneThreeModule(preset.recipe, colliders);
      assert.ok(code.includes("import * as THREE from 'three';"));
      assert.ok(!code.includes('Math.random'));
      assert.ok(code.includes('groundGroupAtZero(root);'));

      if (assetId === 'body_shell_panels') {
        const hp = generated.root.userData.vehicleHardpoints as { tireClearance?: { minArchRadiusM: number } } | undefined;
        const archR = generated.root.userData.computedArchRadiusM as number | undefined;
        assert.ok(Boolean(hp?.tireClearance), 'body_shell_panels must attach vehicleHardpoints.tireClearance');
        assert.ok(
          typeof archR === 'number' && archR >= (hp?.tireClearance?.minArchRadiusM ?? 0),
          `body_shell_panels archR (${archR}) must clear swept envelope (${hp?.tireClearance?.minArchRadiusM})`,
        );
      }

      generated.dispose();
    }
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('Theropod T-Rex digitigrade analytical IK preserves exact bone lengths, Z-folded forward-knee / elevated-rear-hock anatomy, and VRM rider/scout anchors', () => {
  const hip = new THREE.Vector3(0.22, 1.24, -0.04);
  const footGround = new THREE.Vector3(0.28, 0.0, 0.11);
  const sol = solveTrexDigitigradeLegIK({
    hipPos: hip,
    footGroundTarget: footGround,
    lenFemur: 0.56,
    lenTibia: 0.62,
    lenMetatarsus: 0.36,
    footSoleHeightM: 0.058,
    swingLift01: 0,
  });

  assert.equal(sol.reachable, true, 'Standard T-Rex hunter stance must lie comfortably inside analytical IK envelope');
  assert.ok(Math.abs(sol.hip.distanceTo(sol.knee) - 0.56) < 1e-4, 'Femur length must remain invariant within 0.1mm');
  assert.ok(Math.abs(sol.knee.distanceTo(sol.ankle) - 0.62) < 1e-4, 'Tibia length must remain invariant within 0.1mm');
  assert.ok(Math.abs(sol.ankle.distanceTo(sol.footBall) - 0.36) < 1e-3, 'Arctometatarsus length must remain invariant');
  assert.ok(sol.knee.z > sol.hip.z && sol.knee.z > sol.ankle.z, 'Theropod knee must fold forward (+Z) ahead of both hip and ankle');
  assert.ok(sol.ankle.y > sol.footBall.y + 0.25 && sol.ankle.z < sol.footBall.z, 'Theropod hock ankle must stay elevated above and behind (-Z) toe ball');
  assert.ok(Math.abs(sol.footGround.y) < 1e-5, 'Planted tridactyl sole must contact y = 0');

  const trexDef = getCustomParametricAsset('trex_creature_v2');
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x4c543e }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x333a2c }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xe09f3e }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };
  const saddled = trexDef.generate(trexDef.presets[3].recipe, dummyMats, false);
  assert.ok(Boolean(saddled.root.getObjectByName('trex_expedition_saddle')), 'Saddled Expedition Mount preset must build physical saddle mesh');
  assert.ok(saddled.vrmAnchors?.some((a) => a.role === 'sit_bone' && a.occupant === 'rider'), 'T-Rex must expose rider VRM sit_bone anchor');
  assert.ok(saddled.vrmAnchors?.some((a) => a.role === 'passenger_sit_bone' && a.occupant === 'pillion'), 'T-Rex must expose rear scout VRM passenger_sit_bone anchor');
  // Verify watertight outward winding (positive signed volume) of buildLoftedAnatomicalShell
  const shell = buildLoftedAnatomicalShell(
    [
      { z: -0.2, yCenter: 0, halfWidth: 0.18, halfHeightTop: 0.16, halfHeightBottom: 0.14, boxiness: 0.3 },
      { z: 0.25, yCenter: 0.04, halfWidth: 0.22, halfHeightTop: 0.20, halfHeightBottom: 0.18, boxiness: 0.35 },
      { z: 0.65, yCenter: 0.02, halfWidth: 0.11, halfHeightTop: 0.12, halfHeightBottom: 0.10, boxiness: 0.2 },
    ],
    16,
  );
  const sPos = shell.getAttribute('position');
  const sIdx = shell.getIndex()!;
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const cr = new THREE.Vector3();
  let signedVol6 = 0;
  for (let i = 0; i < sIdx.count; i += 3) {
    p0.fromBufferAttribute(sPos, sIdx.getX(i));
    p1.fromBufferAttribute(sPos, sIdx.getX(i + 1));
    p2.fromBufferAttribute(sPos, sIdx.getX(i + 2));
    cr.crossVectors(p1, p2);
    signedVol6 += p0.dot(cr);
  }
  assert.ok(signedVol6 > 0.02, `buildLoftedAnatomicalShell must emit strictly positive outward signed volume (got ${signedVol6})`);
  shell.dispose();

  saddled.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('Brachiosaurus 4-leg columnar quadruped analytical IK enforces taller forelimbs, opposite elbow/knee flexion, grounded soles, and Canopy Howdah VRM anchors', () => {
  const frontSol = solveBrachioColumnarLegIK({
    socketPos: new THREE.Vector3(0.42, 1.86, 0.54),
    footGroundTarget: new THREE.Vector3(0.44, 0, 0.72),
    lenUpper: 0.88,
    lenLower: 0.88,
    footHeightM: 0.16,
    isFront: true,
  });
  const rearSol = solveBrachioColumnarLegIK({
    socketPos: new THREE.Vector3(0.39, 1.38, -0.82),
    footGroundTarget: new THREE.Vector3(0.41, 0, -0.90),
    lenUpper: 0.66,
    lenLower: 0.62,
    footHeightM: 0.16,
    isFront: false,
  });

  assert.equal(frontSol.reachable, true, 'Front columnar pillar stance must lie inside IK reach');
  assert.equal(rearSol.reachable, true, 'Rear columnar pillar stance must lie inside IK reach');
  assert.ok(Math.abs(frontSol.socket.distanceTo(frontSol.midJoint) - 0.88) < 1e-4, 'Forelimb humerus length must stay exact');
  assert.ok(Math.abs(frontSol.midJoint.distanceTo(frontSol.ankle) - 0.88) < 1e-4, 'Forelimb radius/ulna length must stay exact');
  assert.ok(Math.abs(rearSol.socket.distanceTo(rearSol.midJoint) - 0.66) < 1e-4, 'Hindlimb femur length must stay exact');
  assert.ok(Math.abs(rearSol.midJoint.distanceTo(rearSol.ankle) - 0.62) < 1e-4, 'Hindlimb tibia length must stay exact');
  assert.ok(frontSol.midJoint.z < (frontSol.socket.z + frontSol.ankle.z) * 0.5, 'Forelimb elbow must bow subtly backward (-Z)');
  assert.ok(rearSol.midJoint.z > (rearSol.socket.z + rearSol.ankle.z) * 0.5, 'Hindlimb knee must bow subtly forward (+Z)');
  assert.ok(Math.abs(frontSol.footGround.y) < 1e-5 && Math.abs(rearSol.footGround.y) < 1e-5, 'Planted columnar soles must rest at y = 0');

  const brachioDef = getCustomParametricAsset('brachiosaurus_creature_v2');
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x6f695a }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x4d493e }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xc7bba0 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };
  const howdahPreset = brachioDef.generate(brachioDef.presets[3].recipe, dummyMats, false);
  assert.ok(Boolean(howdahPreset.root.getObjectByName('brachio_canopy_howdah')), 'Saddled Canopy Howdah preset must build physical howdah deck');
  assert.ok(howdahPreset.vrmAnchors?.some((a) => a.role === 'sit_bone' && a.occupant === 'rider'), 'Brachiosaurus must expose mahout rider VRM sit_bone');
  assert.ok(howdahPreset.vrmAnchors?.some((a) => a.role === 'passenger_sit_bone' && a.occupant === 'pillion'), 'Brachiosaurus must expose canopy observer VRM passenger_sit_bone');

  // Verify buildOrientedAnatomicalTube emits strictly outward-wound watertight signed volume
  const neckTube = buildOrientedAnatomicalTube(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.7, 0.3),
      new THREE.Vector3(0.1, 1.5, 0.5),
    ]),
    14,
    14,
    (u) => THREE.MathUtils.lerp(0.28, 0.14, u),
  );
  const tPos = neckTube.getAttribute('position');
  const tIdx = neckTube.getIndex()!;
  const tp0 = new THREE.Vector3();
  const tp1 = new THREE.Vector3();
  const tp2 = new THREE.Vector3();
  const tcr = new THREE.Vector3();
  let tubeSignedVol6 = 0;
  for (let i = 0; i < tIdx.count; i += 3) {
    tp0.fromBufferAttribute(tPos, tIdx.getX(i));
    tp1.fromBufferAttribute(tPos, tIdx.getX(i + 1));
    tp2.fromBufferAttribute(tPos, tIdx.getX(i + 2));
    tcr.crossVectors(tp1, tp2);
    tubeSignedVol6 += tp0.dot(tcr);
  }
  assert.ok(tubeSignedVol6 > 0.5, `buildOrientedAnatomicalTube must emit strictly positive outward signed volume (got ${tubeSignedVol6})`);
  neckTube.dispose();

  howdahPreset.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('Universal Engine Law: every dinosaur and rideable creature passes 6-point VRM Rider Sanity Gate, fails if sit_bone is stripped, and embeds zero-geometry VRM_ANCHOR_* sockets into GLB export', () => {
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x6f695a }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x4d493e }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xc7bba0 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };

  // Collect every dinosaur preset + every creature_ik family preset
  const brachioDef = getCustomParametricAsset('brachiosaurus_creature_v2');
  const trexDef = getCustomParametricAsset('trex_creature_v2');
  const creatureFamily = FAMILY_DEFINITIONS.find((f) => f.id === 'creature_ik')!;
  const allRideableRecipes = [
    ...brachioDef.presets.map((p) => p.recipe),
    ...trexDef.presets.map((p) => p.recipe),
    ...creatureFamily.presets.map((p) => p.recipe),
  ];

  assert.ok(allRideableRecipes.length >= 10, 'Expected at least 10 rideable dino/creature presets to audit');

  for (const recipe of allRideableRecipes) {
    assert.equal(
      getRequiredVrmMountKind(recipe),
      'creature',
      `${recipe.presetId} must be classified as a mandatory rideable creature by the engine rule`,
    );

    const gen = generateAssetForRecipe(recipe, dummyMats, false);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const groundOffset = groundAssetRootWithOffset(wrap, 0);
    const colliders = synthesizeColliders(wrap, recipe, gen.terrainConfig);
    const groundedAnchors = offsetVrmAnchors(gen.vrmAnchors ?? recipe.vrmAnchors, groundOffset);

    const report = runSanityGateAudit(wrap, colliders, {
      recipe,
      vrmAnchors: groundedAnchors,
    });
    const vrmCheck = report.checks.find((c) => c.id === 'vrm_rider');
    assert.ok(vrmCheck, `${recipe.presetId} audit must include Check #6 (vrm_rider)`);
    assert.equal(
      vrmCheck.status,
      'PASS',
      `${recipe.presetId} must PASS VRM Rider Sanity Gate, got ${vrmCheck.status}: ${vrmCheck.detail}`,
    );

    // Stripping sit_bone MUST fail Check #6 and overall Sanity Gate
    const stripped = groundedAnchors.filter((a) => a.role !== 'sit_bone');
    const failedReport = runSanityGateAudit(wrap, colliders, {
      recipe,
      vrmAnchors: stripped,
    });
    const failedVrmCheck = failedReport.checks.find((c) => c.id === 'vrm_rider');
    assert.equal(failedVrmCheck?.status, 'FAIL', `${recipe.presetId} missing sit_bone MUST trigger vrm_rider FAIL`);
    assert.equal(failedReport.overall, 'FAIL', `${recipe.presetId} missing sit_bone MUST fail overall Sanity Gate`);

    // Verify clean GLB export group embeds zero-geometry VRM_ANCHOR_* Object3D sockets
    let srcMeshes = 0;
    wrap.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && !o.userData.isDialProxy) srcMeshes++;
    });
    const exportGroup = buildCleanGlbExportGroup(wrap, groundedAnchors);
    let exportMeshes = 0;
    exportGroup.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) exportMeshes++;
    });
    assert.equal(exportMeshes, srcMeshes, `${recipe.presetId} VRM sockets in GLB must add 0 extra geometry meshes`);
    const vrmFolder = exportGroup.getObjectByName('VRM_Anchors');
    assert.ok(vrmFolder, `${recipe.presetId} GLB export must contain VRM_Anchors socket container`);
    assert.equal(
      vrmFolder.children.length,
      groundedAnchors.length,
      `${recipe.presetId} VRM_Anchors must embed all ${groundedAnchors.length} grounded sockets`,
    );
    const sitAnchor = groundedAnchors.find((a) => a.role === 'sit_bone')!;
    const sitNode = vrmFolder.getObjectByName(`VRM_ANCHOR_${sitAnchor.id}`);
    assert.ok(sitNode, `${recipe.presetId} GLB export must contain VRM_ANCHOR_${sitAnchor.id}`);
    assert.equal(sitNode.userData.role, 'sit_bone');
    assert.ok(Math.abs(sitNode.position.y - sitAnchor.position[1]) < 1e-4);

    gen.dispose();
  }

  // Standalone anatomical sub-parts are not full mounts and should not fail missing sit_bone
  for (const subId of ['brachio_head_neck', 'brachio_columnar_leg', 'trex_skull_jaw', 'trex_limbs_tail']) {
    const subDef = getCustomParametricAsset(subId);
    assert.equal(getRequiredVrmMountKind(subDef.presets[0].recipe), null, `Sub-part ${subId} should not require rider seat`);
    const subCheck = auditVrmRidingAnchors([], new THREE.Box3(), subDef.presets[0].recipe);
    assert.equal(subCheck.status, 'PASS');
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('Procedural Flower Planter (all 4 vessel archetypes + 2 standalone sub-parts) passes 6-point Sanity Gate, emits finite outward botanical normals, and routes rim-draping trailing vines with zero vessel or floor clipping', () => {
  // 1. Validate sculpted petal & leaf BufferGeometries emit finite unit upward-facing normals
  const petal = buildCurvedPetalGeo(0.056, 0.044, 0.011, 0.28);
  const pNorm = petal.getAttribute('normal');
  assert.ok(pNorm && pNorm.count > 10, 'Curved petal must have computed normals');
  let avgNy = 0;
  for (let i = 0; i < pNorm.count; i++) {
    const nx = pNorm.getX(i);
    const ny = pNorm.getY(i);
    const nz = pNorm.getZ(i);
    const len = Math.hypot(nx, ny, nz);
    assert.ok(Number.isFinite(len) && Math.abs(len - 1) < 1e-3, 'Petal normal must be finite unit length');
    avgNy += ny;
  }
  assert.ok(avgNy / pNorm.count > 0.35, 'Curved petal top surface must orient outward (+Y)');
  petal.dispose();

  const leaf = buildSculptedLeafGeo(0.14, 0.068, 0.042, 0.011, true);
  const lNorm = leaf.getAttribute('normal');
  assert.ok(lNorm && lNorm.count > 15, 'Sculpted cordate leaf must have computed normals');
  for (let i = 0; i < lNorm.count; i++) {
    const len = Math.hypot(lNorm.getX(i), lNorm.getY(i), lNorm.getZ(i));
    assert.ok(Number.isFinite(len) && Math.abs(len - 1) < 1e-3, 'Leaf normal must be finite unit length');
  }
  leaf.dispose();

  // 2. Validate trailing vine trajectories clear vessel rim and stay strictly above y = 0 for both round and rectangular vessels
  const dummyMat = new THREE.MeshStandardMaterial({ color: 0x888888 });
  for (const style of [0, 1, 2, 3]) {
    const disposables: Array<{ dispose: () => void }> = [];
    const rig = buildPlanterVesselAssembly({
      vesselStyle: style,
      widthM: 0.46,
      heightM: 0.38,
      wallThicknessM: 0.026,
      seed: 7301 + style,
      vesselMat: dummyMat,
      trimMat: dummyMat,
      soilMat: dummyMat,
      pebbleMat: dummyMat,
      mossMat: dummyMat,
      disposables,
    });
    for (let v = 0; v < 5; v++) {
      const curve = buildTrailingVineSpline(rig, v, 5, 7301 + style);
      const pts = curve.getPoints(24);
      const maxY = Math.max(...pts.map((p) => p.y));
      const minY = Math.min(...pts.map((p) => p.y));
      assert.ok(maxY > rig.rimHeightM + 0.015, `Style ${style} vine ${v} must crest above vessel rim (${rig.rimHeightM})`);
      assert.ok(minY >= 0.04, `Style ${style} vine ${v} must stay >= 4cm above y=0 floor (got ${minY})`);
      const tip = pts[pts.length - 1];
      if (rig.isRectangular) {
        assert.ok(
          Math.abs(tip.x) > rig.outerRimRadiusX + 0.01 || Math.abs(tip.z) > rig.outerRimRadiusZ + 0.01,
          `Style ${style} rectangular vine ${v} tip must clear exterior trough wall`,
        );
      } else {
        const tipR = Math.hypot(tip.x, tip.z);
        assert.ok(
          tipR > rig.outerRimRadiusX + 0.015,
          `Style ${style} circular vine ${v} tip radius (${tipR.toFixed(3)}) must clear outer rim (${rig.outerRimRadiusX.toFixed(3)})`,
        );
      }
    }
    disposables.forEach((d) => d.dispose());
  }
  dummyMat.dispose();

  // 3. Audit all presets of flower_planter_v2 and both standalone sub-parts
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xb96543 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x3f3b36 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xe15b64 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };

  for (const id of ['flower_planter_v2', 'planter_vessel_pot', 'planter_botanical_bouquet'] as const) {
    const def = getCustomParametricAsset(id);
    assert.equal(def.id, id);
    assert.ok(def.presets.length >= 3, `${id} must expose at least 3 presets`);
    for (const preset of def.presets) {
      const gen = def.generate(preset.recipe, dummyMats, false);
      const wrap = new THREE.Group();
      wrap.add(gen.root);
      const groundOffset = groundAssetRootWithOffset(wrap, 0);
      const colliders = synthesizeColliders(wrap, preset.recipe);
      const groundedAnchors = offsetVrmAnchors(gen.vrmAnchors ?? preset.recipe.vrmAnchors, groundOffset);
      const audit = runSanityGateAudit(wrap, colliders, {
        recipe: preset.recipe,
        vrmAnchors: groundedAnchors,
      });
      assert.equal(
        audit.overall,
        'PASS',
        `${id}/${preset.id} failed Sanity Gate: ${JSON.stringify(audit.checks.filter((c) => c.status !== 'PASS'))}`,
      );
      assert.ok(audit.drawCalls <= 48, `${id}/${preset.id} drawCalls=${audit.drawCalls} exceeded 48`);
      assert.ok(audit.triangles > 300 && audit.triangles < 65000, `${id}/${preset.id} tris=${audit.triangles}`);
      assert.ok(
        groundedAnchors.some((a) => a.role === 'hand_grip_l') && groundedAnchors.some((a) => a.role === 'hand_grip_r'),
        `${id}/${preset.id} should expose L/R VRM carry grip anchors`,
      );
      // Exercise live update & poke impulse cleanly
      gen.update(0.016, 1.25, 0.12, new THREE.Vector3(0.4, 0, 0.2));
      gen.applyImpulse?.('poke', new THREE.Vector3(0, 0.4, 0), new THREE.Vector3(1, 0, 0));
      gen.update(0.016, 1.27, 0.0, new THREE.Vector3(0, 0, 0));
      gen.dispose();
    }
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('Customizable Keypad Lock logic enforces custom PIN entry, security lockout countdown, auto-relock, deadbolt retraction, and passes 6-point Sanity Gate across all 4 styles + sub-part', () => {
  const lock = createKeypadLockController({
    targetPin: '4289',
    maxAttempts: 2,
    lockoutSec: 5,
    autoRelockSec: 4,
  });

  assert.equal(lock.getStatus(), 'LOCKED');
  assert.equal(lock.getBoltExtended01(), 1);

  // Wrong attempt #1 -> denied, 1 try left
  lock.pressKey('1');
  lock.pressKey('1');
  lock.pressKey('1');
  const bad1 = lock.pressKey('1');
  assert.equal(bad1.event, 'denied');
  assert.equal(lock.getSnapshot().attemptsRemaining, 1);

  // Wrong attempt #2 -> triggers security LOCKOUT
  lock.pressKey('9');
  lock.pressKey('9');
  lock.pressKey('9');
  const bad2 = lock.pressKey('9');
  assert.equal(bad2.event, 'lockout');
  assert.equal(lock.getStatus(), 'LOCKOUT');
  assert.equal(lock.pressKey('4').event, 'ignored', 'Keys must be blocked during active lockout');

  // Advance timer past 5s lockout -> auto-clears back to LOCKED
  for (let i = 0; i < 60; i++) lock.step(0.1);
  assert.equal(lock.getStatus(), 'LOCKED');

  // Set custom 5-digit PIN & verify unlock + deadbolt retraction + auto-relock
  const setRes = lock.setTargetPin('51902');
  assert.equal(setRes.ok, true);
  assert.equal(lock.getSnapshot().targetPin, '51902');
  lock.pressKey('5');
  lock.pressKey('1');
  lock.pressKey('9');
  lock.pressKey('0');
  const ok = lock.pressKey('2');
  assert.equal(ok.event, 'unlocked');
  assert.equal(lock.getStatus(), 'UNLOCKED');
  for (let i = 0; i < 15; i++) lock.step(0.05);
  assert.ok(lock.getBoltExtended01() < 0.08, 'Deadbolt must retract smoothly on unlock');

  // Advance past 4s auto-relock timer -> re-engages deadbolt
  for (let i = 0; i < 50; i++) lock.step(0.1);
  assert.equal(lock.getStatus(), 'LOCKED');
  assert.ok(lock.getBoltExtended01() > 0.92, 'Deadbolt must re-extend on auto-relock');

  // Verify 3D interactive bridge & Sanity Gate on keypad_lock_v2 + solenoid sub-part
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xb7c0cc }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x1a1f28 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0x38bdf8 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };
  for (const id of ['keypad_lock_v2', 'keypad_deadbolt_solenoid'] as const) {
    const def = getCustomParametricAsset(id);
    for (const preset of def.presets) {
      const gen = def.generate(preset.recipe, dummyMats, false);
      const wrap = new THREE.Group();
      wrap.add(gen.root);
      const off = groundAssetRootWithOffset(wrap, 0);
      const col = synthesizeColliders(wrap, preset.recipe);
      const audit = runSanityGateAudit(wrap, col, {
        recipe: preset.recipe,
        vrmAnchors: offsetVrmAnchors(gen.vrmAnchors ?? preset.recipe.vrmAnchors, off),
      });
      assert.equal(audit.overall, 'PASS', `${id}/${preset.id} failed Sanity Gate`);
      assert.ok(audit.drawCalls <= 48, `${id}/${preset.id} drawCalls=${audit.drawCalls}`);
      if (id === 'keypad_lock_v2') {
        assert.ok(gen.interactiveBridge, 'keypad_lock_v2 must expose interactiveBridge');
        gen.interactiveBridge.dispatchAction('demo_unlock');
        assert.equal(gen.interactiveBridge.getState().kind, 'keypad_lock');
        assert.equal((gen.interactiveBridge.getState() as { status: string }).status, 'UNLOCKED');
        gen.interactiveBridge.dispatchAction('lock_now');
        assert.equal((gen.interactiveBridge.getState() as { status: string }).status, 'LOCKED');
      }
      gen.dispose();
    }
  }
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('Orchard Apple Tree drops apples with gravity & ground bounce, collects fallen apples as food (+kcal/eat/regrow), and passes 6-point Sanity Gate across all 4 varieties + harvest crate', () => {
  const orchard = createAppleOrchardController({
    anchorPositions: [
      [0.5, 2.2, 0.3],
      [-0.6, 2.4, 0.2],
      [0.2, 2.1, -0.5],
      [-0.4, 2.3, -0.4],
      [0.7, 2.0, -0.1],
      [-0.2, 2.5, 0.6],
    ],
    appleRadiusM: 0.072,
    variety: 'honeycrisp',
    seed: 8201,
    initialGroundedCount: 1,
    autoDropIntervalSec: 0,
  });

  assert.equal(orchard.getSnapshot().attachedCount, 5);
  assert.equal(orchard.getSnapshot().groundedCount, 1);

  // Shake tree -> detaches 3 ripe apples into falling state
  const shake = orchard.shakeTree(3);
  assert.equal(shake.dropped, 3);
  assert.equal(orchard.getSnapshot().fallingCount, 3);

  // Simulate 3.5 seconds of gravity, ground bounce, and turf friction
  for (let i = 0; i < 140; i++) {
    orchard.step(0.025, 0.2, 0);
  }
  const snapAfterDrop = orchard.getSnapshot();
  assert.equal(snapAfterDrop.fallingCount, 0, 'All dropped apples must settle cleanly on the grass');
  assert.equal(snapAfterDrop.groundedCount, 4, '1 initial + 3 shaken apples must be grounded and collectible');
  for (const a of orchard.getApples()) {
    if (a.state === 'grounded') {
      assert.ok(a.pos[1] >= 0.071, `Grounded apple must rest above y=0 (got y=${a.pos[1]})`);
    }
  }

  // Collect all fallen apples into Food Bag & eat one
  const gathered = orchard.collectAllFallen();
  assert.equal(gathered.collected, 4);
  assert.equal(orchard.getSnapshot().collectedCount, 4);
  assert.equal(orchard.getSnapshot().totalKcal, 4 * 95);

  const beforeHunger = orchard.getSnapshot().hungerMeter01;
  const ate = orchard.eatApple();
  assert.equal(ate.eaten, true);
  assert.equal(orchard.getSnapshot().collectedCount, 3);
  assert.equal(orchard.getSnapshot().eatenCount, 1);
  assert.ok(orchard.getSnapshot().hungerMeter01 > beforeHunger, 'Eating apple must restore food energy');

  // Regrow orchard restores all 6 apples to branches
  const regrown = orchard.regrowApples();
  assert.equal(regrown.regrown, 4);
  assert.equal(orchard.getSnapshot().attachedCount, 6);

  // Verify sculpted apple geometry has finite outward unit normals
  const appleGeo = buildSculptedAppleGeo(0.072);
  const nAttr = appleGeo.getAttribute('normal');
  assert.ok(nAttr && nAttr.count > 40);
  for (let i = 0; i < nAttr.count; i++) {
    const len = Math.hypot(nAttr.getX(i), nAttr.getY(i), nAttr.getZ(i));
    assert.ok(Number.isFinite(len) && Math.abs(len - 1) < 1e-3);
  }
  appleGeo.dispose();

  // Verify 3D Sanity Gate + interactiveBridge across all 4 orchard varieties + harvest crate sub-part
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x5c4433 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x3b722b }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xcc242a }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };
  for (const id of ['apple_tree_v2', 'apple_harvest_crate'] as const) {
    const def = getCustomParametricAsset(id);
    for (const preset of def.presets) {
      const gen = def.generate(preset.recipe, dummyMats, false);
      const wrap = new THREE.Group();
      wrap.add(gen.root);
      const off = groundAssetRootWithOffset(wrap, 0);
      const col = synthesizeColliders(wrap, preset.recipe);
      const audit = runSanityGateAudit(wrap, col, {
        recipe: preset.recipe,
        vrmAnchors: offsetVrmAnchors(gen.vrmAnchors ?? preset.recipe.vrmAnchors, off),
      });
      assert.equal(audit.overall, 'PASS', `${id}/${preset.id} failed Sanity Gate`);
      assert.ok(audit.drawCalls <= 48, `${id}/${preset.id} drawCalls=${audit.drawCalls}`);
      assert.ok(audit.triangles > 400 && audit.triangles < 65000, `${id}/${preset.id} tris=${audit.triangles}`);
      if (id === 'apple_tree_v2') {
        assert.ok(gen.interactiveBridge, 'apple_tree_v2 must expose interactiveBridge');
        gen.interactiveBridge.dispatchAction('shake_tree');
        gen.update(0.04, 0.5, 0, new THREE.Vector3(0.2, 0, 0));
      }
      gen.dispose();
    }
  }
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('21. Complete 47-vegetable botanical catalog passes Sanity Gate, VRM hand-grip anchors, codegen & scalable multi-token search', () => {
  assert.equal(VEGETABLE_ASSET_IDS.length, 47, 'Catalog must ship 47 distinct culinary vegetables');
  assert.equal(VEGETABLE_CUSTOM_ASSETS.length, 47);

  // Verify scalable catalog category index & multi-token filtering
  const catalog = buildProceduralCatalog([]);
  const categories = getCatalogCategories(catalog);
  const vegCat = categories.find((c) => c.name === 'Vegetables');
  assert.ok(vegCat && vegCat.count === 47, `Expected Vegetables category count=47, got ${vegCat?.count}`);

  const vegOnly = filterProceduralCatalog(catalog, '', 'main_objects', 'Vegetables');
  assert.equal(vegOnly.length, 47, 'Exact Vegetables category filter must return all 47 vegetables');
  assert.equal(vegOnly.some((e) => e.isSubPart), false, 'All 47 vegetables are standalone main objects');

  const multiToken = filterProceduralCatalog(catalog, 'bell pepper', 'all');
  assert.ok(multiToken.some((e) => e.id === 'custom:veg_bell_pepper'), 'Multi-token query "bell pepper" must find Bell Pepper');
  const multiToken2 = filterProceduralCatalog(catalog, 'romanesco fractal', 'all');
  assert.ok(multiToken2.some((e) => e.id === 'custom:veg_romanesco'), 'Multi-token query "romanesco fractal" must find Romanesco');
  const noFruitLeak = vegOnly.some((e) => /\b(apple|banana|strawberry|orange|mango|grape)\b/i.test(e.shortLabel));
  assert.equal(noFruitLeak, false, 'Vegetables category must not include sweet fruits');

  // Verify pure botanical growth curves from Seedling -> Vegetative -> Flowering -> Harvest
  const seedlingCurve = evaluateGrowthCurves(0.05, false, false);
  const bloomCurve = evaluateGrowthCurves(0.62, false, false);
  const harvestCurve = evaluateGrowthCurves(1.0, false, false);
  assert.equal(seedlingCurve.stageName, 'Seedling Sprout');
  assert.ok(seedlingCurve.cotyledonScale > 0.6 && seedlingCurve.cropScale < 0.05);
  assert.equal(bloomCurve.stageName, 'Flowering & Set');
  assert.ok(bloomCurve.flowerScale > 0.5 && bloomCurve.foliageScale > 0.6);
  assert.equal(harvestCurve.stageName, 'Harvest Ready');
  assert.equal(harvestCurve.cropScale, 1);
  assert.equal(harvestCurve.cropRipeness01, 1);

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xe6681c }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x3b7a2a }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd8a657 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };

  for (const vegDef of VEGETABLE_CUSTOM_ASSETS) {
    assert.ok(vegDef.presets.length >= 5, `${vegDef.id} should provide cultivar harvest + seedling + mid-growth presets`);
    assert.equal(vegDef.category, 'Vegetables', `${vegDef.id} must be categorized under Vegetables`);

    const defaultRecipe = getDefaultCustomAssetRecipe(vegDef.id);
    // Test BOTH Seedling (0.08) and Harvest Ready (1.00) planted in natural habitat!
    for (const stageVal of [0.08, 1.0]) {
      const stageRecipe = {
        ...defaultRecipe,
        geometryParams: { ...defaultRecipe.geometryParams, growthStage: stageVal },
      };
      const gen = vegDef.generate(stageRecipe, dummyMats, false);
      const wrap = new THREE.Group();
      wrap.add(gen.root);
      const off = groundAssetRootWithOffset(wrap, 0);
      const col = synthesizeColliders(wrap, stageRecipe);
      const anchors = offsetVrmAnchors(gen.vrmAnchors ?? stageRecipe.vrmAnchors, off);
      const audit = runSanityGateAudit(wrap, col, { recipe: stageRecipe, vrmAnchors: anchors });

      const checkSummary = audit.checks.map((ck) => `${ck.id}=${ck.status}(${ck.detail})`).join(' | ');
      assert.equal(
        audit.overall,
        'PASS',
        `${vegDef.id} (growthStage=${stageVal}) failed Sanity Gate: ${checkSummary}`,
      );
      assert.ok(audit.drawCalls <= 14, `${vegDef.id} drawCalls=${audit.drawCalls} should be <= 14`);
      assert.ok(audit.triangles >= 300 && audit.triangles < 65000, `${vegDef.id} tris=${audit.triangles}`);
      assert.ok(
        anchors.some((a) => a.role === 'hand_grip_r'),
        `${vegDef.id} must include a VRM hand_grip_r anchor`,
      );
      assert.ok(gen.interactiveBridge, `${vegDef.id} must expose vegetable_growth interactiveBridge`);
      const st = gen.interactiveBridge.getState();
      assert.equal(st.kind, 'vegetable_growth');
      if (st.kind === 'vegetable_growth') {
        if (stageVal < 0.7) {
          assert.equal(st.canHarvest, false, `${vegDef.id} seedling should not be harvestable yet`);
          assert.equal(st.readyCount, 0);
        } else {
          assert.equal(st.canHarvest, true, `${vegDef.id} at Harvest stage must be gatherable`);
          assert.ok(st.readyCount >= 1 && st.kcalPerUnit > 0, `${vegDef.id} must have ready yield & kcal`);
          gen.interactiveBridge.dispatchAction('harvest_crop');
          const afterHarvest = gen.interactiveBridge.getState();
          assert.equal(afterHarvest.kind, 'vegetable_growth');
          if (afterHarvest.kind === 'vegetable_growth') {
            assert.equal(afterHarvest.readyCount, 0);
            assert.equal(afterHarvest.isHarvested, true);
            assert.ok(afterHarvest.gatheredCount >= 1);
            const cropTier = gen.root.getObjectByName('veg_harvest_crop_tier');
            assert.equal(cropTier?.visible, false, `${vegDef.id} crop tier should hide after harvest`);
          }
          gen.interactiveBridge.dispatchAction('eat_veg');
          const afterEat = gen.interactiveBridge.getState();
          if (afterEat.kind === 'vegetable_growth') {
            assert.ok(afterEat.eatenCount >= 1 && afterEat.totalKcal >= st.kcalPerUnit);
          }
          gen.interactiveBridge.dispatchAction('regrow_crop');
          const afterRegrow = gen.interactiveBridge.getState();
          if (afterRegrow.kind === 'vegetable_growth') {
            assert.equal(afterRegrow.isHarvested, false);
            assert.ok(afterRegrow.readyCount >= 1);
            const cropTier = gen.root.getObjectByName('veg_harvest_crop_tier');
            assert.equal(cropTier?.visible, true, `${vegDef.id} crop tier should reappear after regrow`);
          }
        }
      }

      gen.dispose();
    }
  }
  resetVegetableHarvestBaskets();

  // Verify pure VegetableHarvestSim state machine transitions directly
  const unripeSim = new VegetableHarvestSim({
    vegName: 'Carrot',
    kcalPerUnit: getVegetableKcal('carrot'),
    maxReadyCount: 2,
    growthStage01: 0.25,
  });
  assert.equal(unripeSim.isRipe(), false);
  assert.equal(unripeSim.harvestAll().harvested, 0);

  const ripeSim = new VegetableHarvestSim({
    vegName: 'Sweet Corn',
    kcalPerUnit: getVegetableKcal('sweet_corn'),
    maxReadyCount: 2,
    growthStage01: 1.0,
  });
  assert.equal(ripeSim.isRipe(), true);
  const oneRes = ripeSim.harvestOne();
  assert.equal(oneRes.harvested, 1);
  assert.equal(oneRes.remaining, 1);
  assert.equal(ripeSim.getSnapshot().isHarvested, false);
  const allRes = ripeSim.harvestAll();
  assert.equal(allRes.harvested, 1);
  assert.equal(ripeSim.getSnapshot().gatheredCount, 2);
  assert.equal(ripeSim.getSnapshot().isHarvested, true);
  const eatRes = ripeSim.eatOne();
  assert.equal(eatRes.eaten, true);
  assert.equal(eatRes.kcalGained, 90);
  assert.equal(ripeSim.getSnapshot().totalKcal, 90);
  ripeSim.regrow();
  assert.equal(ripeSim.getSnapshot().readyCount, 2);
  assert.equal(ripeSim.getSnapshot().isHarvested, false);

  // Verify standalone zero-dependency Three.js codegen works on a planted vegetable recipe
  const carrotCode = generateStandaloneThreeModule(getDefaultCustomAssetRecipe('veg_carrot'), null);
  assert.ok(carrotCode.includes("import * as THREE from 'three';"));
  assert.ok(!carrotCode.includes('Math.random'));

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('Young planted vegetables (seedling & sprout stages) fuse top stems/foliage directly into vegetable crowns with zero floating gap', () => {
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xe6681c }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x3b7a2a }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd8a657 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };

  const undergroundVegIds = ['veg_carrot', 'veg_radish', 'veg_beetroot', 'veg_onion', 'veg_garlic', 'veg_potato'];
  for (const id of undergroundVegIds) {
    const def = getCustomParametricAsset(id);
    for (const stageVal of [0.08, 0.38]) {
      const rec = {
        ...getDefaultCustomAssetRecipe(id),
        geometryParams: {
          ...getDefaultCustomAssetRecipe(id).geometryParams,
          growthStage: stageVal,
          soilCutaway: 0.75,
        },
      };
      const gen = def.generate(rec, dummyMats, false);
      gen.root.updateMatrixWorld(true);
      const plantTier = gen.root.getObjectByName('veg_living_plant_tier');
      const cropTier = gen.root.getObjectByName('veg_harvest_crop_tier');
      assert.ok(plantTier && cropTier, `${id} must contain plantTier and cropTier`);
      const plantBox = new THREE.Box3().setFromObject(plantTier);
      const cropBox = new THREE.Box3().setFromObject(cropTier);
      assert.ok(!plantBox.isEmpty() && !cropBox.isEmpty(), `${id} stage=${stageVal} boxes must be non-empty`);
      // Plant top/stems must physically overlap/embed into the vegetable crown in BOTH Y and Z (zero disconnection!)
      assert.ok(
        plantBox.min.y <= cropBox.max.y + 0.002,
        `${id} stage=${stageVal}: plantTier.min.y (${plantBox.min.y.toFixed(4)}) detached above cropTier.max.y (${cropBox.max.y.toFixed(4)})`,
      );
      assert.ok(
        plantBox.max.z >= cropBox.min.z - 0.002 && plantBox.min.z <= cropBox.max.z + 0.002,
        `${id} stage=${stageVal}: plantTier Z [${plantBox.min.z.toFixed(3)}, ${plantBox.max.z.toFixed(3)}] disconnected from cropTier Z [${cropBox.min.z.toFixed(3)}, ${cropBox.max.z.toFixed(3)}]`,
      );
      gen.dispose();
    }
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('Complete Procedural Seating & Furniture Studio (16 Chairs, Couches, Loveseats, Recliners & Office Seats) pass 6-point Sanity Gate, VRM sit-bone enforcement, articulation kinematics, and catalog search', () => {
  assert.equal(SEATING_CUSTOM_ASSETS.length, 16, 'Seating catalog must include all 16 distinct seating archetypes');
  assert.equal(SEATING_ASSET_IDS.length, 16);

  // 1. Verify pure kinematic solvers
  const recUp = solveReclinerPose(0);
  const recFull = solveReclinerPose(1);
  assert.ok(recFull.backTiltRad > recUp.backTiltRad + 0.65, 'Recliner backrest must tilt back significantly');
  assert.ok(recFull.footrestExtendM > 0.20, 'Recliner scissor footrest must extend forward');

  const offLow = solveOfficeChairPose(0, 0, 0);
  const offHigh = solveOfficeChairPose(1, 1, 135);
  assert.ok(offHigh.seatY > offLow.seatY + 0.10, 'Gas-lift cylinder must raise office seat height');
  assert.ok(offHigh.backTiltRad > offLow.backTiltRad + 0.45, 'Office chair backrest must recline');
  assert.equal(offHigh.swivelDeg, 135);

  const futonSofa = solveFutonPose(0);
  const futonBed = solveFutonPose(1);
  assert.equal(futonSofa.isFlatBed, false);
  assert.equal(futonBed.isFlatBed, true);
  assert.ok(futonBed.backTiltRad > Math.PI * 0.48, 'Futon must fold flat horizontal');

  const poseSim = new SeatingPoseSim({ seatName: 'Lounge Recliner', seatCount: 1, articulation: 'recliner' });
  assert.equal(poseSim.recline01, 0);
  poseSim.applyAction('toggle_recline');
  assert.equal(poseSim.recline01, 1);
  poseSim.applyAction('reset_pose');
  assert.equal(poseSim.recline01, 0);

  // 2. Verify catalog indexing & multi-token search
  const catalog = buildProceduralCatalog([]);
  const categories = getCatalogCategories(catalog);
  assert.ok(categories.some((c) => c.name === 'Seating & Furniture'), 'Catalog must expose Seating & Furniture category');
  assert.ok(filterProceduralCatalog(catalog, 'couch', 'Seating & Furniture').length >= 1, 'Search "couch" must find 3-seat couch');
  assert.ok(filterProceduralCatalog(catalog, 'loveseat', 'Seating & Furniture').length >= 1, 'Search "loveseat" must find loveseat');
  assert.ok(filterProceduralCatalog(catalog, 'recliner', 'Seating & Furniture').length >= 1, 'Search "recliner" must find lounge recliner');
  assert.ok(filterProceduralCatalog(catalog, 'office chair', 'Seating & Furniture').length >= 1, 'Search "office chair" must find ergonomic office chair');

  // 3. Build & 6-point Sanity Gate audit ALL 16 seating assets + VRM sit-bone enforcement
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x3b6a58 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x6c4428 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd4a454 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };

  for (const seatDef of SEATING_CUSTOM_ASSETS) {
    assert.equal(seatDef.category, 'Seating & Furniture');
    assert.ok(seatDef.presets.length >= 3, `${seatDef.id} must have >= 3 designer finish presets`);

    const defaultRecipe = getDefaultCustomAssetRecipe(seatDef.id);
    assert.equal(getRequiredVrmMountKind(defaultRecipe), 'seating', `${seatDef.id} must trigger VRM seating audit`);

    const gen = seatDef.generate(defaultRecipe, dummyMats, false);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, defaultRecipe);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? defaultRecipe.vrmAnchors, off);
    const audit = runSanityGateAudit(wrap, col, { recipe: defaultRecipe, vrmAnchors: anchors });

    const checkSummary = audit.checks.map((ck) => `${ck.id}=${ck.status}(${ck.detail})`).join(' | ');
    assert.equal(audit.overall, 'PASS', `${seatDef.id} failed 6-point Sanity Gate: ${checkSummary}`);
    assert.ok(audit.drawCalls <= 12, `${seatDef.id} drawCalls=${audit.drawCalls} should be <= 12`);
    assert.ok(audit.triangles >= 400 && audit.triangles < 65000, `${seatDef.id} tris=${audit.triangles}`);
    assert.ok(anchors.some((a) => a.role === 'sit_bone'), `${seatDef.id} must expose primary VRM sit_bone`);
    assert.ok(gen.interactiveBridge?.getState().kind === 'seating_pose', `${seatDef.id} must expose seating_pose HUD state`);

    // Multi-seaters MUST expose additional passenger_sit_bone anchors!
    if (seatDef.id === 'seat_sofa_3seat' || seatDef.id === 'seat_futon_sleeper' || seatDef.id === 'seat_park_bench') {
      assert.equal(anchors.filter((a) => a.role === 'passenger_sit_bone').length, 2, `${seatDef.id} must have 3 total VRM seats`);
    } else if (seatDef.id === 'seat_loveseat') {
      assert.equal(anchors.filter((a) => a.role === 'passenger_sit_bone').length, 1, `${seatDef.id} must have 2 total VRM seats`);
    } else if (seatDef.id === 'seat_sectional_l') {
      assert.equal(anchors.filter((a) => a.role === 'passenger_sit_bone').length, 3, `${seatDef.id} must have 4 total VRM seats`);
    }

    gen.dispose();
  }

  const sofaCode = generateStandaloneThreeModule(getDefaultCustomAssetRecipe('seat_sofa_3seat'), null);
  assert.ok(sofaCode.includes("import * as THREE from 'three';"));
  assert.ok(!sofaCode.includes('Math.random'));

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('Complete Procedural Tables & Surfaces Studio (16 Indoor, Outdoor, Coffee, Dining, Patio & Work Tables) pass 6-point Sanity Gate, kinematics, VRM anchors, and catalog search', () => {
  assert.equal(TABLE_CUSTOM_ASSETS.length, 16, 'Tables catalog must include all 16 distinct table archetypes');
  assert.equal(TABLE_ASSET_IDS.length, 16);

  // 1. Verify pure table kinematic solvers
  const deskSit = solveStandingDeskPose(0);
  const deskStand = solveStandingDeskPose(1);
  assert.ok(deskStand.deskHeightM >= deskSit.deskHeightM + 0.48, 'Standing desk must elevate by ~50cm');

  const umbClosed = solveUmbrellaCanopyPose(0);
  const umbOpen = solveUmbrellaCanopyPose(1);
  assert.ok(umbOpen.canopyRadiusScale > umbClosed.canopyRadiusScale + 0.7, 'Patio umbrella must expand canopy cleanly');

  const leafCompact = solveDiningLeafPose(0);
  const leafExtended = solveDiningLeafPose(1);
  assert.equal(leafCompact.leafVisible, false);
  assert.equal(leafExtended.leafVisible, true);
  assert.ok(leafExtended.extraWidthM > 0.5, 'Farmhouse dining leaf must expand tabletop width');

  const nestClosed = solveNestingSpreadPose(0);
  const nestOpen = solveNestingSpreadPose(1);
  assert.ok(nestOpen.subOffsetX > nestClosed.subOffsetX + 0.35, 'Nesting duo must slide companion table outward');

  const foldOpen = solveFoldingTablePose(0);
  const foldFlat = solveFoldingTablePose(1);
  assert.ok(foldFlat.legFoldRad > Math.PI * 0.45 && foldFlat.tableTopY < foldOpen.tableTopY - 0.5, 'Folding legs must collapse flat');

  // 2. Verify catalog indexing & multi-token search across indoor/outdoor/coffee tables
  const catalog = buildProceduralCatalog([]);
  const categories = getCatalogCategories(catalog);
  assert.ok(categories.some((c) => c.name === 'Tables & Surfaces'), 'Catalog must expose Tables & Surfaces category');
  assert.ok(filterProceduralCatalog(catalog, 'coffee table', 'Tables & Surfaces').length >= 2, 'Search "coffee table" must find modern & glass coffee tables');
  assert.ok(filterProceduralCatalog(catalog, 'outdoor', 'Tables & Surfaces').length >= 3, 'Search "outdoor" must find outdoor picnic/patio/cafe/folding tables');
  assert.ok(filterProceduralCatalog(catalog, 'standing desk', 'Tables & Surfaces').length >= 1, 'Search "standing desk" must find motorized standing desk');
  assert.ok(filterProceduralCatalog(catalog, 'picnic', 'Tables & Surfaces').length >= 1, 'Search "picnic" must find outdoor picnic table');

  // 3. Build & 6-point Sanity Gate audit ALL 16 table assets
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x6c472d }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x323842 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd4af52 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };

  for (const tableDef of TABLE_CUSTOM_ASSETS) {
    assert.equal(tableDef.category, 'Tables & Surfaces');
    assert.ok(tableDef.presets.length >= 3, `${tableDef.id} must have >= 3 finish presets`);

    const defaultRecipe = getDefaultCustomAssetRecipe(tableDef.id);
    const gen = tableDef.generate(defaultRecipe, dummyMats, false);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, defaultRecipe);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? defaultRecipe.vrmAnchors, off);
    const audit = runSanityGateAudit(wrap, col, { recipe: defaultRecipe, vrmAnchors: anchors });

    const checkSummary = audit.checks.map((ck) => `${ck.id}=${ck.status}(${ck.detail})`).join(' | ');
    assert.equal(audit.overall, 'PASS', `${tableDef.id} failed 6-point Sanity Gate: ${checkSummary}`);
    assert.ok(audit.drawCalls <= 12, `${tableDef.id} drawCalls=${audit.drawCalls} should be <= 12`);
    assert.ok(audit.triangles >= 150 && audit.triangles < 65000, `${tableDef.id} tris=${audit.triangles}`);
    assert.ok(anchors.some((a) => a.role === 'look_target'), `${tableDef.id} must expose table surface center anchor`);
    assert.ok(gen.interactiveBridge?.getState().kind === 'table_rig', `${tableDef.id} must expose table_rig HUD state`);

    if (tableDef.id === 'table_picnic_park') {
      assert.equal(anchors.filter((a) => a.role === 'sit_bone').length, 1, 'Picnic table must expose primary sit_bone');
      assert.equal(anchors.filter((a) => a.role === 'passenger_sit_bone').length, 3, 'Picnic table must expose 3 additional passenger_sit_bone bench seats');
    }

    gen.dispose();
  }

  const coffeeCode = generateStandaloneThreeModule(getDefaultCustomAssetRecipe('table_coffee_modern'), null);
  assert.ok(coffeeCode.includes("import * as THREE from 'three';"));
  assert.ok(!coffeeCode.includes('Math.random'));

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('25. Complete 38-Fruit Living Botanical Atlas grows from seedling to harvest, supports gather/eat/regrow, passes 6-point Sanity Gate & catalog search', () => {
  assert.equal(FRUIT_ASSET_IDS.length, 38, 'Fruits catalog must ship 38 distinct living fruits');
  assert.equal(FRUIT_CUSTOM_ASSETS.length, 38);

  const catalog = buildProceduralCatalog([]);
  const categories = getCatalogCategories(catalog);
  const fruitCat = categories.find((c) => c.name === 'Fruits');
  assert.ok(fruitCat && fruitCat.count === 38, `Expected Fruits category count=38, got ${fruitCat?.count}`);

  assert.ok(filterProceduralCatalog(catalog, 'strawberry', 'Fruits').length >= 1, 'Search "strawberry" must find Strawberry');
  assert.ok(filterProceduralCatalog(catalog, 'mango', 'Fruits').length >= 1, 'Search "mango" must find Mango');
  assert.ok(filterProceduralCatalog(catalog, 'dragonfruit', 'Fruits').length >= 1, 'Search "dragonfruit" must find Dragonfruit');
  assert.ok(filterProceduralCatalog(catalog, 'banana', 'Fruits').length >= 1, 'Search "banana" must find Banana');

  // Verify pure fruit botanical growth curves
  const seedCurve = evaluateFruitGrowthCurves(0.06);
  const bloomCurve = evaluateFruitGrowthCurves(0.62);
  const ripeCurve = evaluateFruitGrowthCurves(1.0);
  assert.ok(seedCurve.cropScale < 0.05 && seedCurve.cotyledonScale > 0.5);
  assert.ok(bloomCurve.flowerScale > 0.45);
  assert.equal(ripeCurve.cropScale, 1);
  assert.ok(getFruitKcal('avocado') > getFruitKcal('strawberry'));

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xd93829 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x3b7a2a }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xf4c430 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };

  for (const fruitDef of FRUIT_CUSTOM_ASSETS) {
    assert.equal(fruitDef.category, 'Fruits', `${fruitDef.id} must be categorized under Fruits`);
    assert.ok(fruitDef.presets.length >= 5, `${fruitDef.id} must expose cultivar + seedling + flowering presets`);

    const defaultRecipe = getDefaultCustomAssetRecipe(fruitDef.id);
    for (const stageVal of [0.08, 1.0]) {
      const stageRecipe = {
        ...defaultRecipe,
        geometryParams: { ...defaultRecipe.geometryParams, growthStage: stageVal },
      };
      const gen = fruitDef.generate(stageRecipe, dummyMats, false);
      const wrap = new THREE.Group();
      wrap.add(gen.root);
      const off = groundAssetRootWithOffset(wrap, 0);
      const col = synthesizeColliders(wrap, stageRecipe);
      const anchors = offsetVrmAnchors(gen.vrmAnchors ?? stageRecipe.vrmAnchors, off);
      const audit = runSanityGateAudit(wrap, col, { recipe: stageRecipe, vrmAnchors: anchors });

      const checkSummary = audit.checks.map((ck) => `${ck.id}=${ck.status}(${ck.detail})`).join(' | ');
      assert.equal(audit.overall, 'PASS', `${fruitDef.id} (growthStage=${stageVal}) failed Sanity Gate: ${checkSummary}`);
      assert.ok(audit.drawCalls <= 32, `${fruitDef.id} drawCalls=${audit.drawCalls} should be <= 32`);
      assert.ok(audit.triangles >= 250 && audit.triangles < 65000, `${fruitDef.id} tris=${audit.triangles}`);
      assert.ok(anchors.some((a) => a.role === 'hand_grip_r'), `${fruitDef.id} must expose VRM hand_grip_r anchor`);

      assert.ok(gen.interactiveBridge, `${fruitDef.id} must expose vegetable_growth interactiveBridge`);
      const st = gen.interactiveBridge.getState();
      assert.equal(st.kind, 'vegetable_growth');
      if (st.kind === 'vegetable_growth') {
        if (stageVal < 0.7) {
          assert.equal(st.canHarvest, false);
        } else {
          assert.equal(st.canHarvest, true, `${fruitDef.id} must be gatherable at harvest stage`);
          gen.interactiveBridge.dispatchAction('harvest_crop');
          const afterHarvest = gen.interactiveBridge.getState();
          if (afterHarvest.kind === 'vegetable_growth') {
            assert.equal(afterHarvest.isHarvested, true);
            assert.ok(afterHarvest.gatheredCount >= 1);
          }
          gen.interactiveBridge.dispatchAction('eat_veg');
          gen.interactiveBridge.dispatchAction('regrow_crop');
          const afterRegrow = gen.interactiveBridge.getState();
          if (afterRegrow.kind === 'vegetable_growth') {
            assert.equal(afterRegrow.isHarvested, false);
            assert.ok(afterRegrow.readyCount >= 1);
          }
        }
      }
      gen.dispose();
    }
  }
  resetFruitHarvestBaskets();

  const strawberryCode = generateStandaloneThreeModule(getDefaultCustomAssetRecipe('fruit_strawberry'), null);
  assert.ok(strawberryCode.includes("import * as THREE from 'three';"));
  assert.ok(!strawberryCode.includes('Math.random'));

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('26. Complete 16-Module Vehicle Controls Studio (Shifters, Switches, Knobs & Buttons) and rebuilt Executive Conference Table pass 6-point Sanity Gate & interactive state tests', () => {
  assert.equal(VEHICLE_CONTROL_ASSET_IDS.length, 16, 'Vehicle Controls must ship 16 interactive hardware modules');
  assert.equal(VEHICLE_CONTROL_CUSTOM_ASSETS.length, 16);

  // 1. Verify pure control kinematics & state machine transitions
  const gN = solveHPatternGearPose(1);
  const g1 = solveHPatternGearPose(2);
  const g6 = solveHPatternGearPose(7);
  assert.equal(gN.gear, 'N');
  assert.equal(g1.gear, '1');
  assert.ok(g1.pitchXRad < -0.2 && g1.rollZRad > 0.1, 'Gear 1 must shift forward-left');
  assert.ok(g6.pitchXRad > 0.2 && g6.rollZRad < -0.1, 'Gear 6 must shift rear-right');

  const d0 = solveRotaryDetentAngleRad(0, 5);
  const d4 = solveRotaryDetentAngleRad(4, 5);
  assert.ok(d0 > 2.0 && d4 < -2.0, 'Rotary detent must span 270 deg arc');

  const safePose = solveGuardedTogglePose(0);
  const livePose = solveGuardedTogglePose(2);
  assert.equal(safePose.ledOn, false);
  assert.equal(livePose.ledOn, true);
  assert.ok(livePose.coverAngleRad > 1.5, 'Safety guard cover must flip open when engaged');

  const hSim = new VehicleControlSim({
    archetype: 'shifter_hpattern',
    controlName: 'H-Pattern Shifter',
    category: 'Shifter',
  });
  hSim.trigger('set_gear', '3');
  assert.equal(hSim.getSnapshot().activeReadout, 'GEAR 3');
  hSim.trigger('set_gear', 'R');
  assert.equal(hSim.getSnapshot().activeReadout, 'REVERSE (R)');

  const toggleSim = new VehicleControlSim({
    archetype: 'switch_toggle_guarded',
    controlName: 'Guarded Toggle',
    category: 'Switch',
  });
  toggleSim.trigger('set_stage', '2');
  assert.equal(toggleSim.getSnapshot().ledActive, true);
  toggleSim.trigger('set_stage', '0');
  assert.equal(toggleSim.getSnapshot().ledActive, false);

  const rockerSim = new VehicleControlSim({
    archetype: 'switch_rocker_bank',
    controlName: '4-Gang Rocker Bank',
    category: 'Switch',
  });
  rockerSim.trigger('all_off');
  rockerSim.trigger('toggle_ch', '0');
  rockerSim.trigger('toggle_ch', '2');
  assert.equal(rockerSim.getSnapshot().activeReadout, '2/4 AUX CIRCUITS LIVE');

  const estopSim = new VehicleControlSim({
    archetype: 'btn_estop_mushroom',
    controlName: 'E-Stop Mushroom',
    category: 'Button',
  });
  estopSim.trigger('primary_click');
  assert.equal(estopSim.getSnapshot().ledActive, true);
  estopSim.trigger('twist_reset');
  assert.equal(estopSim.getSnapshot().ledActive, false);

  // 2. Catalog discovery check
  const catalog = buildProceduralCatalog([]);
  const categories = getCatalogCategories(catalog);
  const ctrlCat = categories.find((c) => c.name === 'Vehicle Controls');
  assert.ok(ctrlCat && ctrlCat.count === 16, `Expected Vehicle Controls count=16, got ${ctrlCat?.count}`);
  assert.ok(filterProceduralCatalog(catalog, 'shifter', 'Vehicle Controls').length >= 4);
  assert.ok(filterProceduralCatalog(catalog, 'switch', 'Vehicle Controls').length >= 2);
  assert.ok(filterProceduralCatalog(catalog, 'knob', 'Vehicle Controls').length >= 2);
  assert.ok(filterProceduralCatalog(catalog, 'button', 'Vehicle Controls').length >= 2);

  // 3. Build & 6-point Sanity Gate audit ALL 16 vehicle controls
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x3b424c }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x1e232b }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd93829 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };

  for (const ctrlDef of VEHICLE_CONTROL_CUSTOM_ASSETS) {
    assert.equal(ctrlDef.category, 'Vehicle Controls');
    assert.ok(ctrlDef.presets.length >= 3, `${ctrlDef.id} must expose >= 3 finishes`);

    const defaultRecipe = getDefaultCustomAssetRecipe(ctrlDef.id);
    const gen = ctrlDef.generate(defaultRecipe, dummyMats, false);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, defaultRecipe);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? defaultRecipe.vrmAnchors, off);
    const audit = runSanityGateAudit(wrap, col, { recipe: defaultRecipe, vrmAnchors: anchors });

    const checkSummary = audit.checks.map((ck) => `${ck.id}=${ck.status}(${ck.detail})`).join(' | ');
    assert.equal(audit.overall, 'PASS', `${ctrlDef.id} failed 6-point Sanity Gate: ${checkSummary}`);
    assert.ok(audit.drawCalls <= 28, `${ctrlDef.id} drawCalls=${audit.drawCalls} should be <= 28`);
    assert.ok(audit.triangles >= 150 && audit.triangles < 65000, `${ctrlDef.id} tris=${audit.triangles}`);
    assert.ok(gen.interactiveBridge?.getState().kind === 'vehicle_control', `${ctrlDef.id} must expose vehicle_control HUD state`);

    // Exercise live animation update & action dispatch cleanly
    const snap = gen.interactiveBridge.getState();
    if (snap.kind === 'vehicle_control' && snap.actions.length > 0) {
      gen.interactiveBridge.dispatchAction(`ctrl_${snap.actions[0].id}`);
      gen.update(0.05, 0.25, 0.0, new THREE.Vector3());
    }
    gen.dispose();
  }

  // 4. Verify rebuilt Executive Conference Table has ZERO legs/handles protruding above the 0.76m tabletop!
  const confDef = getCustomParametricAsset('table_conference');
  const confRecipe = getDefaultCustomAssetRecipe('table_conference');
  const confGen = confDef.generate(confRecipe, dummyMats, false);
  const confWrap = new THREE.Group();
  confWrap.add(confGen.root);
  groundAssetRoot(confWrap, 0);
  const confBox = computeSolidAssetBox(confWrap);
  assert.ok(
    confBox.max.y <= 0.78,
    `Rebuilt Executive Conference Table must not have trestle loops poking above 0.76m top (got max.y=${confBox.max.y.toFixed(3)}m)`,
  );
  const confAudit = runSanityGateAudit(confWrap, synthesizeColliders(confWrap, confRecipe), { recipe: confRecipe });
  assert.equal(confAudit.overall, 'PASS', 'Rebuilt Executive Conference Table must pass 6-point Sanity Gate');
  confGen.dispose();

  const shifterCode = generateStandaloneThreeModule(getDefaultCustomAssetRecipe('ctrl_shifter_hpattern'), null);
  assert.ok(shifterCode.includes("import * as THREE from 'three';"));
  assert.ok(!shifterCode.includes('Math.random'));

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('27. Click-to-drop fruit gravity physics and downward vehicle push-button plunger travel', () => {
  // 1. Pure FruitDropSim deterministic drop, bounce, settle, collect & regrow
  const sim = new FruitDropSim({
    sockets: [
      { anchorPos: [0.35, 1.45, 0.2], restY: 0.042 },
      { anchorPos: [-0.28, 1.32, -0.15], restY: 0.042 },
      { anchorPos: [0.1, 0.055, 0.1], restY: 0.042 }, // Ground-hugging melon/berry
    ],
    seed: 99123,
    isRipe: true,
  });

  // Clicking a hanging fruit detaches it (does NOT vanish)
  const hit0 = sim.interactFruit(0);
  assert.equal(hit0.dropped, true);
  assert.equal(hit0.readyToCollect, false);
  assert.equal(sim.getItems()[0].state, 'falling');

  // Step physics ~1.8s until settled on y = restY
  let landedCount = 0;
  for (let s = 0; s < 90; s++) {
    landedCount += sim.step(0.02, 0, 0).landedNow;
  }
  assert.ok(landedCount >= 1, 'Falling fruit must register ground landing impact');
  assert.equal(sim.getItems()[0].state, 'grounded');
  assert.ok(Math.abs(sim.getItems()[0].pos[1] - 0.042) < 1e-4, 'Grounded fruit must rest cleanly at restY');

  // Second click on grounded fruit marks it ready to collect
  const hit0Again = sim.interactFruit(0);
  assert.equal(hit0Again.readyToCollect, true);
  assert.equal(sim.collectFruit(0), true);
  assert.equal(sim.getItems()[0].state, 'collected');

  // Ground-hugging fruit collects directly on first click
  const hitGround = sim.interactFruit(2);
  assert.equal(hitGround.dropped, false);
  assert.equal(hitGround.readyToCollect, true);

  // Regrow restores all fruits cleanly to attached sockets
  sim.regrowAll();
  assert.equal(sim.getCounts().attached, 3);
  assert.ok(Math.abs(sim.getItems()[0].pos[1] - 1.45) < 1e-4);

  // 2. Live 3D click-to-drop verification on fruit_apple & fruit_orange
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xd93829 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x3b7a2a }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xf4c430 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };

  resetFruitHarvestBaskets();
  for (const fruitId of ['fruit_apple', 'fruit_orange']) {
    const def = getCustomParametricAsset(fruitId);
    const recipe = getDefaultCustomAssetRecipe(fruitId);
    const gen = def.generate(recipe, dummyMats, false);
    const fruit0Group = gen.root.getObjectByName('fruit_item_0');
    assert.ok(fruit0Group, `${fruitId} must expose individual fruit_item_0 group`);
    const startY = fruit0Group.position.y;
    assert.ok(startY > 0.6, `${fruitId} fruit_item_0 must start hanging on canopy (got y=${startY.toFixed(3)})`);

    let fruit0Mesh: THREE.Mesh | null = null;
    fruit0Group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && !fruit0Mesh) fruit0Mesh = o as THREE.Mesh;
    });
    assert.ok(fruit0Mesh, `${fruitId} fruit_item_0 must contain clickable mesh`);

    // First click detaches hanging fruit -> falls down under gravity
    const clickRes = gen.interactiveBridge?.handlePointerHit?.({
      object: fruit0Mesh,
      point: new THREE.Vector3(),
      distance: 1,
    } as unknown as THREE.Intersection);
    assert.equal(clickRes?.handled, true);
    assert.ok(clickRes?.toast?.toLowerCase().includes('dropped'), `Expected drop toast, got "${clickRes?.toast}"`);

    const wind = new THREE.Vector3();
    for (let f = 0; f < 100; f++) {
      gen.update(0.02, f * 0.02, 0, wind);
    }
    const fallenY = fruit0Group.position.y;
    assert.ok(
      fallenY < startY - 0.45 && fallenY < 0.25 && fallenY >= 0.01,
      `${fruitId} fruit_item_0 must physically fall down to ground (startY=${startY.toFixed(3)} -> fallenY=${fallenY.toFixed(3)})`,
    );

    // Second click on fallen fruit collects it into Food Bag
    const collectRes = gen.interactiveBridge?.handlePointerHit?.({
      object: fruit0Mesh,
      point: new THREE.Vector3(),
      distance: 1,
    } as unknown as THREE.Intersection);
    assert.equal(collectRes?.handled, true);
    const st = gen.interactiveBridge?.getState();
    assert.ok(st?.kind === 'vegetable_growth' && st.gatheredCount >= 1, `${fruitId} fallen click must gather fruit into Food Bag`);

    gen.dispose();
  }
  resetFruitHarvestBaskets();

  // 3. Live 3D downward plunger travel on push buttons
  const startDef = getCustomParametricAsset('ctrl_btn_engine_start');
  const startGen = startDef.generate(getDefaultCustomAssetRecipe('ctrl_btn_engine_start'), dummyMats, false);
  const startPlunger = startGen.root.getObjectByName('ctrl_engine_plunger')!;
  assert.ok(startPlunger, 'Push-to-Start must expose ctrl_engine_plunger');
  startGen.update(0.02, 0.02, 0, new THREE.Vector3());
  const startIdleY = startPlunger.position.y;
  startGen.interactiveBridge?.dispatchAction('ctrl_primary_click');
  for (let f = 0; f < 10; f++) startGen.update(0.02, 0.04 + f * 0.02, 0, new THREE.Vector3());
  const startPressedY = startPlunger.position.y;
  assert.ok(
    startIdleY - startPressedY >= 0.01,
    `Push-to-Start plunger must visibly depress >= 10mm (idle=${startIdleY.toFixed(4)}, pressed=${startPressedY.toFixed(4)})`,
  );
  startGen.dispose();

  const estopDef = getCustomParametricAsset('ctrl_btn_estop_mushroom');
  const estopGen = estopDef.generate(getDefaultCustomAssetRecipe('ctrl_btn_estop_mushroom'), dummyMats, false);
  const estopHead = estopGen.root.getObjectByName('ctrl_estop_head')!;
  assert.ok(estopHead, 'E-Stop Mushroom must expose ctrl_estop_head');
  estopGen.update(0.02, 0.02, 0, new THREE.Vector3());
  const estopArmedY = estopHead.position.y;
  estopGen.interactiveBridge?.dispatchAction('ctrl_primary_click');
  for (let f = 0; f < 30; f++) estopGen.update(0.02, 0.02 + f * 0.02, 0, new THREE.Vector3());
  const estopLatchedY = estopHead.position.y;
  assert.ok(
    estopArmedY - estopLatchedY >= 0.025,
    `E-Stop Mushroom head must visibly slam downward >= 25mm (armed=${estopArmedY.toFixed(4)}, latched=${estopLatchedY.toFixed(4)})`,
  );
  estopGen.dispose();

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('28. Art & Photo Frames Studio (8 archetypes) auto-sizes frames to uploaded photo aspect ratios, computes household print crops, and passes 6-point Sanity Gate', async () => {
  assert.equal(PHOTO_FRAME_ASSET_IDS.length, 8, 'Art & Photo Frames must ship 8 distinct frame archetypes');
  assert.equal(PHOTO_FRAME_CUSTOM_ASSETS.length, 8);

  // 1. Pure photo auto-sizing & crop math
  const portraitDims = computeAutoFrameDimensions({
    imageWidth: 1200,
    imageHeight: 1800,
    baseOpeningSideM: 0.22,
    matWidthM: 0.026,
    mouldingWidthM: 0.024,
  });
  assert.equal(portraitDims.orientation, 'Portrait');
  assert.ok(portraitDims.outerH > portraitDims.outerW, 'Portrait photo must auto-size frame taller than wide');

  const landscapeDims = computeAutoFrameDimensions({
    imageWidth: 1920,
    imageHeight: 1080,
    baseOpeningSideM: 0.22,
    matWidthM: 0.026,
    mouldingWidthM: 0.024,
  });
  assert.equal(landscapeDims.orientation, 'Landscape');
  assert.ok(landscapeDims.outerW > landscapeDims.outerH, 'Landscape photo must auto-size frame wider than tall');
  assert.ok(
    Math.abs(portraitDims.openingW * portraitDims.openingH - landscapeDims.openingW * landscapeDims.openingH) < 1e-4,
    'Auto-sizing must preserve constant household print area across orientations',
  );
  assert.ok(clampFrameAspect(8.0) <= 2.05 && clampFrameAspect(0.1) >= 0.5, 'Extreme aspect ratios must clamp safely');

  const coverCrop = computeImageDrawRect(1000, 2000, 800, 800, 'cover');
  assert.equal(coverCrop.borderPx, 0);
  assert.ok(coverCrop.sy > 0 && coverCrop.sy < 500, 'Portrait cover crop must preserve upper head/face bias');

  const borderCrop = computeImageDrawRect(1600, 900, 1000, 1000, 'border_fit');
  assert.ok(borderCrop.borderPx >= 40, 'Print Border mode must leave crisp white household photo paper margin');
  assert.ok(borderCrop.dw > borderCrop.dh, 'Border Fit must preserve exact source aspect ratio');

  const easel = solveEaselStandKinematics(0.32, 0.022, 12);
  assert.ok(easel.tiltRad > 0.15 && easel.kickstandLen > 0.16 && easel.kickstandFootZ < -0.05);

  // 2. Shared photoFrameStore upload, rotate, sample cycle & reset
  photoFrameStore.resetAll();
  const uploaded = await photoFrameStore.loadUploadedDataUrl('data:image/png;base64,iVBORw0KGgo=', 'family_vacation.jpg', 0);
  assert.equal(uploaded.fileName, 'family_vacation.jpg');
  const rotated = photoFrameStore.rotateSlot90(0);
  assert.equal(rotated.effectiveW, uploaded.height);
  assert.equal(rotated.effectiveH, uploaded.width);
  photoFrameStore.clearUploadedPhoto(0);
  assert.equal(photoFrameStore.getSlot(0).fileName, null);

  // 3. Catalog discovery
  const catalog = buildProceduralCatalog([]);
  const categories = getCatalogCategories(catalog);
  const frameCat = categories.find((c) => c.name === 'Art & Photo Frames');
  assert.ok(frameCat && frameCat.count === 8, `Expected Art & Photo Frames count=8, got ${frameCat?.count}`);
  assert.ok(filterProceduralCatalog(catalog, 'photo frame', 'Art & Photo Frames').length >= 2);
  assert.ok(filterProceduralCatalog(catalog, 'ornate', 'Art & Photo Frames').length >= 1);
  assert.ok(filterProceduralCatalog(catalog, 'collage', 'Art & Photo Frames').length >= 1);
  assert.ok(filterProceduralCatalog(catalog, 'acrylic', 'Art & Photo Frames').length >= 1);

  // 4. Build & 6-point Sanity Gate audit ALL 8 photo frames + live auto-resize geometry verification
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x63412b }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0xf5f1e6 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xc8a45c }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };

  for (const frameDef of PHOTO_FRAME_CUSTOM_ASSETS) {
    assert.equal(frameDef.category, 'Art & Photo Frames');
    assert.ok(frameDef.presets.length >= 3, `${frameDef.id} must have >= 3 finish presets`);

    const defaultRecipe = getDefaultCustomAssetRecipe(frameDef.id);
    const gen = frameDef.generate(defaultRecipe, dummyMats, false);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, defaultRecipe);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? defaultRecipe.vrmAnchors, off);
    const audit = runSanityGateAudit(wrap, col, { recipe: defaultRecipe, vrmAnchors: anchors });

    const checkSummary = audit.checks.map((ck) => `${ck.id}=${ck.status}(${ck.detail})`).join(' | ');
    assert.equal(audit.overall, 'PASS', `${frameDef.id} failed 6-point Sanity Gate: ${checkSummary}`);
    assert.ok(audit.drawCalls <= 24, `${frameDef.id} drawCalls=${audit.drawCalls} should be <= 24`);
    assert.ok(audit.triangles >= 100 && audit.triangles < 65000, `${frameDef.id} tris=${audit.triangles}`);
    assert.ok(anchors.some((a) => a.role === 'look_target'), `${frameDef.id} must expose look_target anchor`);
    assert.equal(gen.interactiveBridge?.getState().kind, 'photo_frame');

    gen.interactiveBridge?.dispatchAction('frame_set_look', 'vintage_film');
    gen.interactiveBridge?.dispatchAction('frame_set_fit', 'border_fit');
    gen.interactiveBridge?.dispatchAction('frame_cycle_sample');
    gen.dispose();
  }

  // Verify physical 3D auto-resize from Portrait (0.67) to Landscape (1.6) on Tabletop Frame
  const tabletopDef = getCustomParametricAsset('frame_tabletop_portrait');
  const pRecipe = getDefaultCustomAssetRecipe('frame_tabletop_portrait');
  pRecipe.geometryParams.photoAspect = 0.67;
  const pGen = tabletopDef.generate(pRecipe, dummyMats, false);
  const pBox = computeSolidAssetBox(pGen.root);
  const pSize = new THREE.Vector3();
  pBox.getSize(pSize);
  assert.ok(pSize.y > pSize.x, `Portrait 0.67 frame must be taller than wide (${pSize.x.toFixed(3)} x ${pSize.y.toFixed(3)})`);
  pGen.dispose();

  const lRecipe = getDefaultCustomAssetRecipe('frame_tabletop_portrait');
  lRecipe.geometryParams.photoAspect = 1.6;
  const lGen = tabletopDef.generate(lRecipe, dummyMats, false);
  const lBox = computeSolidAssetBox(lGen.root);
  const lSize = new THREE.Vector3();
  lBox.getSize(lSize);
  assert.ok(lSize.x > lSize.y, `Landscape 1.6 frame must auto-resize wider than tall (${lSize.x.toFixed(3)} x ${lSize.y.toFixed(3)})`);
  lGen.dispose();

  photoFrameStore.resetAll();

  const frameCode = generateStandaloneThreeModule(getDefaultCustomAssetRecipe('frame_tabletop_portrait'), null);
  assert.ok(frameCode.includes("import * as THREE from 'three';"));
  assert.ok(!frameCode.includes('Math.random'));

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('29. Armory & Sanctuary Weapons Studio (11 Firearms/Energy/Heavy + 3 Sanctuary + 2 Attachment Kits) passes ballistic math, state machine, Sanity Gate & codegen', () => {
  // Exact requested counts
  const firearms = WEAPON_SPECS.filter((w) => w.domain === 'firearm');
  const sanctuary = WEAPON_SPECS.filter((w) => w.domain === 'sanctuary');
  assert.equal(firearms.length, 11, 'Must have exactly 11 firearms & energy/heavy weapons');
  assert.equal(sanctuary.length, 3, 'Must have exactly 3 Sanctuary Armory melee/arcane weapons');
  assert.equal(OPTIC_SPECS.length, 4, 'Must have 4 optics');
  assert.equal(MUZZLE_SPECS.length, 2, 'Must have 2 muzzles');
  assert.equal(UNDERBARREL_SPECS.length, 4, 'Must have 4 underbarrels');
  assert.equal(MUNITION_SPECS.length, 11, 'Must have 11 ammo/munitions');
  assert.equal(SANCTUARY_ATTACHMENT_SPECS.length, 4, 'Must have 4 Sanctuary attachments');

  // Verify ballistic modifier math on SCAR Tactical Rifle
  const scarSpec = getWeaponSpec('wpn_scar_tactical');
  const baseStats = computeEffectiveWeaponStats(
    scarSpec,
    getOpticSpec('iron_sights'),
    getMuzzleSpec('flash_hider'),
    getUnderbarrelSpec('none_rail'),
    getMunitionSpec('fmj_556'),
  );
  const stealthStats = computeEffectiveWeaponStats(
    scarSpec,
    getOpticSpec('thermal_10x'),
    getMuzzleSpec('tactical_suppressor'),
    getUnderbarrelSpec('vertical_foregrip'),
    getMunitionSpec('incendiary_tracer'),
  );
  assert.equal(stealthStats.cloakSafe, true, 'Suppressor must enable cloakSafe');
  assert.equal(stealthStats.thermalActive, true, 'Thermal 10x must activate thermal overlay');
  assert.equal(stealthStats.effectiveZoomX, 10.0);
  assert.ok(stealthStats.effectiveRecoil < baseStats.effectiveRecoil * 0.5, 'Suppressor (-25%) + Vertical Foregrip (-40%) must cut recoil by 55%');

  const empStats = computeEffectiveWeaponStats(
    scarSpec,
    getOpticSpec('acog_4x'),
    getMuzzleSpec('flash_hider'),
    getUnderbarrelSpec('emp_launcher_40mm'),
    getMunitionSpec('gauss_sabot'),
  );
  assert.equal(empStats.hasAltFireEmp, true, '40mm EMP underbarrel must unlock alt-fire EMP');
  assert.ok(empStats.effectiveDamage > baseStats.effectiveDamage, 'Gauss Overcharge Sabot must boost damage');

  // Verify Laser -50% hipfire bloom
  const laserStats = computeEffectiveWeaponStats(
    scarSpec,
    getOpticSpec('reflex_red_dot'),
    getMuzzleSpec('flash_hider'),
    getUnderbarrelSpec('target_laser'),
    getMunitionSpec('fmj_556'),
  );
  assert.equal(laserStats.effectiveHipfireBloom, 0.5);

  // Verify Zat'nik'tel 1-2-3 escalation, RPG modes, Magnum modes & Anti-Replicator frequency rotation
  const zatSpec = getWeaponSpec('wpn_zatniktel');
  let zat = createInitialWeaponState(zatSpec);
  zat = applyWeaponFire(zat, zatSpec);
  assert.equal(zat.zatEscalation, 1);
  assert.ok(zat.lastEvent.includes('STUN'));
  zat = applyWeaponFire(zat, zatSpec);
  assert.equal(zat.zatEscalation, 2);
  assert.ok(zat.lastEvent.includes('KILL'));
  zat = applyWeaponFire(zat, zatSpec);
  assert.equal(zat.zatEscalation, 3);
  assert.ok(zat.lastEvent.includes('DISINTEGRATE'));
  zat = applyWeaponReload(zat, zatSpec);
  assert.equal(zat.ammo, zatSpec.magSize);
  assert.equal(zat.zatEscalation, 0);

  const argSpec = getWeaponSpec('wpn_anti_replicator');
  let arg = createInitialWeaponState(argSpec);
  const f0 = arg.disruptorFreqMhz;
  arg = applyWeaponFire(arg, argSpec);
  assert.notEqual(arg.disruptorFreqMhz, f0, 'Anti-Replicator Disruptor must auto-rotate wave frequency');

  const rpgSpec = getWeaponSpec('wpn_rpg7v_launcher');
  let rpg = createInitialWeaponState(rpgSpec);
  assert.equal(rpgSpec.modes[rpg.modeIndex], 'DUMBFIRE');
  rpg = applyWeaponCycleMode(rpg, rpgSpec);
  assert.equal(rpgSpec.modes[rpg.modeIndex], 'GUIDED_LOCK');

  // Verify modular magazine eject -> block fire -> load +1 round -> re-insert lifecycle
  let scarMag = createInitialWeaponState(scarSpec);
  scarMag = applyWeaponFire(scarMag, scarSpec);
  assert.equal(scarMag.ammo, scarSpec.magSize - 1);
  scarMag = applyWeaponEjectMag(scarMag, scarSpec);
  assert.equal(scarMag.magInserted, false);
  const blocked = applyWeaponFire(scarMag, scarSpec);
  assert.equal(blocked.ammo, scarSpec.magSize - 1, 'Cannot fire while magazine is ejected');
  assert.ok(blocked.lastEvent.toLowerCase().includes('ejected'));
  scarMag = applyWeaponLoadRound(scarMag, scarSpec);
  assert.equal(scarMag.ammo, scarSpec.magSize, 'Loading +1 round should refill ejected magazine');
  scarMag = applyWeaponInsertMag(scarMag, scarSpec);
  assert.equal(scarMag.magInserted, true);
  scarMag = applyWeaponFire(scarMag, scarSpec);
  assert.equal(scarMag.ammo, scarSpec.magSize - 1, 'Weapon should fire again once magazine is seated');

  // Verify armorer bench: safety selector, clearing drill, shell casing sequence & ballistics specs
  assert.ok(baseStats.muzzleVelocityMs > 0, 'Muzzle velocity (m/s) must be positive');
  assert.ok(baseStats.muzzleVelocityFps > baseStats.muzzleVelocityMs, 'Muzzle velocity (fps) must exceed m/s');
  assert.ok(baseStats.muzzleEnergyJ > 0, 'Muzzle energy (J) must be positive');
  assert.ok(baseStats.effectiveRangeM > 0, 'Effective range (m) must be positive');
  assert.ok(baseStats.barrelTwist.length > 0, 'Barrel twist spec must be non-empty');
  assert.ok(baseStats.actionSystem.length > 0, 'Action system spec must be non-empty');

  let safeState = createInitialWeaponState(scarSpec);
  const seqBefore = safeState.shellEjectSeq;
  safeState = applyWeaponToggleSafety(safeState, scarSpec);
  assert.equal(safeState.safetyOn, true, 'Safety toggle should engage SAFE');
  const blockedSafe = applyWeaponFire(safeState, scarSpec);
  assert.equal(blockedSafe.ammo, safeState.ammo, 'Safety ON must block firing');
  assert.ok(blockedSafe.lastEvent.includes('Safety'), 'Safety block message must mention Safety');

  // Clearing drill: mag out + rack bolt ejects live chambered round and clears chamber
  let clearState = createInitialWeaponState(scarSpec);
  assert.equal(clearState.chambered, true, 'Fresh firearm starts chambered');
  clearState = applyWeaponEjectMag(clearState, scarSpec);
  clearState = applyWeaponRackBolt(clearState, scarSpec);
  assert.equal(clearState.chambered, false, 'Clearing drill must empty the chamber');
  assert.equal(clearState.shellEjectSeq, seqBefore + 1, 'Clearing drill must eject a casing/round');
  assert.ok(clearState.lastEvent.includes('CLEAR'), 'Clearing drill event must report CLEAR');

  assert.ok(getWeaponFieldStripParts('wpn_scar_tactical').length >= 5, 'SCAR must expose >= 5 field-strip parts');
  assert.ok(
    getWeaponFieldStripParts('wpn_fn_p90_sg1').some((p) => p.tierName === 'tier_magazine'),
    'P90 field-strip parts must include tier_magazine',
  );

  // Verify procedural weapon skins & wear condition system (9 skins, float tiers, live swaps)
  assert.equal(WEAPON_SKIN_SPECS.length, 9, 'Must expose 9 procedural weapon skins');
  assert.equal(new Set(WEAPON_SKIN_SPECS.map((s) => s.id)).size, 9, 'All weapon skin IDs must be unique');
  for (const sk of WEAPON_SKIN_SPECS) {
    assert.ok(sk.coatingNote.length > 10, `Skin ${sk.id} must include educational coating note`);
  }
  assert.equal(getWearConditionInfo(0.03).code, 'FN');
  assert.equal(getWearConditionInfo(0.11).code, 'MW');
  assert.equal(getWearConditionInfo(0.26).code, 'FT');
  assert.equal(getWearConditionInfo(0.48).code, 'WW');
  assert.equal(getWearConditionInfo(0.78).code, 'BS');
  const testTex = createWeaponSkinTextureSet('case_hardened', 0.28, 777);
  assert.equal(testTex.map.colorSpace, THREE.SRGBColorSpace);
  assert.equal(testTex.bumpMap.colorSpace, THREE.NoColorSpace);
  assert.equal(testTex.roughnessMap.colorSpace, THREE.NoColorSpace);
  testTex.map.dispose();
  testTex.bumpMap.dispose();
  testTex.roughnessMap.dispose();
  assert.equal(getWeaponSkinSpec('kintsugi_jade').id, 'kintsugi_jade');

  // Verify catalog search finds firearms, exotic weapons & Sanctuary items
  const catalog = buildProceduralCatalog([]);
  for (const term of ['scar', 'p90', 'gauss', 'rpg', 'singularity', 'matok', 'ronon', 'replicator', 'zat', 'kintsugi', 'odachi', 'grimoire']) {
    const hits = filterProceduralCatalog(catalog, term, 'all');
    assert.ok(hits.length > 0, `Catalog search must find "${term}"`);
  }

  // Verify every single one of the 14 weapons + 2 attachment kits builds cleanly and passes Sanity Gate
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x2b303a }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x56606f }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd4a442 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x4cc9f0 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x22d3ee }),
    maps: {} as never,
    dispose: () => {},
  };

  for (const id of [
    ...WEAPON_SPECS.map((w) => w.id),
    'wpn_firearm_attachment_kit',
    'wpn_sanctuary_attachment_kit',
  ]) {
    const def = getCustomParametricAsset(id);
    const defaultRecipe = getDefaultCustomAssetRecipe(id);
    const gen = def.generate(defaultRecipe, dummyMats, false);
    gen.update(0.016, 0.5, 0.0, new THREE.Vector3());
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, defaultRecipe);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? defaultRecipe.vrmAnchors, off);
    const audit = runSanityGateAudit(wrap, col, {
      recipe: defaultRecipe,
      vrmAnchors: anchors,
    });
    const checkSummary = audit.checks.map((ck) => `${ck.id}=${ck.status}(${ck.detail})`).join(' | ');
    assert.equal(audit.overall, 'PASS', `${id} failed Sanity Gate: ${checkSummary}`);
    // Verify explode tier transform stays finite
    gen.update(0.016, 1.0, 0.3, new THREE.Vector3());
    gen.root.traverse((obj) => {
      assert.ok(Number.isFinite(obj.position.x) && Number.isFinite(obj.position.y) && Number.isFinite(obj.position.z));
    });
    // Verify live skin swap & wear dispatch works on both firearms and Sanctuary weapons
    if ((id === 'wpn_scar_tactical' || id === 'wpn_kintsugi_odachi') && gen.interactiveBridge) {
      gen.interactiveBridge.dispatchAction('wpn_set_skin', 'case_hardened');
      gen.interactiveBridge.dispatchAction('wpn_set_wear', '0.42');
      gen.interactiveBridge.dispatchAction('wpn_roll_skin_seed');
      const st = gen.interactiveBridge.getState();
      assert.equal(st?.kind, 'weapon_armory');
      if (st?.kind === 'weapon_armory') {
        assert.equal(st.skinId, 'case_hardened');
        assert.equal(st.skinConditionCode, 'WW');
      }
      gen.interactiveBridge.dispatchAction('wpn_set_skin', 'factory_default');
      gen.interactiveBridge.dispatchAction('wpn_set_wear', '0');
    }
    gen.dispose();
  }

  // Verify standalone Three.js codegen for SCAR Tactical & Kintsugi Odachi
  for (const id of ['wpn_scar_tactical', 'wpn_kintsugi_odachi']) {
    const code = generateStandaloneThreeModule(getDefaultCustomAssetRecipe(id), null);
    assert.ok(code.includes("import * as THREE from 'three';"));
    assert.ok(!code.includes('Math.random'));
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('30. Cutaway Engines & Powertrains Studio (Inline-4, V8, Wankel 13B, High-Bypass Turbofan) passes exact kinematics, telemetry, Sanity Gate & codegen', () => {
  assert.equal(ENGINE_SPECS.length, 4, 'Must include all 4 cutaway engine architectures');

  // Verify exact slider-crank rod-length invariance across full 720° crank cycle
  const r = 0.044;
  const L = 0.125;
  for (let deg = 0; deg <= 720; deg += 15) {
    const sol = solveSliderCrank((deg * Math.PI) / 180, r, L);
    assert.ok(
      Math.abs(sol.rodLengthCheck - L) < 1e-6,
      `Slider-crank wrist-pin drift at ${deg}°: ${sol.rodLengthCheck} !== ${L}`,
    );
  }

  // Verify 4-stroke Otto cycle phases & valve timing
  assert.equal(evaluateFourStroke(90).phase, 'INTAKE');
  assert.ok(evaluateFourStroke(90).intakeLift01 > 0.9);
  assert.equal(evaluateFourStroke(270).phase, 'COMPRESSION');
  assert.equal(evaluateFourStroke(370).phase, 'POWER');
  assert.ok(evaluateFourStroke(370).sparkFlash01 > 0.4);
  assert.equal(evaluateFourStroke(630).phase, 'EXHAUST');
  assert.ok(evaluateFourStroke(630).exhaustLift01 > 0.9);

  // Verify Wankel epitrochoid & Reuleaux rotor curves
  const epi = sampleEpitrochoidPoints(0.022, 0.148, 72);
  const rot = sampleWankelRotorPoints(0.148, 0.022, 10);
  assert.equal(epi.length, 72);
  assert.equal(rot.length, 30);

  // Verify catalog search & Sanity Gate on all 4 engines
  const catalog = buildProceduralCatalog([]);
  for (const term of ['inline-4', 'v8', 'wankel', 'turbofan']) {
    assert.ok(filterProceduralCatalog(catalog, term, 'all').length > 0, `Catalog search must find "${term}"`);
  }

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x808080 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x404040 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xc22727 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x4cc9f0 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xf97316 }),
    maps: {} as never,
    dispose: () => {},
  };

  for (const spec of ENGINE_SPECS) {
    const tel = computeEngineTelemetry(spec, 0.85, true, spec.redlineRpm * 0.8);
    assert.ok(tel.horsepower > 0, `${spec.id} HP must be positive at 80% RPM`);
    assert.ok(tel.fuelFlowLh > 0, `${spec.id} fuel flow must be positive`);
    if (spec.architecture === 'turbine') {
      assert.ok(tel.thrustKn > 20, 'Turbofan thrust must be positive');
      assert.ok(tel.egtC > 600, 'Turbofan EGT must exceed 600°C under load');
    } else {
      assert.ok(tel.torqueNm > 50, `${spec.id} torque must be positive`);
    }

    const def = getCustomParametricAsset(spec.id);
    const defaultRecipe = getDefaultCustomAssetRecipe(spec.id);
    const gen = def.generate(defaultRecipe, dummyMats, false);
    gen.update(0.016, 0.5, 0.0, new THREE.Vector3());
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, defaultRecipe);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? defaultRecipe.vrmAnchors, off);
    const audit = runSanityGateAudit(wrap, col, { recipe: defaultRecipe, vrmAnchors: anchors });
    const summary = audit.checks.map((ck) => `${ck.id}=${ck.status}(${ck.detail})`).join(' | ');
    assert.equal(audit.overall, 'PASS', `${spec.id} failed Sanity Gate: ${summary}`);
    assert.ok(audit.drawCalls <= 48, `${spec.id} drawCalls=${audit.drawCalls} exceeded 48`);
    assert.ok(audit.triangles < 65000, `${spec.id} tris=${audit.triangles} exceeded 65000`);

    // Default engine MUST be 100% complete / whole (shroud visible, crimson cutaway caps hidden)
    const shroud = gen.root.getObjectByName('cutaway_removable_cover');
    const caps = gen.root.getObjectByName('cutaway_crimson_caps');
    assert.ok(shroud, `${spec.id} must expose cutaway_removable_cover`);
    assert.ok(caps, `${spec.id} must expose cutaway_crimson_caps`);
    assert.equal(shroud.visible, true, `${spec.id} must default to whole sealed shroud`);
    assert.equal(caps.visible, false, `${spec.id} must hide crimson cutaway caps by default`);

    // Verify interactive bridge actions including cutaway toggle
    gen.interactiveBridge!.dispatchAction('eng_toggle_cutaway');
    gen.update(0.016, 0.55, 0.0, new THREE.Vector3());
    assert.equal(shroud.visible, false, `${spec.id} cutaway open must hide shroud closure`);
    assert.equal(caps.visible, true, `${spec.id} cutaway open must reveal crimson section caps`);

    gen.interactiveBridge!.dispatchAction('eng_highlight_tier', 'tier_crank');
    gen.interactiveBridge!.dispatchAction('eng_set_throttle', '0.9');
    gen.interactiveBridge!.dispatchAction('eng_set_slowmo', '0.08');
    gen.update(0.016, 0.6, 0.2, new THREE.Vector3());
    const ov = gen.interactiveBridge!.getState();
    assert.equal(ov.kind, 'engine_cutaway');
    if (ov.kind === 'engine_cutaway') {
      assert.equal(ov.cutawayOpen, true);
      assert.equal(ov.highlightedTier, 'tier_crank');
      assert.equal(ov.slowMoScale, 0.08);
    }

    const code = generateStandaloneThreeModule(defaultRecipe, null);
    assert.ok(code.includes("import * as THREE from 'three';"));
    assert.ok(!code.includes('Math.random'));
    gen.dispose();
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('31. Boeing 747-400 Jumbo Jet (1:18 museum scale) passes exact proportions, iconic upper-deck hump, 4 turbofans, 18-wheel gear, cutaway cabin, Sanity Gate & codegen', () => {
  // Real-world proportions check (wingspan / length ≈ 0.912)
  const ratio = B747_DIMS.wingspan / B747_DIMS.length;
  assert.ok(ratio > 0.89 && ratio < 0.93, `Unexpected 747 span/length ratio: ${ratio}`);

  // Upper-deck hump must be strictly taller than aft main cabin
  const humpStation = sampleB747FuselageStation(0.76, '747_400');
  const aftStation = sampleB747FuselageStation(0.45, '747_400');
  assert.ok(
    humpStation.ryTop > aftStation.ryTop + 0.08,
    `Upper-deck hump crown (${humpStation.ryTop}) must exceed aft cabin (${aftStation.ryTop})`,
  );

  // 4 underwing engine pods & 18 wheels (2 nose + 4×4 main bogies)
  const mounts = getB747EngineMounts('747_400');
  assert.equal(mounts.length, 4, '747 must mount 4 underwing turbofan pods');
  const gSpec = getB747LandingGearSpecs();
  const totalWheels = gSpec.noseGear.wheelOffsetsX.length + (gSpec.wingBogies.length + gSpec.bodyBogies.length) * gSpec.bogieWheelOffsets.length;
  assert.equal(totalWheels, 18, '747 must mount 18 landing-gear wheels');

  // Catalog search finds 747
  const catalog = buildProceduralCatalog([]);
  assert.ok(filterProceduralCatalog(catalog, 'boeing 747', 'all').length > 0);
  assert.ok(filterProceduralCatalog(catalog, 'jumbo jet', 'all').length > 0);

  const def = getCustomParametricAsset('aircraft_boeing_747');
  assert.equal(def.presets.length, 4);
  assert.equal(B747_LIVERIES.length, 4);

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xf2f4f7 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0xcfd6de }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0x1254a1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0b1726 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xff2222 }),
    maps: {} as never,
    dispose: () => {},
  };

  for (const preset of def.presets) {
    const gen = def.generate(preset.recipe, dummyMats, false);
    gen.update(0.016, 0.5, 0.0, new THREE.Vector3());
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, preset.recipe);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? preset.recipe.vrmAnchors, off);
    const audit = runSanityGateAudit(wrap, col, { recipe: preset.recipe, vrmAnchors: anchors });
    const summary = audit.checks.map((ck) => `${ck.id}=${ck.status}(${ck.detail})`).join(' | ');
    assert.equal(audit.overall, 'PASS', `${preset.id} failed Sanity Gate: ${summary}`);
    assert.ok(audit.boundsM.d >= 68 && audit.boundsM.d <= 78, `${preset.id} must be true 1:1 length (~71m), got ${audit.boundsM.d}m`);
    assert.ok(audit.boundsM.w >= 62 && audit.boundsM.w <= 74, `${preset.id} must be true 1:1 wingspan (~64m), got ${audit.boundsM.w}m`);
    assert.ok(audit.boundsM.h >= 18 && audit.boundsM.h <= 22, `${preset.id} must be true 1:1 tail height (~19.4m), got ${audit.boundsM.h}m`);
    assert.ok(anchors.length >= 11, `${preset.id} must expose cockpit + upper/main deck VRM seat anchors`);
    assert.ok(audit.drawCalls <= 48, `${preset.id} drawCalls=${audit.drawCalls} exceeded 48`);
    assert.ok(audit.triangles < 65000, `${preset.id} tris=${audit.triangles} exceeded 65000`);
    assert.ok(gen.root.getObjectByName('b747_fuselage_shell'), 'Must expose fuselage shell');
    assert.ok(gen.root.getObjectByName('b747_flightdeck_windows'), 'Must expose flight-deck windscreen');
    assert.ok(gen.root.getObjectByName('b747_door_l1'), 'Must expose hinged Door L1');
    assert.ok(gen.root.getObjectByName('b747_door_l2'), 'Must expose hinged Door L2');
    assert.ok(gen.root.getObjectByName('b747_door_upper_l'), 'Must expose hinged Upper-Deck Door');
    assert.ok(gen.root.getObjectByName('b747_door_cargo_r'), 'Must expose hinged Cargo Bay Door');
    assert.ok(gen.root.getObjectByName('tier_internal_cabin'), 'Must expose double-deck interior cutaway tier');
    assert.ok(gen.root.getObjectByName('b747_cockpit_displays'), 'Must expose glass cockpit PFD/ND/EICAS screens');
    assert.ok(gen.root.getObjectByName('b747_passenger_seats'), 'Must expose multi-part instanced passenger seats');
    assert.ok(gen.root.getObjectByName('b747_cabin_lighting'), 'Must expose interior cabin mood light strips');
    assert.ok(gen.interactiveBridge, 'Must expose interactive Flight Deck & Cabin Ops HUD bridge');

    gen.interactiveBridge.dispatchAction('b747_toggle_door_l1');
    gen.interactiveBridge.dispatchAction('b747_toggle_reversers');
    gen.interactiveBridge.dispatchAction('b747_toggle_spoilers');
    gen.interactiveBridge.dispatchAction('b747_set_shell', 'xray');
    const opsSnap = gen.interactiveBridge.getState();
    assert.equal(opsSnap.kind, 'aircraft_ops');
    if (opsSnap.kind === 'aircraft_ops') {
      assert.equal(opsSnap.doorL1Open, true);
      assert.equal(opsSnap.reversersDeployed, true);
      assert.equal(opsSnap.spoilersDeployed, true);
      assert.equal(opsSnap.shellMode, 'xray');
    }

    // Explode tiers & animate doors cleanly with finite coordinates
    gen.update(0.05, 0.75, 0.35, new THREE.Vector3());
    gen.root.traverse((o) => {
      assert.ok(Number.isFinite(o.position.x) && Number.isFinite(o.position.y) && Number.isFinite(o.position.z));
    });
    gen.dispose();
  }

  const code = generateStandaloneThreeModule(getDefaultCustomAssetRecipe('aircraft_boeing_747'), null);
  assert.ok(code.includes("import * as THREE from 'three';"));
  assert.ok(!code.includes('Math.random'));

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('32. Life-Saving & Emergency Response Kit (AED Station, PASS Extinguisher, Trauma & Auto-Injector, Vehicle Escape Tool) passes Sanity Gate, kinematic safety interlocks, 3D sub-part teaching metadata & ELYSIUM codegen', () => {
  assert.equal(EMERGENCY_ASSET_IDS.length, 4);

  const catalog = buildProceduralCatalog([]);
  assert.ok(catalog.some((c) => c.category === 'Life-Saving & Emergency'));
  assert.ok(filterProceduralCatalog(catalog, 'aed defibrillator', 'all').length > 0);
  assert.ok(filterProceduralCatalog(catalog, 'pass extinguisher', 'all').length > 0);
  assert.ok(filterProceduralCatalog(catalog, 'tourniquet windlass', 'all').length > 0);
  assert.ok(filterProceduralCatalog(catalog, 'window punch tempered', 'all').length > 0);

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xdc2626 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x334155 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xf59e0b }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.45 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x22c55e }),
    maps: {} as never,
    dispose: () => {},
  };

  for (const assetId of EMERGENCY_ASSET_IDS) {
    const def = getCustomParametricAsset(assetId);
    assert.equal(def.category, 'Life-Saving & Emergency');
    assert.ok(def.presets.length >= 2, `${assetId} should provide >= 2 presets`);

    for (const preset of def.presets) {
      const gen = def.generate(preset.recipe, dummyMats, false);
      gen.update(0.016, 0.25, 0.0, new THREE.Vector3());
      const wrap = new THREE.Group();
      wrap.add(gen.root);
      const off = groundAssetRootWithOffset(wrap, 0);
      const col = synthesizeColliders(wrap, preset.recipe);
      const anchors = offsetVrmAnchors(gen.vrmAnchors ?? preset.recipe.vrmAnchors, off);
      const audit = runSanityGateAudit(wrap, col, { recipe: preset.recipe, vrmAnchors: anchors });
      const summary = audit.checks.map((ck) => `${ck.id}=${ck.status}(${ck.detail})`).join(' | ');
      assert.equal(audit.overall, 'PASS', `${assetId}/${preset.id} failed Sanity Gate: ${summary}`);

      const { interactiveParts, kinematicJoints } = extractAssetPartsAndJoints(wrap);
      assert.ok(interactiveParts.length >= 2, `${assetId} must tag >= 2 interactive 3D teaching parts`);
      assert.ok(kinematicJoints.length >= 1, `${assetId} must expose >= 1 kinematic joint pivot`);

      // Verify raycast click resolution returns concrete dimensions, procedural geometry & mechanism notes
      let sampleMesh: THREE.Mesh | null = null;
      wrap.traverse((o) => {
        if (!sampleMesh && (o as THREE.Mesh).isMesh && !o.userData.isHitProxy) {
          sampleMesh = o as THREE.Mesh;
        }
      });
      assert.ok(sampleMesh, `${assetId} must contain solid visible meshes`);
      const resolved = resolveClickedPartMetadata(sampleMesh!, wrap, preset.recipe);
      assert.ok(resolved && resolved.metadata.label.length > 2);
      assert.ok(resolved!.metadata.proceduralGeometryNote.length > 10);
      assert.ok(resolved!.metadata.realWorldMechanismNote.length > 10);
      assert.equal(resolved!.metadata.dimensionsCm?.length, 3);

      assert.ok(gen.interactiveBridge, `${assetId} must expose Emergency Trainer HUD bridge`);
      const hudSnap = gen.interactiveBridge.getState();
      assert.equal(hudSnap.kind, 'emergency_kit');
      if (hudSnap.kind === 'emergency_kit') {
        assert.ok(hudSnap.trainingDisclaimer.toLowerCase().includes('certified'));
        assert.ok(hudSnap.steps.length >= 2);
      }

      gen.update(0.05, 0.5, 0.2, new THREE.Vector3());
      gen.dispose();
    }

    const code = generateStandaloneThreeModule(getDefaultCustomAssetRecipe(assetId), null);
    assert.ok(code.includes('EXPORTED_RAPIER_COLLIDERS'), `${assetId} codegen must export Rapier colliders`);
    assert.ok(code.includes('EXPORTED_VRM_SOCKETS'), `${assetId} codegen must export VRM sockets`);
    assert.ok(code.includes('ELYSIUM_SCENE_ITEM_TEMPLATE'), `${assetId} codegen must export ELYSIUM scene manifest item`);
    assert.ok(code.includes('kinematicJoints'), `${assetId} codegen must export kinematicJoints`);
    assert.ok(!code.includes('Math.random'));
  }

  // Verify PASS Fire Extinguisher safety-pin interlock blocks lever squeeze until pin is pulled
  {
    const extRecipe = getDefaultCustomAssetRecipe('emg_fire_extinguisher_pass');
    extRecipe.geometryParams.pinPulled01 = 0;
    extRecipe.geometryParams.leverSqueeze01 = 0;
    const extDef = getCustomParametricAsset('emg_fire_extinguisher_pass');
    const gen = extDef.generate(extRecipe, dummyMats, false);
    const lockedRes = gen.interactiveBridge!.dispatchAction('emg_pass_squeeze_lever');
    assert.ok(lockedRes?.toast?.toLowerCase().includes('pin'), 'Lever squeeze must warn when safety pin is still inserted');
    gen.interactiveBridge!.dispatchAction('emg_pass_pull_pin');
    gen.interactiveBridge!.dispatchAction('emg_pass_squeeze_lever');
    const snap = gen.interactiveBridge!.getState();
    assert.equal(snap.kind, 'emergency_kit');
    if (snap.kind === 'emergency_kit') {
      assert.ok(snap.steps[0].completed, 'Pull Pin step should mark complete');
      assert.ok(snap.steps[2].completed, 'Squeeze Lever step should mark complete once pin is pulled');
    }
    gen.dispose();
  }

  // Verify Auto-Injector blue safety cap interlock blocks orange thigh shroud actuation until cap is removed
  {
    const trRecipe = getDefaultCustomAssetRecipe('emg_trauma_autoinjector_kit');
    trRecipe.geometryParams.safetyCapOff01 = 0;
    trRecipe.geometryParams.tipPressed01 = 0;
    const trDef = getCustomParametricAsset('emg_trauma_autoinjector_kit');
    const gen = trDef.generate(trRecipe, dummyMats, false);
    const blockedRes = gen.interactiveBridge!.dispatchAction('emg_trauma_press_thigh');
    assert.ok(blockedRes?.toast?.toLowerCase().includes('blue safety'), 'Shroud must remain locked until blue cap is pulled');
    gen.interactiveBridge!.dispatchAction('emg_trauma_pull_cap');
    gen.interactiveBridge!.dispatchAction('emg_trauma_press_thigh');
    const snap = gen.interactiveBridge!.getState();
    assert.equal(snap.kind, 'emergency_kit');
    if (snap.kind === 'emergency_kit') {
      assert.ok(snap.steps[2].completed && snap.steps[3].completed);
    }
    gen.dispose();
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('33. ELYSIUM Multi-LOD export package auto-generates LOD0/LOD1/LOD2 tiers, preserves kinematic hinge pivots, embeds lightweight Rapier collider primitives & VRM sockets, and excludes studio helpers', () => {
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x334155 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xf59e0b }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.4 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x22c55e }),
    maps: {} as never,
    dispose: () => {},
  };

  for (const assetId of ['emg_wall_aed_station', 'seat_futon_sleeper'] as const) {
    const recipe = getDefaultCustomAssetRecipe(assetId);
    const gen = generateAssetForRecipe(recipe, dummyMats, false);
    const assetRoot = new THREE.Group();
    assetRoot.add(gen.root);

    // Add a fake invisible hit proxy inside assetRoot to prove clean stripping during export
    const hitProxy = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 8, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitProxy.name = 'EditorHitProxyShouldBeStripped';
    hitProxy.userData.isHitProxy = true;
    assetRoot.add(hitProxy);

    const off = groundAssetRootWithOffset(assetRoot, 0);
    const colliders = synthesizeColliders(assetRoot, recipe);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? recipe.vrmAnchors, off);
    const sanity = runSanityGateAudit(assetRoot, colliders, { recipe, vrmAnchors: anchors });

    const pkg = buildElysiumMultiLodExportPackage(
      assetRoot,
      recipe,
      colliders,
      sanity,
      anchors,
      assetId,
    );

    assert.equal(pkg.manifest.schema, 'ELYSIUM_ASSET_MANIFEST_v1.0');
    assert.equal(pkg.manifest.compatibleSceneManifestSample.schema, 'ELYSIUM_SCENE_MANIFEST_v1.0');
    assert.equal(pkg.manifest.lods.length, 3);

    const lod0Node = pkg.exportRoot.getObjectByName('LOD0');
    const lod1Node = pkg.exportRoot.getObjectByName('LOD1');
    const lod2Node = pkg.exportRoot.getObjectByName('LOD2');
    assert.ok(lod0Node && lod1Node && lod2Node, 'Export root must contain LOD0, LOD1, and LOD2 branches');
    assert.equal(lod0Node!.visible, true);
    assert.equal(lod1Node!.visible, false);
    assert.equal(lod2Node!.visible, false);
    assert.equal(pkg.exportRoot.getObjectByName('EditorHitProxyShouldBeStripped'), undefined, 'Invisible hit proxies must be stripped');

    const [s0, s1, s2] = pkg.manifest.lods;
    assert.ok(s0.triangles >= s1.triangles && s1.triangles >= s2.triangles, `LOD triangles must descend monotonically (${s0.triangles} -> ${s1.triangles} -> ${s2.triangles})`);
    assert.ok(s2.triangles < s0.triangles, `LOD2 (${s2.triangles}) must decimate below LOD0 (${s0.triangles})`);

    // Kinematic pivot nodes must remain intact in every LOD tier
    const expectedPivot = assetId === 'emg_wall_aed_station' ? 'CabinetDoorPivot' : 'FutonBackrestPivot';
    assert.ok(lod0Node!.getObjectByName(expectedPivot), `LOD0 must preserve ${expectedPivot}`);
    assert.ok(lod1Node!.getObjectByName(expectedPivot), `LOD1 must preserve ${expectedPivot}`);
    assert.ok(lod2Node!.getObjectByName(expectedPivot), `LOD2 must preserve ${expectedPivot}`);
    assert.ok(pkg.manifest.kinematicJoints.some((j) => j.nodeName === expectedPivot));

    // Rapier colliders must be lightweight analytical/convex primitives
    assert.ok(pkg.manifest.rapierColliders.length >= 1);
    for (const rc of pkg.manifest.rapierColliders) {
      assert.ok(['box', 'cylinder', 'capsule', 'sphere', 'convexHull'].includes(rc.shape));
    }
    assert.ok(pkg.exportRoot.getObjectByName('Rapier_Colliders'));

    // VRM sockets must be exported as zero-geometry Object3D nodes
    assert.ok(pkg.manifest.vrmSockets.length >= 1);
    const vrmGroup = pkg.exportRoot.getObjectByName('VRM_Anchors');
    assert.ok(vrmGroup && vrmGroup.children.length === pkg.manifest.vrmSockets.length);

    gen.dispose();
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('34. Articulated 1.70m VRM test avatar supports standing 1.60m eye height, sit_bone flexion, hand_grip reach, and clickable AED sternum/apex chest pad callouts', () => {
  const avatar = buildVrmScaleAvatar();

  // Standing neutral pose
  const standRes = poseVrmScaleAvatar(avatar, null, [], [0.95, 0, 0]);
  assert.equal(standRes.posture, 'standing');
  assert.ok(Math.abs(standRes.eyeWorldPos[1] - 1.6) < 1e-4, 'Standing eye height must be 1.60m');

  const standBox = computeSolidAssetBox(avatar);
  assert.ok(Math.abs(standBox.min.y) < 0.015, `Standing soles must touch y=0 (got ${standBox.min.y})`);
  assert.ok(Math.abs(standBox.max.y - 1.7) < 0.02, `Standing crown must measure 1.70m (got ${standBox.max.y})`);

  // Seated pose on VRM sit_bone + paired hand grips
  const seatAnchor = {
    id: 'futon_seat_center',
    role: 'sit_bone' as const,
    position: [0, 0.44, 0.08] as [number, number, number],
    rotationEuler: [0, 0, 0] as [number, number, number],
  };
  const leftGrip = {
    id: 'futon_arm_l',
    role: 'hand_grip_l' as const,
    position: [-0.82, 0.62, 0.14] as [number, number, number],
    rotationEuler: [0, 0, 0] as [number, number, number],
  };
  const sitRes = poseVrmScaleAvatar(avatar, seatAnchor, [seatAnchor, leftGrip]);
  assert.equal(sitRes.posture, 'seated');
  assert.ok(sitRes.eyeWorldPos[1] < 1.35 && sitRes.eyeWorldPos[1] > 1.0, `Seated eye height should drop realistically (${sitRes.eyeWorldPos[1]}m)`);
  const leftThigh = avatar.getObjectByName('VrmLeftThighPivot')!;
  const leftShin = avatar.getObjectByName('VrmLeftShinPivot')!;
  assert.ok(leftThigh.rotation.x < -1.0, 'Thighs must pitch forward (-X rotation) when seated');
  assert.ok(leftShin.rotation.x > 1.0, 'Knees must flex downward (+X rotation) when seated');

  // Standing hand-grip reach test
  const hoseGrip = {
    id: 'ext_hose_grip_r',
    role: 'hand_grip_r' as const,
    position: [0.12, 0.56, 0.18] as [number, number, number],
    rotationEuler: [0, 0, 0] as [number, number, number],
  };
  const gripRes = poseVrmScaleAvatar(avatar, hoseGrip, [hoseGrip]);
  assert.equal(gripRes.posture, 'gripping');
  const rightArm = avatar.getObjectByName('VrmRightArmPivot')!;
  assert.ok(rightArm.rotation.x < -0.5, 'Right arm must reach forward toward clicked hand_grip_r socket');

  // AED pad placement overlay on 1.70m VRM torso
  const padOverlay = avatar.getObjectByName('VrmAedPadPlacementOverlay')!;
  assert.equal(padOverlay.visible, false);
  setVrmAvatarAedPadsVisible(avatar, true);
  assert.equal(padOverlay.visible, true);
  const sternumPad = avatar.getObjectByName('VrmAedPad_UpperRightSternum')!;
  const apexPad = avatar.getObjectByName('VrmAedPad_LowerLeftApex')!;
  assert.ok(sternumPad.userData.interactivePart?.label.includes('Upper-Right'));
  assert.ok(apexPad.userData.interactivePart?.label.includes('Lower-Left'));
});

test('35. Bread-compatible Countertop Pop-Up Toaster passes 6-point Sanity Gate, live kinematics, ELYSIUM Multi-LOD foodSockets export, and Three.js codegen', () => {
  // 1. Pure math & bread-compatibility clearance checks
  const dims2 = computeToasterDimensions(2);
  const dims4 = computeToasterDimensions(4);
  assert.equal(dims2.slotCount, 2);
  assert.equal(dims4.slotCount, 4);
  assert.ok(dims4.bodyDepthM > dims2.bodyDepthM, '4-slice toaster must be wider on Z than 2-slice');
  assert.ok(dims2.slotPitchZM > dims2.slotWidthM, 'Adjacent bread slots must have solid baffle clearance');

  const sockets2 = buildToasterFoodSlotSpecs(2);
  const sockets4 = buildToasterFoodSlotSpecs(4);
  assert.equal(sockets2.length, 2);
  assert.equal(sockets4.length, 4);
  assert.equal(sockets4[0].socketId, 'FOOD_SOCKET_BREAD_SLOT_1');
  assert.equal(sockets4[3].socketId, 'FOOD_SOCKET_BREAD_SLOT_4');
  assert.ok(sockets2[0].acceptedCategories.includes('bread_slice'));
  assert.ok(sockets2[0].acceptedCategories.includes('bagel_half'));

  // Standard slice and halved bagel fit; oversized 4.5cm thick loaf is rejected
  const fitStd = checkBreadFitsToasterSlot(sockets2[0], [
    STANDARD_BREAD_SLICE_ENVELOPE_M.lengthX,
    STANDARD_BREAD_SLICE_ENVELOPE_M.heightY,
    STANDARD_BREAD_SLICE_ENVELOPE_M.thicknessZ,
  ]);
  assert.equal(fitStd.fits, true, `Standard bread slice must fit (clearance: ${fitStd.clearanceMm.join(',')})`);

  const fitBagel = checkBreadFitsToasterSlot(sockets2[0], [0.11, 0.11, 0.03]);
  assert.equal(fitBagel.fits, true, 'Halved artisan bagel must fit wide 36mm slot');

  const fitOversize = checkBreadFitsToasterSlot(sockets2[0], [0.116, 0.118, 0.045]);
  assert.equal(fitOversize.fits, false, '45mm thick slab must be rejected by 32mm max slot thickness');

  // Cycle timing & Bagel coil asymmetry
  const cycle1 = computeToasterCycleSpec({ slotCount: 2, shadeLevel: 1, bagelMode: false, defrostMode: false, isToasting: true });
  const cycle6 = computeToasterCycleSpec({ slotCount: 2, shadeLevel: 6, bagelMode: false, defrostMode: false, isToasting: true });
  const cycleDefrost = computeToasterCycleSpec({ slotCount: 2, shadeLevel: 3, bagelMode: false, defrostMode: true, isToasting: true });
  const cycle3 = computeToasterCycleSpec({ slotCount: 2, shadeLevel: 3, bagelMode: false, defrostMode: false, isToasting: true });
  const cycleBagel = computeToasterCycleSpec({ slotCount: 2, shadeLevel: 3, bagelMode: true, defrostMode: false, isToasting: true });
  assert.ok(cycle6.realWorldDurationSec > cycle1.realWorldDurationSec);
  assert.ok(cycleDefrost.realWorldDurationSec > cycle3.realWorldDurationSec);
  assert.equal(cycleBagel.innerCoilHeat01, 1);
  assert.ok(cycleBagel.outerCoilHeat01 < 0.25, 'Bagel mode must dim outer crust-side heaters');

  // 2. Catalog discovery in Appliances & Culinary
  const catalog = buildProceduralCatalog();
  const toasterSearch = filterProceduralCatalog(catalog, 'toaster', 'Appliances & Culinary');
  assert.ok(
    toasterSearch.some((e) => e.id === 'custom:appliance_toaster_v1'),
    'Catalog must expose appliance_toaster_v1 under Appliances & Culinary',
  );

  const assetDef = getCustomParametricAsset('appliance_toaster_v1')!;
  assert.ok(assetDef, 'appliance_toaster_v1 definition must be registered');
  assert.equal(assetDef.presets.length, 3);

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xd0d6de, metalness: 0.9, roughness: 0.14 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x22262e, roughness: 0.55 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xe59a38, metalness: 0.85, roughness: 0.25 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xff5a18, emissive: 0xff5a18 }),
    maps: {} as never,
    dispose: () => {},
  };

  // 3. All 3 presets pass 6-point Sanity Gate & emit clean Three.js Port code
  for (const preset of assetDef.presets) {
    const recipe = structuredClone(preset.recipe);
    const gen = generateAssetForRecipe(recipe, dummyMats, true);
    const assetRoot = new THREE.Group();
    assetRoot.name = 'assetRoot';
    assetRoot.add(gen.root);
    const off = groundAssetRootWithOffset(assetRoot, 0);
    const colliders = synthesizeColliders(assetRoot, recipe);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? recipe.vrmAnchors, off);
    const sanity = runSanityGateAudit(assetRoot, colliders, { recipe, vrmAnchors: anchors });

    assert.equal(
      sanity.overall,
      'PASS',
      `Toaster preset ${preset.id} must pass Sanity Gate (failed: ${sanity.checks
        .filter((c) => c.status !== 'PASS')
        .map((c) => `${c.label}: ${c.detail}`)
        .join('; ')})`,
    );
    assert.ok(anchors.length >= 2, `Toaster preset ${preset.id} must include VRM hand-grip anchors`);

    const code = generateStandaloneThreeModule(recipe, colliders);
    assert.ok(code.includes('FOOD_SOCKET_BREAD_SLOT_'), 'Standalone Three.js export must emit bread sockets');
    assert.ok(code.includes('BreadCarriagePivot'), 'Standalone Three.js export must preserve BreadCarriagePivot');
    assert.ok(code.includes('EXPORTED_RAPIER_COLLIDERS'), 'Standalone Three.js export must embed Rapier colliders');
    assert.ok(code.includes('EXPORTED_VRM_SOCKETS'), 'Standalone Three.js export must embed VRM sockets');

    gen.dispose();
  }

  // 4. Interactive bridge & ELYSIUM Multi-LOD export on 4-slice toaster
  const preset4 = assetDef.presets.find((p) => p.id === 'toaster_artisan_4slice')!;
  const recipe4 = structuredClone(preset4.recipe);
  const gen4 = generateAssetForRecipe(recipe4, dummyMats, true);
  assert.ok(gen4.interactiveBridge, 'Toaster must expose interactiveBridge');

  const sInit = gen4.interactiveBridge!.getState();
  assert.equal(sInit.kind, 'toaster_appliance');
  if (sInit.kind === 'toaster_appliance') {
    assert.equal(sInit.slotCount, 4);
    assert.equal(sInit.foodSocketIds.length, 4);
    assert.equal(sInit.isToasting, false);
    assert.equal(sInit.powerWatts, 0);
  }

  const initBagel = sInit.kind === 'toaster_appliance' ? sInit.bagelMode : false;
  const initGuide = sInit.kind === 'toaster_appliance' ? sInit.showBreadGuide : false;

  gen4.interactiveBridge!.dispatchAction('toaster_set_shade', '1');
  gen4.interactiveBridge!.dispatchAction('toaster_toggle_bagel');
  gen4.interactiveBridge!.dispatchAction('toaster_toggle_defrost');
  gen4.interactiveBridge!.dispatchAction('toaster_toggle_crumb_tray');
  gen4.interactiveBridge!.dispatchAction('toaster_toggle_cutaway');
  gen4.interactiveBridge!.dispatchAction('toaster_toggle_bread_guide');
  gen4.interactiveBridge!.dispatchAction('toaster_push_lever');

  const sToasting = gen4.interactiveBridge!.getState();
  assert.equal(sToasting.kind, 'toaster_appliance');
  if (sToasting.kind === 'toaster_appliance') {
    assert.equal(sToasting.isToasting, true);
    assert.equal(sToasting.bagelMode, !initBagel);
    assert.equal(sToasting.defrostMode, true);
    assert.equal(sToasting.crumbTrayOut, true);
    assert.equal(sToasting.cutawayOpen, true);
    assert.equal(sToasting.showBreadGuide, !initGuide);
    assert.ok(sToasting.powerWatts > 0, 'Active toasting cycle must draw wattage');
  }

  // Advance simulation until automatic spring pop-up completes (dt clamped cleanly at 0.05s)
  const wind = new THREE.Vector3();
  for (let i = 0; i < 130; i++) {
    gen4.update(0.05, i * 0.05, 0, wind);
  }
  const sDone = gen4.interactiveBridge!.getState();
  if (sDone.kind === 'toaster_appliance') {
    assert.equal(sDone.isToasting, false, 'Toaster must auto-pop when cycle completes');
    assert.equal(sDone.completedCycles, 1, 'Completed cycle counter must increment on pop-up');
  }

  // Test High-Lift and Cancel
  gen4.interactiveBridge!.dispatchAction('toaster_high_lift');
  const sLift = gen4.interactiveBridge!.getState();
  if (sLift.kind === 'toaster_appliance') {
    assert.equal(sLift.highLiftActive, true);
  }
  gen4.interactiveBridge!.dispatchAction('toaster_push_lever');
  gen4.interactiveBridge!.dispatchAction('toaster_cancel');
  const sCanceled = gen4.interactiveBridge!.getState();
  if (sCanceled.kind === 'toaster_appliance') {
    assert.equal(sCanceled.isToasting, false);
    assert.equal(sCanceled.powerWatts, 0);
  }

  // ELYSIUM Multi-LOD Export must preserve all 4 FOOD_SOCKET_BREAD_SLOT_N nodes inside BreadCarriagePivot and strip bread clearance guides
  const root4 = new THREE.Group();
  root4.name = 'assetRoot';
  root4.add(gen4.root);
  const off4 = groundAssetRootWithOffset(root4, 0);
  const colliders4 = synthesizeColliders(root4, recipe4);
  const anchors4 = offsetVrmAnchors(gen4.vrmAnchors ?? recipe4.vrmAnchors, off4);
  const sanity4 = runSanityGateAudit(root4, colliders4, { recipe: recipe4, vrmAnchors: anchors4 });

  const pkg4 = buildElysiumMultiLodExportPackage(
    root4,
    recipe4,
    colliders4,
    sanity4,
    anchors4,
    'appliance_toaster_v1',
  );
  const lod0 = pkg4.exportRoot.getObjectByName('LOD0')!;
  const lod1 = pkg4.exportRoot.getObjectByName('LOD1')!;
  const lod2 = pkg4.exportRoot.getObjectByName('LOD2')!;
  assert.ok(lod0 && lod1 && lod2);
  assert.ok(lod0.getObjectByName('BreadCarriagePivot'), 'LOD0 must preserve BreadCarriagePivot');
  assert.ok(lod1.getObjectByName('BreadCarriagePivot'), 'LOD1 must preserve BreadCarriagePivot');
  assert.ok(lod2.getObjectByName('BreadCarriagePivot'), 'LOD2 must preserve BreadCarriagePivot');
  assert.ok(lod0.getObjectByName('CrumbTrayPivot'), 'LOD0 must preserve CrumbTrayPivot');
  assert.ok(lod0.getObjectByName('BrowningDialPivot'), 'LOD0 must preserve BrowningDialPivot');
  for (let i = 1; i <= 4; i++) {
    assert.ok(lod0.getObjectByName(`FOOD_SOCKET_BREAD_SLOT_${i}`), `LOD0 must preserve FOOD_SOCKET_BREAD_SLOT_${i}`);
    assert.ok(lod2.getObjectByName(`FOOD_SOCKET_BREAD_SLOT_${i}`), `LOD2 must preserve FOOD_SOCKET_BREAD_SLOT_${i}`);
  }
  assert.equal((pkg4.manifest.foodSockets ?? []).length, 4, 'ELYSIUM manifest must list all 4 bread foodSockets');
  assert.equal(
    pkg4.exportRoot.getObjectByName('BreadFitGuide_1'),
    undefined,
    'Translucent bread fit clearance guide proxies must never leak into exported GLB',
  );

  gen4.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('36. Food & Bakery section (Bread Slice, Artisan Loaf & Boiled Bagel) passes Sanity Gate, toaster-socket compatibility, live toaster bread browning, and ELYSIUM Multi-LOD export', () => {
  // 1. Pure breadMath verification: Maillard browning stages, nutrition & toaster slot fit
  assert.equal(FOOD_BAKERY_ASSET_IDS.length, 3);
  const freshPal = computeMaillardToastPalette('pullman_white', 0);
  const goldenPal = computeMaillardToastPalette('pullman_white', 0.52);
  const darkPal = computeMaillardToastPalette('pullman_white', 0.94);
  assert.equal(freshPal.stageLabel, 'Fresh Soft');
  assert.equal(goldenPal.stageLabel, 'Golden Crisp');
  assert.equal(darkPal.stageLabel, 'Dark Charred');
  assert.ok(goldenPal.toastRoughness !== freshPal.toastRoughness || goldenPal.crumbHex !== freshPal.crumbHex);

  const slicePlain = computeBreadNutrition({ kind: 'bread_slice', style: 'pullman_white', spread: 'none', bitesTaken: 0 });
  const sliceButter = computeBreadNutrition({ kind: 'bread_slice', style: 'pullman_white', spread: 'butter', bitesTaken: 0 });
  const sliceBitten = computeBreadNutrition({ kind: 'bread_slice', style: 'pullman_white', spread: 'butter', bitesTaken: 2, maxBites: 4 });
  assert.ok(sliceButter.totalKcal > slicePlain.totalKcal, 'Adding butter must add kcal');
  assert.equal(sliceBitten.remainingKcal, Math.round(sliceButter.totalKcal * 0.5));

  const compatSlice = verifyBreadToasterCompatibility('bread_slice', 0.018);
  const compatLoaf = verifyBreadToasterCompatibility('artisan_loaf', 0.018);
  const compatBagel = verifyBreadToasterCompatibility('artisan_bagel', 0.024);
  assert.equal(compatSlice.fitsWideSlot, true, '18 mm bread slice must fit wide 36 mm toaster slot');
  assert.equal(compatLoaf.fitsWideSlot, true, '18 mm loaf slices must fit wide 36 mm toaster slot');
  assert.equal(compatBagel.fitsWideSlot, true, '24 mm halved bagel must fit wide 36 mm toaster slot');

  // 2. Catalog discovery in Food & Bakery category
  const catalog = buildProceduralCatalog();
  const foodItems = filterProceduralCatalog(catalog, '', 'Food & Bakery');
  assert.equal(
    foodItems.length,
    11,
    'Food & Bakery category must list 3 breads + 5 culinary dishes + Artisan Pizza + 2 Farm-to-Zaa sub-parts',
  );
  for (const id of FOOD_BAKERY_ASSET_IDS) {
    assert.ok(foodItems.some((e) => e.id === `custom:${id}`), `Catalog missing custom:${id}`);
  }

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xe8d9b8, roughness: 0.8 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x9c622c, roughness: 0.7 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xf4d468, roughness: 0.35 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xff5a18, emissive: 0xff5a18 }),
    maps: {} as never,
    dispose: () => {},
  };

  // 3. All 3 bread assets × all 3 presets pass 6-point Sanity Gate + VRM anchors + standalone codegen
  for (const id of FOOD_BAKERY_ASSET_IDS) {
    const def = getCustomParametricAsset(id)!;
    assert.ok(def, `Missing custom asset definition for ${id}`);
    assert.equal(def.category, 'Food & Bakery');
    assert.equal(def.presets.length, 3);

    for (const preset of def.presets) {
      const recipe = structuredClone(preset.recipe);
      const gen = generateAssetForRecipe(recipe, dummyMats, true);
      const wrap = new THREE.Group();
      wrap.name = 'assetRoot';
      wrap.add(gen.root);
      const off = groundAssetRootWithOffset(wrap, 0);
      const col = synthesizeColliders(wrap, recipe);
      const anchors = offsetVrmAnchors(gen.vrmAnchors ?? recipe.vrmAnchors, off);
      const sanity = runSanityGateAudit(wrap, col, { recipe, vrmAnchors: anchors });

      assert.equal(
        sanity.overall,
        'PASS',
        `${id}/${preset.id} must pass Sanity Gate (failed: ${sanity.checks
          .filter((c) => c.status !== 'PASS')
          .map((c) => `${c.label}: ${c.detail}`)
          .join('; ')})`,
      );
      assert.ok(anchors.some((a) => a.role === 'hand_grip_r'), `${id}/${preset.id} must expose VRM hand_grip_r`);

      const code = generateStandaloneThreeModule(recipe, col);
      assert.ok(code.includes("import * as THREE from 'three';"), `${id} codegen must import THREE`);
      assert.ok(!code.includes('Math.random'), `${id} codegen must never use Math.random`);

      gen.dispose();
    }
  }

  // 4. Interactive bridge transitions for Bread Slice, Artisan Loaf & Bagel
  const wind = new THREE.Vector3();
  const sliceGen = generateAssetForRecipe(getDefaultCustomAssetRecipe('food_bread_slice'), dummyMats, true);
  assert.ok(sliceGen.interactiveBridge);
  sliceGen.interactiveBridge!.dispatchAction('food_toast_step');
  sliceGen.interactiveBridge!.dispatchAction('food_set_spread', 'butter');
  sliceGen.interactiveBridge!.dispatchAction('food_take_bite');
  sliceGen.interactiveBridge!.dispatchAction('food_toggle_plate');
  sliceGen.update(0.05, 0.25, 0, wind);
  const sSlice = sliceGen.interactiveBridge!.getState();
  assert.equal(sSlice.kind, 'food_bakery');
  if (sSlice.kind === 'food_bakery') {
    assert.ok(sSlice.toastLevel01 > 0.2, 'Bread slice toast level must advance');
    assert.equal(sSlice.spreadId, 'butter');
    assert.equal(sSlice.bitesTaken, 1);
    assert.equal(sSlice.platedFlat, true);
  }
  sliceGen.dispose();

  const loafGen = generateAssetForRecipe(getDefaultCustomAssetRecipe('food_artisan_loaf'), dummyMats, true);
  const initSlices = (loafGen.interactiveBridge!.getState() as { slicesCut: number }).slicesCut;
  loafGen.interactiveBridge!.dispatchAction('food_slice_loaf');
  loafGen.update(0.05, 0.2, 0, wind);
  const afterSlices = (loafGen.interactiveBridge!.getState() as { slicesCut: number }).slicesCut;
  assert.equal(afterSlices, (initSlices >= 5 ? 0 : initSlices + 1), 'Artisan loaf must advance cut slices');
  loafGen.dispose();

  const bagelGen = generateAssetForRecipe(getDefaultCustomAssetRecipe('food_artisan_bagel'), dummyMats, true);
  const initHalved = (bagelGen.interactiveBridge!.getState() as { bagelHalved: boolean }).bagelHalved;
  bagelGen.interactiveBridge!.dispatchAction('food_toggle_bagel_half');
  bagelGen.interactiveBridge!.dispatchAction('food_toast_step');
  bagelGen.update(0.05, 0.2, 0, wind);
  const afterBagel = bagelGen.interactiveBridge!.getState();
  if (afterBagel.kind === 'food_bakery') {
    assert.equal(afterBagel.bagelHalved, !initHalved);
    assert.ok(afterBagel.toastLevel01 > 0.5);
  }
  bagelGen.dispose();

  // 5. LIVE TOASTER + BREAD INTEGRATION: Mount bread into FOOD_SOCKET_BREAD_SLOT_1..N and brown it live!
  const toasterRecipe = getDefaultCustomAssetRecipe('appliance_toaster_v1');
  const toasterGen = generateAssetForRecipe(toasterRecipe, dummyMats, true);
  assert.ok(toasterGen.interactiveBridge);
  toasterGen.interactiveBridge!.dispatchAction('toaster_set_bread', 'pullman_white');
  const tLoaded = toasterGen.interactiveBridge!.getState();
  assert.equal(tLoaded.kind, 'toaster_appliance');
  if (tLoaded.kind === 'toaster_appliance') {
    assert.equal(tLoaded.loadedBreadMode, 'pullman_white');
    assert.equal(tLoaded.loadedBreadToast01, 0);
  }
  const slot1 = toasterGen.root.getObjectByName('FOOD_SOCKET_BREAD_SLOT_1')!;
  assert.ok(slot1 && slot1.children.length === 1, 'FOOD_SOCKET_BREAD_SLOT_1 must mount live procedural bread child');
  assert.equal(slot1.userData.foodSlot.slotOccupied, true, 'slotOccupied flag must flip true when bread is loaded');

  toasterGen.interactiveBridge!.dispatchAction('toaster_set_shade', '4');
  toasterGen.interactiveBridge!.dispatchAction('toaster_start_toast');
  for (let i = 0; i < 260; i++) {
    toasterGen.update(0.05, i * 0.05, 0, wind);
  }
  const tToasted = toasterGen.interactiveBridge!.getState();
  if (tToasted.kind === 'toaster_appliance') {
    assert.equal(tToasted.isToasting, false, 'Toaster cycle with bread must auto-pop on completion');
    assert.ok(
      tToasted.loadedBreadToast01 > 0.35,
      `Mounted bread must brown during toaster cycle (got ${tToasted.loadedBreadToast01})`,
    );
  }

  // Loading halved bagels auto-enables Bagel Mode!
  toasterGen.interactiveBridge!.dispatchAction('toaster_set_bread', 'bagel_half');
  const tBagel = toasterGen.interactiveBridge!.getState();
  if (tBagel.kind === 'toaster_appliance') {
    assert.equal(tBagel.loadedBreadMode, 'bagel_half');
    assert.equal(tBagel.bagelMode, true, 'Loading halved bagels must auto-enable Bagel Mode');
  }
  toasterGen.dispose();

  // 6. ELYSIUM Multi-LOD Export on food_bread_slice preserves BreadSlicePivot & VRM sockets
  const sliceRec = getDefaultCustomAssetRecipe('food_bread_slice');
  const sliceGenExport = generateAssetForRecipe(sliceRec, dummyMats, true);
  const expRoot = new THREE.Group();
  expRoot.name = 'assetRoot';
  expRoot.add(sliceGenExport.root);
  const expOff = groundAssetRootWithOffset(expRoot, 0);
  const expCol = synthesizeColliders(expRoot, sliceRec);
  const expAnchors = offsetVrmAnchors(sliceGenExport.vrmAnchors ?? sliceRec.vrmAnchors, expOff);
  const expSanity = runSanityGateAudit(expRoot, expCol, { recipe: sliceRec, vrmAnchors: expAnchors });
  const expPkg = buildElysiumMultiLodExportPackage(expRoot, sliceRec, expCol, expSanity, expAnchors, 'food_bread_slice');
  assert.ok(expPkg.exportRoot.getObjectByName('LOD0')?.getObjectByName('BreadSlicePivot'));
  assert.ok(expPkg.exportRoot.getObjectByName('LOD1')?.getObjectByName('BreadSlicePivot'));
  assert.ok(expPkg.exportRoot.getObjectByName('LOD2')?.getObjectByName('BreadSlicePivot'));
  sliceGenExport.dispose();

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('37. Profession Studio Workspaces (8 profiles incl. Computer Engineer) & 5 Fruit and Veggie Culinary Dishes pass catalog resolution, 6-point Sanity Gate, nutrition math, and interactive culinary actions', () => {
  // 1. Verify all 15 Profession Studio Workspaces resolve 100% of featured assets to real registered custom assets
  assert.equal(PROFESSION_PROFILES.length, 15, 'Studio must ship 15 profession workspace profiles incl. Construction & Home Depot, G2G Force, Archivist, Angler, Housekeeper & Doctor');
  const mainIds = new Set(getMainCustomAssets().map((a) => a.id));
  for (const prof of PROFESSION_PROFILES) {
    assert.ok(prof.featuredAssets.length >= 4, `${prof.id} must curate >= 4 featured assets`);
    for (const item of prof.featuredAssets) {
      assert.ok(
        mainIds.has(item.assetId),
        `Profession "${prof.id}" references unknown assetId "${item.assetId}"`,
      );
    }
  }

  // 2. Verify pure culinary dish nutrition & roast stage math
  assert.equal(CULINARY_DISH_ASSET_IDS.length, 5);
  const avoPlain = computeDishNutrition({ dishId: 'food_avocado_toast', garnishEnabled: false, bitesTaken: 0 });
  const avoEgg = computeDishNutrition({ dishId: 'food_avocado_toast', garnishEnabled: true, bitesTaken: 0 });
  assert.ok(avoEgg.totalKcal > avoPlain.totalKcal, 'Adding soft-poached egg must increase dish kcal');
  assert.equal(computeRoastStageLabel(0.05), 'Fresh Crisp');
  assert.equal(computeRoastStageLabel(0.55), 'Golden Caramelized');
  assert.equal(computeRoastStageLabel(0.9), 'Deep Charred Sear');

  // 3. Build, 6-point Sanity Gate audit & exercise interactive actions on ALL 5 dishes × 3 presets (15 variants!)
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xede8de, roughness: 0.3 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x2f7c33, roughness: 0.65 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xe59a38, roughness: 0.25 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };
  const wind = new THREE.Vector3();

  for (const dishId of CULINARY_DISH_ASSET_IDS) {
    const def = getCustomParametricAsset(dishId);
    assert.equal(def.category, 'Food & Bakery');
    assert.equal(def.presets.length, 3, `${dishId} must ship 3 distinct culinary presets`);

    for (const preset of def.presets) {
      const gen = generateAssetForRecipe(preset.recipe, dummyMats, true);
      const wrap = new THREE.Group();
      wrap.add(gen.root);
      const off = groundAssetRootWithOffset(wrap, 0);
      const col = synthesizeColliders(wrap, preset.recipe);
      const anchors = offsetVrmAnchors(gen.vrmAnchors ?? preset.recipe.vrmAnchors, off);
      const audit = runSanityGateAudit(wrap, col, { recipe: preset.recipe, vrmAnchors: anchors });

      const summary = audit.checks.map((c) => `${c.id}=${c.status}(${c.detail})`).join(' | ');
      assert.equal(audit.overall, 'PASS', `${dishId}/${preset.id} failed Sanity Gate: ${summary}`);
      assert.ok(audit.drawCalls <= 18, `${dishId}/${preset.id} drawCalls=${audit.drawCalls} should stay lean (<= 18)`);

      // Exercise interactive dish controls & verify culinary_dish HUD snapshot
      assert.ok(gen.interactiveBridge, `${dishId} must expose interactiveBridge`);
      const st0 = gen.interactiveBridge.getState();
      assert.equal(st0.kind, 'food_bakery');
      if (st0.kind === 'food_bakery') {
        assert.equal(st0.foodKind, 'culinary_dish');
        assert.ok(st0.ingredientsSummary && st0.ingredientsSummary.length > 10);
      }
      gen.interactiveBridge.dispatchAction('food_dish_primary');
      gen.interactiveBridge.dispatchAction('food_dish_secondary');
      gen.interactiveBridge.dispatchAction('food_take_bite');
      gen.update(0.05, 0.2, 0.15, wind);
      gen.interactiveBridge.dispatchAction('food_reset_fresh');
      gen.dispose();
    }

    const code = generateStandaloneThreeModule(getDefaultCustomAssetRecipe(dishId), null);
    assert.ok(code.includes("import * as THREE from 'three';"));
    assert.ok(!code.includes('Math.random'));
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('38. Rideable & Milkable Pasture Cow (livestock_cow_v1) ships 4 breeds, 4 named Teat Milking Sockets, 10 VRM 1.0 anchors, 8 Primal Cuts, strict Sanity Gate, and ELYSIUM Multi-LOD export', () => {
  // 1. Pure cowMath & dairy milking verification
  assert.equal(Object.keys(COW_BREEDS).length, 4, 'Pasture Cow must ship 4 heritage breeds');
  assert.equal(COW_PRIMAL_CUTS.length, 8, 'Pasture Cow must include all 8 major beef primal cuts');
  assert.equal(COW_MILKING_SOCKETS.length, 4, 'Pasture Cow must define all 4 teat milking sockets');
  const rib = getPrimalCutById('rib');
  const shortLoin = getPrimalCutById('short_loin');
  assert.ok(rib.retailCuts.includes('Ribeye'));
  assert.ok(shortLoin.retailCuts.includes('Filet Mignon'));

  const pull1 = stepCowMilkingPull({ udderFullness01: 0.9, milkPailLiters: 0, totalLitersMilked: 0 }, COW_BREEDS.holstein);
  assert.ok(pull1.extractedLiters > 1.0, 'Holstein milking pull must extract fresh milk');
  assert.ok(pull1.udderFullness01 < 0.9, 'Udder fullness must decrease after milking');
  assert.equal(pull1.milkPailLiters, pull1.extractedLiters);
  const fullPailPull = stepCowMilkingPull({ udderFullness01: 0.9, milkPailLiters: 12.0, totalLitersMilked: 12.0 }, COW_BREEDS.holstein);
  assert.equal(fullPailPull.extractedLiters, 0);
  assert.equal(fullPailPull.pailFull, true);

  // 2. Catalog discovery + VRM Rider Mount Classifier
  const catalog = buildProceduralCatalog();
  const ranchItems = filterProceduralCatalog(catalog, '', 'Livestock & Ranch');
  assert.ok(ranchItems.some((e) => e.id === 'custom:livestock_cow_v1'), 'Livestock & Ranch category must include livestock_cow_v1');

  const cowDef = getCustomParametricAsset('livestock_cow_v1');
  assert.equal(cowDef.presets.length, 4);
  assert.equal(getRequiredVrmMountKind(cowDef.presets[0].recipe), 'creature', 'Pasture Cow must enforce strict VRM creature rider anchors');

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xf4f2eb, roughness: 0.8 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x6c3c1e, roughness: 0.45 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd6a84c, metalness: 0.85, roughness: 0.22 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };
  const wind = new THREE.Vector3();

  // 3. Audit all 4 breed presets against strict 6-point VRM Rider Sanity Gate + Milking Sockets
  for (const preset of cowDef.presets) {
    const gen = generateAssetForRecipe(preset.recipe, dummyMats, true);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, preset.recipe);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? preset.recipe.vrmAnchors, off);
    const audit = runSanityGateAudit(wrap, col, { recipe: preset.recipe, vrmAnchors: anchors });

    const summary = audit.checks.map((c) => `${c.id}=${c.status}(${c.detail})`).join(' | ');
    assert.equal(audit.overall, 'PASS', `livestock_cow_v1/${preset.id} failed Sanity Gate: ${summary}`);
    assert.ok(audit.drawCalls <= 32, `livestock_cow_v1/${preset.id} drawCalls=${audit.drawCalls} must stay <= 32`);
    assert.ok(anchors.length >= 10, `Cow must expose 10 VRM anchors (6 rider + 4 milking), got ${anchors.length}`);
    assert.ok(anchors.some((a) => a.role === 'sit_bone'), 'Cow must expose VRM sit_bone');
    assert.ok(anchors.some((a) => a.role === 'foot_rest_l') && anchors.some((a) => a.role === 'foot_rest_r'), 'Cow must expose stirrup footrests');
    assert.ok(anchors.some((a) => a.id === 'cow_milk_stool_sit'), 'Cow must expose VRM milking stool seat socket');
    assert.ok(anchors.some((a) => a.id === 'cow_milk_teat_grip_l') && anchors.some((a) => a.id === 'cow_milk_teat_grip_r'), 'Cow must expose VRM milking teat hand sockets');

    // Verify all 4 named teat sockets + pail & stool floor anchors exist in 3D hierarchy
    for (const sock of COW_MILKING_SOCKETS) {
      const node = gen.root.getObjectByName(sock.nodeName);
      assert.ok(node, `Missing ${sock.nodeName} on ${preset.id}`);
      assert.ok(node.userData.milkingSocket, `Missing milkingSocket userData on ${sock.nodeName}`);
    }
    assert.ok(gen.root.getObjectByName('MILKING_PAIL_ANCHOR'), `Missing MILKING_PAIL_ANCHOR on ${preset.id}`);
    assert.ok(gen.root.getObjectByName('MILKING_STOOL_ANCHOR'), `Missing MILKING_STOOL_ANCHOR on ${preset.id}`);

    // Verify interactive pet mount, live milking & 8-zone primal cut breakdown bridge
    assert.ok(gen.interactiveBridge);
    const beforePailL = (gen.interactiveBridge.getState() as { milkPailLiters: number }).milkPailLiters;
    gen.interactiveBridge.dispatchAction('cow_milk');
    gen.interactiveBridge.dispatchAction('cow_pet');
    gen.interactiveBridge.dispatchAction('cow_feed_treat');
    gen.interactiveBridge.dispatchAction('cow_select_cut', 'short_loin');
    gen.update(0.05, 0.4, 0, wind);

    const st = gen.interactiveBridge.getState();
    assert.equal(st.kind, 'livestock_cow');
    if (st.kind === 'livestock_cow') {
      assert.equal(st.petsGiven, 1);
      assert.equal(st.treatsFed, 1);
      assert.ok(st.milkPailLiters > beforePailL, 'cow_milk must fill the galvanized milk pail');
      assert.equal(st.milkingStationVisible, true);
      assert.equal(st.milkingActive, true);
      assert.equal(st.milkSocketIds.length, 6);
      assert.equal(st.primalChartVisible, true);
      assert.equal(st.selectedCutId, 'short_loin');
      assert.ok(st.activeCut.retailCuts.includes('T-Bone'));
    }

    gen.interactiveBridge.dispatchAction('cow_empty_pail');
    assert.equal((gen.interactiveBridge.getState() as { milkPailLiters: number }).milkPailLiters, 0);

    const beforeSaddle = (gen.interactiveBridge.getState() as { saddleMounted: boolean }).saddleMounted;
    gen.interactiveBridge.dispatchAction('cow_toggle_saddle');
    assert.equal((gen.interactiveBridge.getState() as { saddleMounted: boolean }).saddleMounted, !beforeSaddle);

    gen.dispose();
  }

  // 4. Verify ELYSIUM Multi-LOD Export preserves CowSaddlePivot, CowHeadPivot, Milking Sockets & VRM Anchors
  const defaultCowRec = getDefaultCustomAssetRecipe('livestock_cow_v1');
  const cowGen = generateAssetForRecipe(defaultCowRec, dummyMats, true);
  const expRoot = new THREE.Group();
  expRoot.name = 'assetRoot';
  expRoot.add(cowGen.root);
  const expOff = groundAssetRootWithOffset(expRoot, 0);
  const expCol = synthesizeColliders(expRoot, defaultCowRec);
  const expAnchors = offsetVrmAnchors(cowGen.vrmAnchors ?? defaultCowRec.vrmAnchors, expOff);
  const expSanity = runSanityGateAudit(expRoot, expCol, { recipe: defaultCowRec, vrmAnchors: expAnchors });
  const expPkg = buildElysiumMultiLodExportPackage(expRoot, defaultCowRec, expCol, expSanity, expAnchors, 'livestock_cow_v1');
  assert.ok(expPkg.exportRoot.getObjectByName('LOD0')?.getObjectByName('CowSaddlePivot'));
  assert.ok(expPkg.exportRoot.getObjectByName('LOD0')?.getObjectByName('MILKING_SOCKET_TEAT_FL'));
  assert.ok(expPkg.exportRoot.getObjectByName('LOD0')?.getObjectByName('MILKING_PAIL_ANCHOR'));
  assert.ok(expPkg.exportRoot.getObjectByName('LOD1')?.getObjectByName('CowHeadPivot'));
  assert.ok(expPkg.exportRoot.getObjectByName('VRM_ANCHOR_cow_rider_sit_bone'));
  assert.ok(expPkg.exportRoot.getObjectByName('VRM_ANCHOR_cow_milk_teat_grip_l'));
  assert.ok(expPkg.exportRoot.getObjectByName('VRM_ANCHOR_cow_milk_stool_sit'));
  cowGen.dispose();

  const cowCode = generateStandaloneThreeModule(defaultCowRec, null);
  assert.ok(cowCode.includes("import * as THREE from 'three';"));
  assert.ok(cowCode.includes('CowSaddlePivot'));
  assert.ok(cowCode.includes('MILKING_SOCKET_TEAT_FL'));
  assert.ok(!cowCode.includes('Math.random'));

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('39. Upgraded Library (13 Visual Departments incl. Medical, Music & Housekeeping, Quick-Jump Spotlight search, Favorites, Recents & Pin-to-Bench) accounts for 100% of catalog items with clean taxonomy', () => {
  const catalog = buildProceduralCatalog([]);
  const mainCount = catalog.filter((e) => !e.isSubPart).length;

  // 1. All 14 Visual Departments sum cleanly to 100% of main catalog entries (zero missed items)
  const grouped = groupMainEntriesByDepartment(catalog);
  assert.equal(grouped.length, 14);
  assert.equal(LIBRARY_DEPARTMENTS.length, 14);
  const groupedTotal = grouped.reduce((acc, g) => acc + g.count, 0);
  assert.equal(groupedTotal, mainCount, `Expected all ${mainCount} main assets grouped across 14 departments, got ${groupedTotal}`);
  for (const g of grouped) {
    assert.ok(g.count >= 1, `Department ${g.department.label} should not be empty`);
  }

  // 1b. Every single catalog item (including all sub-parts) must explicitly map to a department category (zero fallback dumps)
  for (const entry of catalog) {
    if (entry.kind === 'core_family' || entry.kind === 'saved_variant') continue;
    const mapped = LIBRARY_DEPARTMENTS.some((d) => d.categories.includes(entry.category));
    assert.ok(mapped, `Unmapped category "${entry.category}" on asset ${entry.id}`);
  }

  // 1c. Strict category hygiene: calculator & toaster stay out of Housekeeping; instruments/lighthouse/telecom/dinosaurs/medical live in proper departments
  const housekeeperProf = getProfessionProfile('housekeeper');
  assert.ok(!housekeeperProf.featuredAssets.some((f) => f.assetId === 'elec_calculator_v1'), 'Calculator must not be in Housekeeping');
  assert.ok(!housekeeperProf.featuredAssets.some((f) => f.assetId === 'appliance_toaster_v1'), 'Toaster must not be in Housekeeping');
  const engineerProf = getProfessionProfile('engineer');
  assert.ok(!engineerProf.featuredAssets.some((f) => f.assetId === 'appliance_toaster_v1'), 'Toaster must not be in Engineer');
  assert.ok(engineerProf.featuredAssets.some((f) => f.assetId === 'elec_calculator_v1'), 'Calculator belongs in Engineer');

  const allCats = new Set(catalog.map((e) => e.category));
  for (const prof of PROFESSION_PROFILES) {
    if (prof.primaryLibraryCategory !== 'all') {
      assert.ok(
        allCats.has(prof.primaryLibraryCategory),
        `Profession ${prof.id} primaryLibraryCategory "${prof.primaryLibraryCategory}" does not match any real catalog category`,
      );
    }
  }

  const findEntry = (assetId: string) => catalog.find((e) => e.defaultRecipe.customAssetId === assetId);
  assert.equal(getDepartmentForEntry(findEntry('elec_calculator_v1')!).id, 'electronics_computing');
  assert.equal(getDepartmentForEntry(findEntry('radio_tower_v2')!).id, 'electronics_computing');
  assert.equal(getDepartmentForEntry(findEntry('lighthouse_beacon_v2')!).id, 'boats_fishing');
  assert.equal(getDepartmentForEntry(findEntry('inst_drum_kit_v1')!).id, 'music_instruments');
  assert.equal(getDepartmentForEntry(findEntry('trex_creature_v2')!).id, 'procedural_labs');
  assert.equal(getDepartmentForEntry(findEntry('med_hospital_bed_v1')!).id, 'medical_healthcare');
  assert.equal(getDepartmentForEntry(findEntry('med_diagnostics_v1')!).id, 'medical_healthcare');

  // 2. Quick-Jump Spotlight search ranks exact/prefix matches first
  const cowHits = searchQuickJumpEntries(catalog, 'cow', 5);
  assert.ok(cowHits.length >= 1);
  assert.equal(cowHits[0].defaultRecipe.customAssetId, 'livestock_cow_v1');

  const toastHits = searchQuickJumpEntries(catalog, 'toast', 6);
  assert.ok(toastHits.some((e) => e.defaultRecipe.customAssetId === 'appliance_toaster_v1'));
  assert.ok(toastHits.some((e) => e.defaultRecipe.customAssetId === 'food_avocado_toast'));

  const jetHits = searchQuickJumpEntries(catalog, '747', 5);
  assert.ok(jetHits.length >= 1);
  assert.equal(jetHits[0].defaultRecipe.customAssetId, 'aircraft_boeing_747');

  // 3. Favorites, Recents (MRU dedup + cap), and Pin-to-Bench pure state transitions
  let favs = toggleFavoriteId([], 'custom:livestock_cow_v1');
  assert.deepEqual(favs, ['custom:livestock_cow_v1']);
  favs = toggleFavoriteId(favs, 'custom:food_avocado_toast');
  assert.deepEqual(favs, ['custom:food_avocado_toast', 'custom:livestock_cow_v1']);
  favs = toggleFavoriteId(favs, 'custom:livestock_cow_v1');
  assert.deepEqual(favs, ['custom:food_avocado_toast']);

  let recents: string[] = [];
  for (let i = 1; i <= 12; i++) {
    recents = recordRecentId(recents, `item_${i}`, 8);
  }
  assert.equal(recents.length, 8);
  assert.equal(recents[0], 'item_12');
  recents = recordRecentId(recents, 'item_6', 8);
  assert.equal(recents[0], 'item_6');
  assert.equal(new Set(recents).size, 8);

  let pins = togglePinnedAssetId([], 'livestock_cow_v1');
  assert.deepEqual(pins, ['livestock_cow_v1']);
  pins = togglePinnedAssetId(pins, 'livestock_cow_v1');
  assert.deepEqual(pins, []);

  // 4. Every profession resolves cleanly to a department (or null for Pro Forge home)
  assert.equal(getDepartmentForProfession('engineer'), 'electronics_computing');
  assert.equal(getDepartmentForProfession('chef'), 'kitchen_food');
  assert.equal(getDepartmentForProfession('botanist'), 'produce_ranch');
  assert.equal(getDepartmentForProfession('pilot'), 'aviation_vehicles');
  assert.equal(getDepartmentForProfession('musician'), 'music_instruments');
  assert.equal(getDepartmentForProfession('housekeeper'), 'housekeeping_cleaning');
  assert.equal(getDepartmentForProfession('doctor'), 'medical_healthcare');
  assert.equal(getDepartmentForProfession('pro_forge'), null);
});

test('40. Consumable & Wear-Part Lifespans cover 100% of 266 procedurals, match 3D sub-parts, and embed into ELYSIUM exports', () => {
  // 1. Validate every single custom asset (all main objects + sub-parts) has valid non-empty lifespan data
  assert.ok(CUSTOM_PARAMETRIC_ASSETS.length >= 250, `Expected >= 250 custom assets, got ${CUSTOM_PARAMETRIC_ASSETS.length}`);
  for (const def of CUSTOM_PARAMETRIC_ASSETS) {
    const rec = getDefaultCustomAssetRecipe(def.id);
    const profile = getAssetLifespanProfile(rec, def.category);
    assert.ok(profile.overallServiceLife.length >= 3, `${def.id} missing overallServiceLife`);
    assert.ok(profile.shortShelfTag.length >= 3, `${def.id} missing shortShelfTag`);
    assert.ok(profile.items.length >= 2, `${def.id} must list at least 2 consumable/wear entries`);
    for (const item of profile.items) {
      assert.ok(item.id.length > 0 && item.partName.length > 0, `${def.id} consumable missing partName`);
      assert.ok(item.averageLifespan.length > 0, `${def.id}/${item.id} missing averageLifespan`);
      assert.ok(
        Number.isFinite(item.minHours) && item.minHours > 0 && Number.isFinite(item.maxHours) && item.maxHours >= item.minHours,
        `${def.id}/${item.id} invalid hour bounds (${item.minHours}..${item.maxHours})`,
      );
      assert.ok(item.replacementCue.length > 4, `${def.id}/${item.id} missing replacementCue`);
      assert.ok(item.storageOrCareTip.length > 4, `${def.id}/${item.id} missing storageOrCareTip`);
    }
  }

  // 2. Validate all 6 core families
  for (const fam of FAMILY_DEFINITIONS) {
    if (fam.id === 'custom_asset') continue;
    const rec = getDefaultRecipe(fam.id);
    const profile = getAssetLifespanProfile(rec);
    assert.ok(profile.items.length >= 2, `Core family ${fam.id} must have >= 2 consumables`);
    for (const item of profile.items) {
      assert.ok(item.minHours > 0 && item.maxHours >= item.minHours);
    }
  }

  // 3. Verify real-world domain-specific bespoke profiles & sub-part matching
  const aedProfile = getAssetLifespanProfile(getDefaultCustomAssetRecipe('emg_wall_aed_station'), 'Emergency & Safety');
  assert.ok(aedProfile.items.some((c) => /2–3 years/i.test(c.averageLifespan) && /pad/i.test(c.partName)));
  assert.ok(aedProfile.items.some((c) => /4–5 years/i.test(c.averageLifespan) && /battery/i.test(c.partName)));
  const matchedPads = matchSubPartLifespan(aedProfile, 'Pre-Connected Electrode Pads', 'aed_electrode_pads');
  assert.ok(matchedPads && /pad/i.test(matchedPads.partName), 'AED pads sub-part should match electrode pads lifespan');

  const extProfile = getAssetLifespanProfile(getDefaultCustomAssetRecipe('emg_fire_extinguisher_pass'), 'Emergency & Safety');
  assert.ok(extProfile.items.some((c) => /12 years/i.test(c.averageLifespan) && /hydro/i.test(c.partName)));

  const wankelProfile = getAssetLifespanProfile(getDefaultCustomAssetRecipe('eng_wankel_rotary'), 'Propulsion & Engines');
  assert.ok(wankelProfile.items.some((c) => /apex.*seal/i.test(c.partName) && /60,000/i.test(c.averageLifespan)));

  const toasterProfile = getAssetLifespanProfile(getDefaultCustomAssetRecipe('appliance_toaster_v1'), 'Kitchen & Appliances');
  assert.ok(toasterProfile.items.some((c) => /crumb/i.test(c.partName)));
  assert.ok(toasterProfile.items.some((c) => /nichrome|heating/i.test(c.partName)));

  const avoProfile = getAssetLifespanProfile(getDefaultCustomAssetRecipe('food_avocado_toast'), 'Food & Bakery');
  assert.ok(avoProfile.items.some((c) => /2 hours/i.test(c.averageLifespan)));

  const cowProfile = getAssetLifespanProfile(getDefaultCustomAssetRecipe('livestock_cow_v1'), 'Livestock & Ranch');
  assert.ok(/15–20 years/i.test(cowProfile.overallServiceLife));
  const matchedSaddle = matchSubPartLifespan(cowProfile, 'Western Ranch Saddle', 'cow_saddle_assembly');
  assert.ok(matchedSaddle && /saddle/i.test(matchedSaddle.partName), 'Cow saddle sub-part should match saddle lifespan');

  // 4. Verify ELYSIUM export embeds consumableLifespans in both manifest and glTF root userData.elysium
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xcc2222 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x22262e }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xe59a38 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };
  const aedRec = getDefaultCustomAssetRecipe('emg_wall_aed_station');
  const aedGen = getCustomParametricAsset('emg_wall_aed_station').generate(aedRec, dummyMats, false);
  const expRoot = new THREE.Group();
  expRoot.add(aedGen.root);
  const off = groundAssetRootWithOffset(expRoot, 0);
  const col = synthesizeColliders(expRoot, aedRec);
  const anchors = offsetVrmAnchors(aedGen.vrmAnchors ?? aedRec.vrmAnchors, off);
  const sanity = runSanityGateAudit(expRoot, col, { recipe: aedRec, vrmAnchors: anchors });
  const pkg = buildElysiumMultiLodExportPackage(expRoot, aedRec, col, sanity, anchors, 'emg_wall_aed_station');

  assert.ok(pkg.manifest.consumableLifespans, 'ELYSIUM manifest must include consumableLifespans');
  assert.ok(pkg.manifest.consumableLifespans.items.length >= 3);
  const rootExtras = pkg.exportRoot.userData?.elysium as { consumableLifespans?: { overallServiceLife?: string; items?: unknown[] } };
  assert.ok(rootExtras?.consumableLifespans?.overallServiceLife, 'exportRoot.userData.elysium must include consumableLifespans');
  assert.equal(rootExtras.consumableLifespans.items?.length, pkg.manifest.consumableLifespans.items.length);

  aedGen.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('41. Universal Real-World Simulation Data, Living Plant Grow Lab horticulture physics, and ELYSIUM export embedding', () => {
  // 1. Validate getAssetSimulationProfile across 100% of custom assets & core families
  for (const def of CUSTOM_PARAMETRIC_ASSETS) {
    const rec = getDefaultCustomAssetRecipe(def.id);
    const sim = getAssetSimulationProfile(rec, def.category);
    assert.ok(sim.domainLabel.length >= 4, `${def.id} missing domainLabel`);
    assert.ok(sim.thermal.idealAmbientRangeC[0] < sim.thermal.idealAmbientRangeC[1], `${def.id} invalid thermal range`);
    assert.ok(Number.isFinite(sim.structural.realWorldMassKg) && sim.structural.realWorldMassKg > 0, `${def.id} invalid mass`);
    assert.ok(sim.acoustics.activePeakDb >= sim.acoustics.idleDb, `${def.id} peak dB must be >= idle dB`);
    assert.ok(sim.economics.unitCostUsd[1] >= sim.economics.unitCostUsd[0], `${def.id} invalid cost range`);
    assert.ok(sim.economics.recyclabilityPct >= 0 && sim.economics.recyclabilityPct <= 100);
  }
  for (const fam of FAMILY_DEFINITIONS) {
    if (fam.id === 'custom_asset') continue;
    const sim = getAssetSimulationProfile(getDefaultRecipe(fam.id));
    assert.ok(sim.structural.realWorldMassKg > 0 && sim.domainLabel.length >= 4);
  }

  // 2. Verify live environment & wear simulation physics
  const avoRec = getDefaultCustomAssetRecipe('food_avocado_toast');
  const avoSim = getAssetSimulationProfile(avoRec, 'Food & Bakery');
  const avoLife = getAssetLifespanProfile(avoRec, 'Food & Bakery');
  const chilled = simulateAssetConditions(avoSim, avoLife, { ageProgress01: 0.25, ambientTempC: 3, usage: 'normal' });
  const hotRoom = simulateAssetConditions(avoSim, avoLife, { ageProgress01: 0.25, ambientTempC: 32, usage: 'normal' });
  assert.equal(chilled.thermalStatus, 'optimal');
  assert.equal(hotRoom.thermalStatus, 'critical');
  assert.ok(hotRoom.wearRateMultiplier > chilled.wearRateMultiplier * 2, 'Warm temperature must sharply accelerate food spoilage');
  assert.ok(hotRoom.overallHealthPct < chilled.overallHealthPct);

  const aedRec = getDefaultCustomAssetRecipe('emg_wall_aed_station');
  const aedSim = getAssetSimulationProfile(aedRec, 'Emergency & Safety');
  const aedLife = getAssetLifespanProfile(aedRec, 'Emergency & Safety');
  const aedNew = simulateAssetConditions(aedSim, aedLife, { ageProgress01: 0, ambientTempC: 22, usage: 'idle' });
  const aedAged = simulateAssetConditions(aedSim, aedLife, { ageProgress01: 0.9, ambientTempC: 22, usage: 'heavy' });
  assert.equal(aedNew.overallHealthPct, 100);
  assert.ok(aedAged.overallHealthPct < 35 && aedAged.alertsCount >= 1);
  assert.ok(aedAged.activeNoiseDb > aedNew.activeNoiseDb);
  assert.ok(aedAged.activePowerWatts > aedNew.activePowerWatts);

  // 3. Verify Living Plant Grow Lab covers all 47 Vegetables + 38 Fruits + Apple Tree (and returns null for non-plants)
  assert.equal(getPlantHorticultureProfile(aedRec, 'Emergency & Safety'), null);
  assert.equal(getPlantHorticultureProfile(getDefaultCustomAssetRecipe('livestock_cow_v1'), 'Livestock & Ranch'), null);

  for (const vegId of VEGETABLE_ASSET_IDS) {
    const p = getPlantHorticultureProfile(getDefaultCustomAssetRecipe(vegId), 'Vegetables');
    assert.ok(p && p.daysToMaturity >= 20 && p.idealMoisturePct[0] < p.idealMoisturePct[1], `${vegId} missing valid plant profile`);
  }
  for (const fruitId of FRUIT_ASSET_IDS) {
    const p = getPlantHorticultureProfile(getDefaultCustomAssetRecipe(fruitId), 'Fruits');
    assert.ok(p && p.daysToMaturity >= 40 && p.idealSunHrs[0] < p.idealSunHrs[1], `${fruitId} missing valid fruit profile`);
  }

  // Test live growth, soil evapotranspiration, watering, feeding, and frost stress on Tomato
  const tomatoRec = getDefaultCustomAssetRecipe('veg_tomato');
  const tomatoProfile = getPlantHorticultureProfile(tomatoRec, 'Vegetables');
  assert.ok(tomatoProfile && tomatoProfile.frostHardy === false);
  let plant = createInitialLivingPlantState(tomatoProfile, 0.12);
  const startStage = plant.growthStage01;
  const startMoist = plant.soilMoisturePct;
  const startNutr = plant.soilNutrientsPct;

  plant = stepLivingPlantDays(plant, tomatoProfile, 5);
  assert.ok(plant.growthStage01 > startStage, 'Stepping 5 days in ideal conditions must grow 3D plant stage');
  assert.ok(plant.soilMoisturePct < startMoist, 'Evapotranspiration must draw down soil moisture');
  assert.ok(plant.soilNutrientsPct < startNutr, 'Active growth must consume soil nutrients');

  const watered = applyPlantWatering(plant, tomatoProfile, 30);
  assert.ok(watered.soilMoisturePct > plant.soilMoisturePct && watered.wateringsCount === 1);
  const fed = applyPlantFeeding(watered, tomatoProfile, 30);
  assert.ok(fed.soilNutrientsPct > watered.soilNutrientsPct && fed.feedingsCount === 1);

  const frosted = stepLivingPlantDays({ ...fed, ambientTempC: 2 }, tomatoProfile, 1);
  assert.equal(frosted.statusTone, 'critical', '2C must trigger frost warning on frost-sensitive tomato');

  // 4. Verify ELYSIUM Multi-LOD export embeds simulationData AND horticultureData for living plants
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xcc2222 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x3b7a2a }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xe59a38 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };
  const tomGen = getCustomParametricAsset('veg_tomato').generate(tomatoRec, dummyMats, false);
  const expRoot = new THREE.Group();
  expRoot.add(tomGen.root);
  const off = groundAssetRootWithOffset(expRoot, 0);
  const col = synthesizeColliders(expRoot, tomatoRec);
  const anchors = offsetVrmAnchors(tomGen.vrmAnchors ?? tomatoRec.vrmAnchors, off);
  const sanity = runSanityGateAudit(expRoot, col, { recipe: tomatoRec, vrmAnchors: anchors });
  const pkg = buildElysiumMultiLodExportPackage(expRoot, tomatoRec, col, sanity, anchors, 'veg_tomato');

  assert.ok(pkg.manifest.simulationData && pkg.manifest.simulationData.thermal.specificHeatJPerKgK > 1000);
  assert.ok(pkg.manifest.horticultureData && pkg.manifest.horticultureData.daysToMaturity >= 60);
  const extras = pkg.exportRoot.userData?.elysium as {
    simulationData?: { domainLabel?: string };
    horticultureData?: { daysToMaturity?: number };
  };
  assert.ok(extras?.simulationData?.domainLabel);
  assert.equal(extras?.horticultureData?.daysToMaturity, pkg.manifest.horticultureData.daysToMaturity);

  tomGen.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('42. Universal ELYSIUM interactionContract across all 266 procedurals, Spatial Bubble drag-to-place math & export embedding', () => {
  // 1. Validate all custom assets + core families synthesize valid interaction contracts
  let totalChecked = 0;
  const grabModesSeen = new Set<string>();
  for (const def of CUSTOM_PARAMETRIC_ASSETS) {
    const rec = getDefaultCustomAssetRecipe(def.id);
    const sim = getAssetSimulationProfile(rec, def.category);
    const contract = getElysiumInteractionContract(rec, sim, def.category);
    assert.equal(contract.schema, 'ELYSIUM_INTERACTION_CONTRACT_v1.0');
    assert.equal(contract.spatialHandoffReady, true, `${def.id} must be spatialHandoffReady`);
    assert.ok(contract.allowedSurfaces.length >= 1, `${def.id} missing allowedSurfaces`);
    assert.ok(contract.summaryLabel.length >= 8, `${def.id} missing summaryLabel`);
    grabModesSeen.add(contract.grabMode);
    totalChecked += 1;
  }
  for (const fam of FAMILY_DEFINITIONS) {
    if (fam.id === 'custom_asset') continue;
    const rec = getDefaultRecipe(fam.id);
    const contract = getElysiumInteractionContract(rec);
    assert.equal(contract.spatialHandoffReady, true);
    grabModesSeen.add(contract.grabMode);
    totalChecked += 1;
  }
  assert.ok(totalChecked >= 260, `Expected >=260 procedurals checked, got ${totalChecked}`);
  assert.ok(grabModesSeen.has('pickup_one_hand'), 'Must classify light handheld objects as pickup_one_hand');
  assert.ok(grabModesSeen.has('pickup_two_hand'), 'Must classify rifles/medium gear as pickup_two_hand');
  assert.ok(grabModesSeen.has('floor_drag_place'), 'Must classify furniture/heavy props as floor_drag_place');
  assert.ok(grabModesSeen.has('fixed_interact_parts'), 'Must classify fixed rigs/wall cabinets as fixed_interact_parts');
  assert.ok(grabModesSeen.has('mountable_vehicle'), 'Must classify vehicles/aircraft/livestock as mountable_vehicle');

  // 2. Spot-check canonical weight & interaction tiers
  const avoContract = getElysiumInteractionContract(
    getDefaultCustomAssetRecipe('food_avocado_toast'),
    undefined,
    'Food & Bakery',
  );
  assert.equal(avoContract.grabMode, 'pickup_one_hand');
  assert.equal(avoContract.throwable, true);
  assert.ok(avoContract.allowedSurfaces.includes('tabletop'));

  const scarContract = getElysiumInteractionContract(
    getDefaultCustomAssetRecipe('wpn_scar_tactical'),
    undefined,
    'Tactical & Firearms',
  );
  assert.equal(scarContract.grabMode, 'pickup_two_hand');
  assert.equal(scarContract.vrGripMode, 'two_hand_stabilized');

  const sofaContract = getElysiumInteractionContract(
    getDefaultCustomAssetRecipe('seat_recliner'),
    undefined,
    'Seating & Chairs',
  );
  assert.equal(sofaContract.grabMode, 'floor_drag_place');
  assert.equal(sofaContract.mouseDragBehavior, 'xz_floor_slide');
  assert.equal(sofaContract.throwable, false);

  const aedContract = getElysiumInteractionContract(
    getDefaultCustomAssetRecipe('emg_wall_aed_station'),
    undefined,
    'Emergency & Safety',
  );
  assert.equal(aedContract.grabMode, 'fixed_interact_parts');
  assert.equal(aedContract.defaultPlacementSurface, 'wall_mount');

  const b747Contract = getElysiumInteractionContract(
    getDefaultCustomAssetRecipe('b747_400_complete'),
    undefined,
    'Aerospace & Aviation',
  );
  assert.equal(b747Contract.grabMode, 'mountable_vehicle');

  // 3. Verify Spatial Bubble placement pose clamping & tabletop snapping
  const floorPose = computeSpatialPlacementPose(0.2, 0.4, Math.PI / 4, avoContract, 4.4);
  assert.equal(floorPose.surfaceKind, 'floor');
  assert.equal(floorPose.positionM[1], 0);
  assert.equal(floorPose.yawDeg, 45);

  const tablePose = computeSpatialPlacementPose(
    DEFAULT_BUBBLE_TABLE_SURFACE.centerX,
    DEFAULT_BUBBLE_TABLE_SURFACE.centerZ,
    -Math.PI / 2,
    avoContract,
    4.4,
  );
  assert.equal(tablePose.surfaceKind, 'tabletop');
  assert.equal(tablePose.positionM[1], DEFAULT_BUBBLE_TABLE_SURFACE.topY);
  assert.equal(tablePose.yawDeg, -90);

  // Heavy furniture must stay on the floor even if dragged through table coordinates
  const sofaOverTable = computeSpatialPlacementPose(
    DEFAULT_BUBBLE_TABLE_SURFACE.centerX,
    DEFAULT_BUBBLE_TABLE_SURFACE.centerZ,
    0,
    sofaContract,
    4.4,
  );
  assert.equal(sofaOverTable.surfaceKind, 'floor');
  assert.equal(sofaOverTable.positionM[1], 0);

  // Out-of-bounds drag clamps cleanly to spatial bubble radius
  const clamped = computeSpatialPlacementPose(25, 0, 0, avoContract, 4.4);
  assert.ok(Math.hypot(clamped.positionM[0], clamped.positionM[2]) <= 4.401);

  // 4. Verify Spatial Handoff payload builder & ELYSIUM Multi-LOD export interactionContract embedding
  const avoRec = getDefaultCustomAssetRecipe('food_avocado_toast');
  const handoff = buildSpatialHandoffPayload({
    recipe: avoRec,
    placement: tablePose,
    interactionContract: avoContract,
    consumableLifespans: getAssetLifespanProfile(avoRec, 'Food & Bakery'),
    simulationData: getAssetSimulationProfile(avoRec, 'Food & Bakery'),
  });
  assert.equal(handoff.schema, 'ELYSIUM_SPATIAL_HANDOFF_v1.0');
  assert.equal(handoff.interactionContract.grabMode, 'pickup_one_hand');
  assert.equal(handoff.placement.surfaceKind, 'tabletop');

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xb8864b }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x4d7c2b }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xe59a38 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };
  const avoGen = getCustomParametricAsset('food_avocado_toast').generate(avoRec, dummyMats, false);
  const expRoot = new THREE.Group();
  expRoot.add(avoGen.root);
  const off = groundAssetRootWithOffset(expRoot, 0);
  const col = synthesizeColliders(expRoot, avoRec);
  const anchors = offsetVrmAnchors(avoGen.vrmAnchors ?? avoRec.vrmAnchors, off);
  const sanity = runSanityGateAudit(expRoot, col, { recipe: avoRec, vrmAnchors: anchors });
  const pkg = buildElysiumMultiLodExportPackage(expRoot, avoRec, col, sanity, anchors, 'food_avocado_toast');

  assert.ok(pkg.manifest.interactionContract, 'ELYSIUM manifest must embed interactionContract');
  assert.equal(pkg.manifest.interactionContract.grabMode, 'pickup_one_hand');
  const extras = pkg.exportRoot.userData?.elysium as {
    interactionContract?: { grabMode?: string; spatialHandoffReady?: boolean };
  };
  assert.equal(extras?.interactionContract?.grabMode, 'pickup_one_hand');
  assert.equal(extras?.interactionContract?.spatialHandoffReady, true);

  avoGen.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('43. Computer Engineer PCB Board Maker (pcb_board_maker_v1) ships 6 form factors, multi-layer copper stackup, live thermal/oscilloscope simulation, 6-point Sanity Gate PASS & ELYSIUM export', () => {
  // 1. Pure PCB engineering math & thermal throttling checks
  assert.equal(PCB_FORM_FACTORS.length, 6);
  assert.equal(PCB_SOLDER_MASKS.length, 6);
  assert.equal(PCB_PROBE_CHANNELS.length, 5);

  const gpuSpecs = computePcbSpecs({ formFactor: 3, solderMask: 3, layerCount: 8, heatsinkEnabled: 1 }, 4204);
  assert.equal(gpuSpecs.copperLayers, 8);
  assert.equal(gpuSpecs.stackupLayers.length, 15, '8 copper layers + 7 FR-4 cores = 15 physical stackup layers');
  assert.equal(gpuSpecs.drcErrors, 0);

  const cooled = computePcbLiveTelemetry(
    gpuSpecs,
    { powerOn: true, stressLoad01: 0.96, heatsinkInstalled: true, activeProbe: 'sys_clock', resetFlash01: 0, elapsedSec: 1.5, explodeLayersActive: false, lastEvent: '' },
    4204,
  );
  const bareDie = computePcbLiveTelemetry(
    gpuSpecs,
    { powerOn: true, stressLoad01: 0.96, heatsinkInstalled: false, activeProbe: 'sys_clock', resetFlash01: 0, elapsedSec: 1.5, explodeLayersActive: false, lastEvent: '' },
    4204,
  );
  assert.ok(bareDie.junctionTempC > cooled.junctionTempC + 15, 'Removing GPU heatsink under stress must spike die junction temperature');
  assert.equal(bareDie.thermalThrottle, true, 'Bare GPU die under 96% stress must trigger thermal throttle protection');
  assert.equal(cooled.probeSamples.length, 36);

  // Verify live boardWidthMm / boardLengthMm scaling works across any form factor & usb_diff readout has zero duplicate prefix
  const scaledMcu = computePcbSpecs({ formFactor: 0, boardWidthMm: 104, boardLengthMm: 64 }, 4201);
  assert.equal(scaledMcu.widthMm, 104);
  assert.equal(scaledMcu.lengthMm, 64);
  const diffTel = computePcbLiveTelemetry(
    scaledMcu,
    { powerOn: true, stressLoad01: 0.4, heatsinkInstalled: false, activeProbe: 'usb_diff', resetFlash01: 0, elapsedSec: 1.0, explodeLayersActive: false, lastEvent: '' },
    4201,
  );
  assert.ok(!diffTel.probeReadout.startsWith('90Ω Diff'), 'usb_diff probeReadout must not duplicate activeProbeLabel');
  assert.ok(diffTel.probeReadout.includes('±400mV Diff'));

  // 2. Catalog discovery + Quick-Jump ranking + non-truncating UI option labels
  const catalog = buildProceduralCatalog([]);
  const pcbHits = searchQuickJumpEntries(catalog, 'pcb', 5);
  assert.ok(pcbHits.length >= 1 && pcbHits[0].defaultRecipe.customAssetId === 'pcb_board_maker_v1');

  const pcbDef = getCustomParametricAsset('pcb_board_maker_v1');
  assert.equal(pcbDef.category, 'Electronics & PCBs');
  assert.equal(pcbDef.presets.length, 6);
  const formSlider = pcbDef.sliders.find((s) => s.key === 'formFactor');
  assert.ok(formSlider?.options && formSlider.options.every((o) => o.label.length <= 6), '6-way formFactor labels must be <= 6 chars to prevent truncation');
  const lenSlider = pcbDef.sliders.find((s) => s.key === 'boardLengthMm');
  assert.ok(lenSlider && lenSlider.min <= 22 && lenSlider.max >= 180, 'boardLengthMm slider range must cover 22mm M.2 up to 180mm+ boards');

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x0e663b, roughness: 0.34 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x1b1e24, roughness: 0.45 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xdfb24c, metalness: 0.94, roughness: 0.2 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x22d3ee }),
    maps: {} as never,
    dispose: () => {},
  };
  const wind = new THREE.Vector3();

  // 3. Build, 6-point Sanity Gate audit & exercise interactive actions on ALL 6 PCB presets!
  for (const preset of pcbDef.presets) {
    const gen = generateAssetForRecipe(preset.recipe, dummyMats, true);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, preset.recipe);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? preset.recipe.vrmAnchors, off);
    const audit = runSanityGateAudit(wrap, col, { recipe: preset.recipe, vrmAnchors: anchors });

    const summary = audit.checks.map((c) => `${c.id}=${c.status}(${c.detail})`).join(' | ');
    assert.equal(audit.overall, 'PASS', `pcb_board_maker_v1/${preset.id} failed Sanity Gate: ${summary}`);
    assert.ok(audit.drawCalls <= 48, `pcb_board_maker_v1/${preset.id} drawCalls=${audit.drawCalls} must stay <= 48`);

    assert.ok(gen.interactiveBridge, 'PCB Board Maker must expose interactiveBridge');
    const st0 = gen.interactiveBridge.getState();
    assert.equal(st0.kind, 'pcb_board');
    if (st0.kind === 'pcb_board') {
      assert.equal(st0.drcErrors, 0);
      assert.equal(st0.probeSamples.length, 36);
    }

    gen.interactiveBridge.dispatchAction('pcb_toggle_load');
    gen.interactiveBridge.dispatchAction('pcb_cycle_probe', 'usb_diff');
    gen.interactiveBridge.dispatchAction('pcb_toggle_heatsink');
    gen.interactiveBridge.dispatchAction('pcb_press_reset');
    gen.update(0.05, 1.2, 0.28, wind); // Also exercise exploded multi-layer stackup!
    const stAfter = gen.interactiveBridge.getState();
    if (stAfter.kind === 'pcb_board') {
      assert.equal(stAfter.activeProbeId, 'usb_diff');
      assert.equal(stAfter.explodeLayersActive, true);
    }
    gen.dispose();
  }

  // 4. Verify Lifespans, Simulation Data, Interaction Contract, ELYSIUM Multi-LOD Export & Three.js Codegen
  const itxRec = pcbDef.presets[2].recipe;
  const lifespan = getAssetLifespanProfile(itxRec, pcbDef.category);
  assert.ok(lifespan.items.some((i) => i.id === 'pcb_thermal_paste'));
  assert.ok(lifespan.items.some((i) => i.id === 'pcb_vrm_caps'));

  const sim = getAssetSimulationProfile(itxRec, pcbDef.category);
  assert.equal(sim.domainLabel, 'Digital Electronics & Multi-Layer PCB');
  assert.equal(sim.energy.activePeakWatts, 125);
  assert.ok(sim.energy.energySummary.includes('8L'), 'PCB energySummary must reflect live copper layer count');

  const m2Rec = pcbDef.presets[4].recipe;
  const m2Sim = getAssetSimulationProfile(m2Rec, pcbDef.category);
  assert.ok(m2Sim.structural.realWorldMassKg < 0.03, `M.2 NVMe mass should stay gram-accurate (<0.03kg), got ${m2Sim.structural.realWorldMassKg}`);

  const contract = getElysiumInteractionContract(itxRec, sim, pcbDef.category);
  assert.equal(contract.grabMode, 'pickup_one_hand');
  assert.ok(contract.snapTargets.includes('workbench_esd_mat'));

  const itxGen = pcbDef.generate(itxRec, dummyMats, true);
  const expRoot = new THREE.Group();
  expRoot.add(itxGen.root);
  const expOff = groundAssetRootWithOffset(expRoot, 0);
  const expCol = synthesizeColliders(expRoot, itxRec);
  const expAnchors = offsetVrmAnchors(itxGen.vrmAnchors ?? itxRec.vrmAnchors, expOff);
  const expSanity = runSanityGateAudit(expRoot, expCol, { recipe: itxRec, vrmAnchors: expAnchors });
  const pkg = buildElysiumMultiLodExportPackage(expRoot, itxRec, expCol, expSanity, expAnchors, 'pcb_board_maker_v1');
  assert.ok(pkg.manifest.interactionContract?.snapTargets.includes('workbench_esd_mat'));
  assert.ok(pkg.manifest.consumableLifespans && pkg.manifest.consumableLifespans.items.length >= 4);
  itxGen.dispose();

  const code = generateStandaloneThreeModule(itxRec, null);
  assert.ok(code.includes("import * as THREE from 'three';"));
  assert.ok(!code.includes('Math.random'));

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('44. Studio Lighting Rig presets (3-Point Cinematic, Dramatic Rim, Soft Overcast, Warm Golden Key) define distinct optical ratios & deterministic fallback', () => {
  assert.equal(STUDIO_LIGHTING_PRESETS.length, 4);
  const ids = new Set(STUDIO_LIGHTING_PRESETS.map((p) => p.id));
  assert.ok(ids.has('cinematic_3point'));
  assert.ok(ids.has('dramatic_rim'));
  assert.ok(ids.has('soft_overcast'));
  assert.ok(ids.has('golden_studio'));

  for (const preset of STUDIO_LIGHTING_PRESETS) {
    assert.ok(preset.label.length >= 4 && preset.description.length >= 12);
    for (const light of [preset.key, preset.fill, preset.rim]) {
      assert.equal(light.position.length, 3);
      assert.ok(light.position.every((n) => Number.isFinite(n)));
      assert.ok(Number.isFinite(light.intensity) && light.intensity > 0);
    }
    assert.ok(Number.isFinite(preset.hemi.intensity) && preset.hemi.intensity > 0);
    assert.ok(preset.environmentIntensity > 0 && preset.environmentIntensity <= 2.0);
    assert.ok(preset.contactShadowMultiplier > 0 && preset.contactShadowMultiplier <= 2.0);
  }

  const cinematic = getStudioLightingPreset('cinematic_3point');
  const rim = getStudioLightingPreset('dramatic_rim');
  const overcast = getStudioLightingPreset('soft_overcast');
  const golden = getStudioLightingPreset('golden_studio');

  // Optical lighting contrast assertions
  assert.ok(cinematic.key.intensity > cinematic.fill.intensity * 2, '3-Point Cinematic key must lead fill by >2x');
  assert.ok(rim.rim.intensity > rim.key.intensity * 2.5, 'Dramatic Rim preset must drive strong rear silhouette rim >2.5x key');
  assert.ok(rim.hemi.intensity < cinematic.hemi.intensity, 'Dramatic Rim must deepen shadow troughs relative to 3-point');
  assert.equal(overcast.environmentStyle, 'overcast', 'Soft Overcast must switch PMREM environment to diffused overcast dome');
  assert.ok(overcast.hemi.intensity > cinematic.hemi.intensity * 2, 'Soft Overcast must maximize even dome ambient fill');
  assert.ok(overcast.fill.intensity / overcast.key.intensity > 0.75, 'Soft Overcast must keep low key:fill contrast ratio');
  assert.ok(golden.key.intensity > cinematic.key.intensity, 'Warm Golden Key must feature a strong directional key');

  // Deterministic fallback when undefined
  assert.equal(getStudioLightingPreset(undefined).id, 'cinematic_3point');
});

test('45. Elysium 9 Spatial Reality Styles (IDs 0–8) catalog, Roblox BrickColor quantizer, asset readiness profile & ELYSIUM Multi-LOD export embedding', () => {
  assert.equal(SPATIAL_REALITY_STYLES.length, 9);
  const expectedIds = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  assert.deepEqual(
    SPATIAL_REALITY_STYLES.map((s) => s.id),
    expectedIds,
  );
  assert.equal(getSpatialRealitySpec('studio'), null);
  assert.equal(getSpatialRealitySpec(0)?.slug, 'classic_elysium');
  assert.equal(getSpatialRealitySpec(2)?.slug, 'minecraft_reality');
  assert.equal(getSpatialRealitySpec(3)?.slug, 'anime_toon');
  assert.equal(getSpatialRealitySpec(4)?.slug, 'cyberpunk_2080');
  assert.equal(getSpatialRealitySpec(5)?.slug, 'wandavision_1950s_crt');
  assert.equal(getSpatialRealitySpec(6)?.slug, 'comic_halftone');
  assert.equal(getSpatialRealitySpec(7)?.slug, 'neon_synthwave');
  assert.equal(getSpatialRealitySpec(8)?.slug, 'roblox_reality');

  // Roblox ABS BrickColor quantization
  assert.equal(quantizeHexToRobloxBrickColor('#cc2218').name, 'Bright red');
  assert.equal(quantizeHexToRobloxBrickColor('#101820').name, 'Black');
  assert.equal(quantizeHexToRobloxBrickColor('#f5f5f5').name, 'White');

  // Evaluate readiness on dark low-contrast finish vs high-contrast finish
  const darkRecipe = getDefaultCustomAssetRecipe('wpn_scar_tactical');
  darkRecipe.materialParams.baseColor = '#121418';
  darkRecipe.materialParams.accentColor = '#1b1e24';
  const darkProfile = evaluateSpatialRealityProfile(darkRecipe, {
    boundsM: { w: 0.13, h: 0.37, d: 1.17, minY: 0 },
    triangles: 4200,
    drawCalls: 12,
  });
  assert.equal(darkProfile.maxNestedDomes, 16);
  assert.equal(darkProfile.maxDomeRadiusM, 260);
  assert.equal(darkProfile.fullWorldRadiusM, 1600);
  assert.deepEqual(darkProfile.supportedEnclosures, ['SPHERE', 'HEX_PRISM']);
  assert.equal(darkProfile.realities.length, 9);
  const crtItem = darkProfile.realities.find((r) => r.id === 5);
  assert.equal(crtItem?.status, 'watch', 'Very dark low-contrast asset should flag CRT luminance watch');
  assert.ok(darkProfile.shaderHints.crtMinLuminanceFloor >= 0.12);

  // Verify ELYSIUM Multi-LOD export embeds spatialRealityProfile cleanly
  const scarRecipe = getDefaultCustomAssetRecipe('wpn_scar_tactical');
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xb68d5c, roughness: 0.4 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x1c2026, roughness: 0.5 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xe59a38, metalness: 0.9, roughness: 0.2 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x22d3ee }),
    maps: {} as never,
    dispose: () => {},
  };
  const gen = generateAssetForRecipe(scarRecipe, dummyMats, true);
  const root = new THREE.Group();
  root.add(gen.root);
  const off = groundAssetRootWithOffset(root, 0);
  const col = synthesizeColliders(root, scarRecipe);
  const anchors = offsetVrmAnchors(gen.vrmAnchors ?? scarRecipe.vrmAnchors, off);
  const audit = runSanityGateAudit(root, col, { recipe: scarRecipe, vrmAnchors: anchors });
  const pkg = buildElysiumMultiLodExportPackage(root, scarRecipe, col, audit, anchors, 'wpn_scar_tactical');

  assert.ok(pkg.manifest.spatialRealityProfile, 'ELYSIUM manifest must embed spatialRealityProfile');
  assert.equal(pkg.manifest.spatialRealityProfile.realities.length, 9);
  assert.equal(pkg.manifest.spatialRealityProfile.maxNestedDomes, 16);
  const extras = pkg.exportRoot.userData?.elysium as {
    spatialRealityProfile?: { realities?: unknown[]; maxDomeRadiusM?: number };
  };
  assert.equal(extras?.spatialRealityProfile?.realities?.length, 9);
  assert.equal(extras?.spatialRealityProfile?.maxDomeRadiusM, 260);

  gen.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('46. Universal VRM 1.0 sockets cover all 14 weapons (attachment-aware) and 100% of usable studio objects with GLB bone metadata & avatar poses', () => {
  // 1. All 14 Armory & Sanctuary weapons have distinct, geometry-fitted VRM sockets
  assert.equal(WEAPON_SPECS.length, 14);
  for (const spec of WEAPON_SPECS) {
    const anchors = buildWeaponVrmAnchors(spec.id, {
      opticId: spec.defaultOptic,
      muzzleId: spec.defaultMuzzle,
      underbarrelId: spec.defaultUnderbarrel,
    });
    assert.ok(anchors.length >= 3, `${spec.id} must define >= 3 VRM sockets`);
    assert.ok(
      anchors.some((a) => a.role === 'hand_grip_r'),
      `${spec.id} must define primary hand_grip_r socket`,
    );
    assert.ok(
      anchors.some((a) => a.role === 'holster_mount'),
      `${spec.id} must define holster_mount stow socket`,
    );
    for (const a of anchors) {
      assert.ok(a.position.every(Number.isFinite), `${spec.id}.${a.id} position must be finite`);
      assert.ok(a.label && a.label.length > 0, `${spec.id}.${a.id} must have a human label`);
    }
  }

  // 2. Dynamic attachment awareness on SCAR Tactical Rifle (suppressor, foregrip, optic shift sockets live!)
  const scarBare = buildWeaponVrmAnchors('wpn_scar_tactical', {
    opticId: 'iron_sights',
    muzzleId: 'flash_hider',
    underbarrelId: 'none_rail',
  });
  const scarTactical = buildWeaponVrmAnchors('wpn_scar_tactical', {
    opticId: 'thermal_10x',
    muzzleId: 'tactical_suppressor',
    underbarrelId: 'vertical_foregrip',
  });
  const bareMuzzle = scarBare.find((a) => a.role === 'muzzle_tip')!;
  const suppMuzzle = scarTactical.find((a) => a.role === 'muzzle_tip')!;
  assert.ok(
    suppMuzzle.position[2] > bareMuzzle.position[2] + 0.14,
    'Mounting suppressor must extend muzzle_tip socket forward along +Z',
  );
  const bareFore = scarBare.find((a) => a.role === 'hand_grip_l')!;
  const gripFore = scarTactical.find((a) => a.role === 'hand_grip_l')!;
  assert.ok(
    gripFore.position[1] < bareFore.position[1] - 0.04,
    'Mounting vertical foregrip must lower hand_grip_l socket onto the foregrip handle',
  );
  const ironAds = scarBare.find((a) => a.role === 'ads_eye')!;
  const thermalAds = scarTactical.find((a) => a.role === 'ads_eye')!;
  assert.ok(
    thermalAds.position[1] > ironAds.position[1] + 0.015,
    'Mounting Thermal 10x optic must raise ads_eye sightline above iron sights',
  );

  // 3. 100% coverage across ALL 260 custom assets + all 6 parametric families
  for (const def of CUSTOM_PARAMETRIC_ASSETS) {
    const recipe = def.presets[0].recipe;
    const resolved = resolveUniversalVrmAnchors(recipe, null, recipe.vrmAnchors, def.category);
    assert.ok(
      resolved.length >= 1,
      `Custom asset ${def.id} (${def.category}) must resolve >= 1 VRM 1.0 socket`,
    );
    const summary = summarizeVrmSocketCoverage(recipe, resolved, def.category);
    assert.ok(summary.total === resolved.length);
    for (const a of resolved) {
      assert.ok(a.position.every(Number.isFinite), `${def.id}.${a.id} non-finite position`);
      assert.ok(a.rotationEuler.every(Number.isFinite), `${def.id}.${a.id} non-finite rotation`);
      assert.ok(a.label, `${def.id}.${a.id} missing label`);
    }
  }

  for (const fam of ['cad_hard_surface', 'curves_strands', 'soft_body_xpbd', 'creature_ik', 'biome_terrain', 'material_forge'] as const) {
    const famRecipe = FAMILY_DEFINITIONS.find((f) => f.id === fam)!.presets[0].recipe;
    const resolved = resolveUniversalVrmAnchors(famRecipe, null, famRecipe.vrmAnchors);
    assert.ok(resolved.length >= 1, `Family ${fam} must resolve >= 1 VRM socket`);
  }

  // 4. Category-specific semantic sockets (edibles, PCB, keytar, keypad, oven)
  const carrotRecipe = getDefaultCustomAssetRecipe('veg_carrot');
  const carrotSockets = resolveUniversalVrmAnchors(carrotRecipe, null, carrotRecipe.vrmAnchors, 'Vegetables');
  assert.ok(carrotSockets.some((a) => a.role === 'hand_grip_r'), 'Vegetable must have hand_grip_r');
  assert.ok(carrotSockets.some((a) => a.role === 'mouth_bite'), 'Vegetable must have mouth_bite eating socket');

  const pcbRecipe = getDefaultCustomAssetRecipe('pcb_board_maker_v1');
  const pcbSockets = resolveUniversalVrmAnchors(pcbRecipe, null, pcbRecipe.vrmAnchors, 'Electronics & PCBs');
  assert.ok(pcbSockets.some((a) => a.role === 'hand_grip_l') && pcbSockets.some((a) => a.role === 'hand_grip_r'));
  assert.ok(pcbSockets.some((a) => a.role === 'interact_point'), 'PCB must include probe/debug interact_point');

  const keytarRecipe = getDefaultCustomAssetRecipe('keytar_synth_v2');
  const keytarSockets = resolveUniversalVrmAnchors(keytarRecipe, null, keytarRecipe.vrmAnchors, 'Instruments & Synth');
  assert.ok(keytarSockets.some((a) => a.role === 'strap_mount'), 'Keytar must include shoulder strap_mount');
  assert.ok(keytarSockets.some((a) => a.role === 'hand_grip_l') && keytarSockets.some((a) => a.role === 'hand_grip_r'));

  // 5. ELYSIUM Multi-LOD export embeds zero-geometry VRM_ANCHOR_* nodes WITH vrmBone/label/gripPose metadata
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xb68d5c, roughness: 0.4 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x1c2026, roughness: 0.5 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xe59a38, metalness: 0.9, roughness: 0.2 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x22d3ee }),
    maps: {} as never,
    dispose: () => {},
  };
  const scarRecipe = getDefaultCustomAssetRecipe('wpn_scar_tactical');
  const gen = generateAssetForRecipe(scarRecipe, dummyMats, true);
  const wrap = new THREE.Group();
  wrap.add(gen.root);
  const off = groundAssetRootWithOffset(wrap, 0);
  const col = synthesizeColliders(wrap, scarRecipe);
  const groundedAnchors = resolveUniversalVrmAnchors(
    scarRecipe,
    wrap,
    offsetVrmAnchors(gen.vrmAnchors ?? scarRecipe.vrmAnchors, off),
    'Weapons & Firearms',
  );
  const audit = runSanityGateAudit(wrap, col, { recipe: scarRecipe, vrmAnchors: groundedAnchors });
  const pkg = buildElysiumMultiLodExportPackage(wrap, scarRecipe, col, audit, groundedAnchors, 'wpn_scar_tactical');

  const vrmGroup = pkg.exportRoot.getObjectByName('VRM_Anchors');
  assert.ok(vrmGroup, 'Exported GLB root must contain VRM_Anchors group');
  assert.equal(vrmGroup.children.length, 7, 'SCAR Tactical Rifle must export all 7 VRM sockets');
  const gripNode = vrmGroup.getObjectByName('VRM_ANCHOR_hand_grip_r');
  assert.equal(gripNode?.userData?.vrmBone, 'rightHand');
  assert.equal(gripNode?.userData?.gripPose, 'pistol');
  const shoulderNode = vrmGroup.getObjectByName('VRM_ANCHOR_shoulder_weld');
  assert.equal(shoulderNode?.userData?.vrmBone, 'rightShoulder');
  const muzzleNode = vrmGroup.getObjectByName('VRM_ANCHOR_muzzle_tip');
  assert.equal(muzzleNode?.userData?.role, 'muzzle_tip');

  // 6. VRM avatar posing works cleanly on shoulder_weld, hand_grip_r, and mouth_bite
  const avatar = buildVrmScaleAvatar();
  const shoulderAnchor = groundedAnchors.find((a) => a.role === 'shoulder_weld')!;
  const aimPose = poseVrmScaleAvatar(avatar, shoulderAnchor, groundedAnchors);
  assert.equal(aimPose.posture, 'gripping');
  assert.ok(aimPose.eyeWorldPos.every(Number.isFinite));

  const biteAnchor = carrotSockets.find((a) => a.role === 'mouth_bite')!;
  const eatPose = poseVrmScaleAvatar(avatar, biteAnchor, carrotSockets);
  assert.equal(eatPose.posture, 'gripping');
  assert.ok(eatPose.summary.includes('eating'));

  gen.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('47. Backyard BBQ Grill & Smoker Station (appliance_bbq_grill_v1) builds all 3 archetypes, passes 6-point Sanity Gate, cooks food live, and exports VRM + Food sockets', async () => {
  const {
    BBQ_ARCHETYPE_SPECS,
    classifyBbqDoneness,
    computeBbqSearColors,
    computeBbqTargetTelemetry,
    stepBbqFoodCooking,
  } = await import('./customAssets/appliances/bbqMath');

  // 1. Pure thermodynamics & Maillard browning math checks
  assert.equal(BBQ_ARCHETYPE_SPECS.length, 3);
  const gasSpec = BBQ_ARCHETYPE_SPECS[0];
  const highHeat = computeBbqTargetTelemetry({
    archetype: gasSpec,
    ignited: true,
    heatSetting: 3,
    lidOpen01: 0,
    damperOpen01: 1,
    woodChipsActive: false,
  });
  assert.equal(highHeat.heatBandLabel, 'SEAR');
  assert.ok(highHeat.chamberTempF >= 550 && highHeat.btuPerHr === 60000);

  const cooked = stepBbqFoodCooking({
    internalTempF: 120,
    sear01: 0.2,
    chamberTempF: 520,
    foodLoaded: true,
    dtSec: 0.25,
  });
  assert.ok(cooked.internalTempF > 120 && cooked.sear01 > 0.2);
  assert.equal(classifyBbqDoneness(135), 'Medium-Rare');
  const searRaw = computeBbqSearColors(0);
  const searDone = computeBbqSearColors(0.85);
  assert.notEqual(searRaw.steakHex, searDone.steakHex);
  assert.ok(searDone.grillMarkOpacity > searRaw.grillMarkOpacity);

  // 2. Registered in Catalog, Search, Lifespans, Simulation Data & Interaction Contract
  const catalog = buildProceduralCatalog([]);
  const bbqSearch = searchQuickJumpEntries(catalog, 'bbq', 6);
  assert.ok(
    bbqSearch.some((e) => e.defaultRecipe.customAssetId === 'appliance_bbq_grill_v1'),
    'Catalog search for "bbq" must return appliance_bbq_grill_v1',
  );
  const bbqDef = getCustomParametricAsset('appliance_bbq_grill_v1');
  assert.equal(bbqDef.id, 'appliance_bbq_grill_v1');
  assert.equal(bbqDef.presets.length, 3);

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xcfd6df, roughness: 0.25, metalness: 0.9 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x1c1f25, roughness: 0.7 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd97706, metalness: 0.5, roughness: 0.3 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.3 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xff6b1c }),
    maps: {} as never,
    dispose: () => {},
  };

  // 3. All 3 archetypes (4-Burner Gas, 22" Charcoal Kettle, Texas Offset Smoker) pass 6-point Sanity Gate
  for (const preset of bbqDef.presets) {
    const rec = preset.recipe;
    const gen = generateAssetForRecipe(rec, dummyMats, true);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, rec);
    const anchors = resolveUniversalVrmAnchors(
      rec,
      wrap,
      offsetVrmAnchors(gen.vrmAnchors ?? rec.vrmAnchors, off),
      bbqDef.category,
    );
    const audit = runSanityGateAudit(wrap, col, { recipe: rec, vrmAnchors: anchors });
    const summary = audit.checks.map((c) => `${c.id}:${c.status}`).join(', ');
    assert.equal(audit.overall, 'PASS', `BBQ preset ${preset.id} failed Sanity Gate: ${summary}`);
    assert.ok(audit.drawCalls <= 55, `BBQ preset ${preset.id} drawCalls=${audit.drawCalls} must stay <= 55`);

    // Verify FOOD_SOCKET_GRILL_ZONE_1..4, BbqLidPivot & all 3 hanging grill utensils exist
    assert.ok(wrap.getObjectByName('BbqLidPivot'), `${preset.id} must have BbqLidPivot`);
    for (let z = 1; z <= 4; z++) {
      assert.ok(
        wrap.getObjectByName(`FOOD_SOCKET_GRILL_ZONE_${z}`),
        `${preset.id} must expose FOOD_SOCKET_GRILL_ZONE_${z}`,
      );
    }
    for (const toolSocketId of [
      'bbq_tongs_socket',
      'bbq_spatula_socket',
      'bbq_grill_brush_socket',
    ]) {
      const sock = anchors.find((a) => a.id === toolSocketId);
      assert.ok(sock, `${preset.id} must expose VRM anchor ${toolSocketId}`);
      assert.equal(sock.role, 'interact_point');
      assert.equal(sock.vrmBone, 'rightHand');
      assert.ok(sock.gripPose, `${toolSocketId} must specify gripPose`);
    }
    const tongsAnchor = anchors.find((a) => a.id === 'bbq_tongs_socket')!;
    assert.equal(tongsAnchor.gripPose, 'pinch');
    assert.ok(wrap.getObjectByName('BbqToolTongs'), `${preset.id} must render BbqToolTongs`);
    assert.ok(wrap.getObjectByName('BbqToolSpatula'), `${preset.id} must render BbqToolSpatula`);
    assert.ok(wrap.getObjectByName('BbqToolGrillBrush'), `${preset.id} must render BbqToolGrillBrush`);

    // Verify interactive Pitmaster bridge transitions
    assert.ok(gen.interactiveBridge, `${preset.id} must provide interactiveBridge`);
    const s0 = gen.interactiveBridge.getState();
    assert.equal(s0.kind, 'bbq_grill');
    gen.interactiveBridge.dispatchAction('bbq_flip_food');
    gen.interactiveBridge.dispatchAction('bbq_set_heat', '3');
    gen.interactiveBridge.dispatchAction('bbq_add_wood_chips');
    gen.update(0.05, 1.5, 0.15, new THREE.Vector3());
    const s1 = gen.interactiveBridge.getState();
    assert.equal(s1.kind, 'bbq_grill');
    if (s1.kind === 'bbq_grill') {
      assert.equal(s1.flipCount, 1);
      assert.equal(s1.heatSetting, 3);
      assert.equal(s1.ignited, true);
    }

    // Verify ELYSIUM Multi-LOD export includes VRM anchors (tongs, spatula, grill brush) & lifecycle/simulation metadata
    const pkg = buildElysiumMultiLodExportPackage(wrap, rec, col, audit, anchors, 'appliance_bbq_grill_v1');
    const vrmGroup = pkg.exportRoot.getObjectByName('VRM_Anchors');
    assert.ok(vrmGroup);
    assert.ok(vrmGroup.getObjectByName('VRM_ANCHOR_bbq_tongs_socket'));
    assert.ok(vrmGroup.getObjectByName('VRM_ANCHOR_bbq_spatula_socket'));
    assert.ok(vrmGroup.getObjectByName('VRM_ANCHOR_bbq_grill_brush_socket'));
    assert.ok(pkg.manifest.simulationData?.domainLabel.toLowerCase().includes('grill'));
    assert.ok(pkg.manifest.consumableLifespans && pkg.manifest.consumableLifespans.items.length >= 4);
    assert.ok(pkg.manifest.interactionContract?.snapTargets.includes('patio_deck_zone'));

    // Verify standalone Three.js codegen includes BbqLidPivot, food sockets & tool sockets
    const code = generateStandaloneThreeModule(rec, null);
    assert.ok(code.includes('BbqLidPivot') && code.includes('FOOD_SOCKET_GRILL_ZONE_'));
    assert.ok(code.includes('VRM_ANCHOR_bbq_tongs_socket'));
    assert.ok(code.includes('VRM_ANCHOR_bbq_spatula_socket'));
    assert.ok(code.includes('VRM_ANCHOR_bbq_grill_brush_socket'));

    gen.dispose();
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('48. Scratch PCB Builder supports blank grid placement, top/bottom 45-degree trace routing, live DRC, JSON round-trip, 6-point Sanity Gate PASS & ELYSIUM export', () => {
  assert.equal(PCB_SCRATCH_PALETTE.length, 10, 'Scratch PCB palette must expose 10 placeable parts');

  // 1. Pure layout editing helpers
  const blank = createBlankScratchLayout();
  assert.equal(blank.components.length, 0);
  assert.equal(blank.traces.length, 0);

  const [sx, sz] = snapNormToGrid(0.11, -0.09, 80, 60, 2.54);
  assert.ok(Number.isFinite(sx) && Number.isFinite(sz));
  assert.ok(Math.abs(sx) <= 0.44 && Math.abs(sz) <= 0.44);

  let layout = addScratchComponent(blank, 'mcu_qfp', 0.0, 0.0, 0);
  layout = addScratchComponent(layout, 'usb_c', -0.34, 0.0, 0);
  layout = addScratchComponent(layout, 'led_smd', 0.28, 0.0, 0);
  assert.equal(layout.components.length, 3);
  assert.equal(layout.components[0].ref, 'U1');
  assert.equal(layout.components[1].ref, 'J1');
  assert.equal(layout.components[2].ref, 'D1');

  const ledId = layout.components[2].id;
  layout = rotateScratchComponent(layout, ledId);
  assert.equal(layout.components[2].rotDeg, 90);

  layout = addScratchTrace(layout, layout.components[1].id, layout.components[0].id, 'top', 0.5);
  layout = addScratchTrace(layout, layout.components[0].id, ledId, 'bottom', 0.35);
  assert.equal(layout.traces.length, 2);

  // Removing a component must cascade its attached traces
  const afterRemove = removeScratchComponent(layout, ledId);
  assert.equal(afterRemove.components.length, 2);
  assert.equal(afterRemove.traces.length, 1);

  // 2. Clean starter template vs. DRC violations (edge overhang + overlap)
  const blinker = createScratchTemplate('led_blinker');
  const blinkerSpecs = computePcbSpecs({ formFactor: 0, solderMask: 0, layerCount: 2 }, 4201);
  const cleanMetrics = computeScratchMetricsAndDrc(
    blinker,
    blinkerSpecs.widthMm,
    blinkerSpecs.lengthMm,
    blinkerSpecs.mountingHolesM,
    blinkerSpecs.holeRadiusM,
  );
  assert.equal(cleanMetrics.drcErrors, 0, `led_blinker template must have 0 DRC errors, got: ${cleanMetrics.drcIssues.join(', ')}`);
  assert.ok(cleanMetrics.traceLengthMm > 0, 'Total 45-degree trace length must be positive');
  assert.ok(cleanMetrics.bomCostUsd > 0, 'BOM cost must be positive');

  let badLayout = addScratchComponent(createBlankScratchLayout(), 'bga_soc', 0.0, 0.0, 0);
  badLayout = addScratchComponent(badLayout, 'mcu_qfp', 0.02, 0.01, 0); // overlaps U1
  badLayout = addScratchComponent(badLayout, 'usb_c', 0.44, 0.0, 0); // edge overhang
  const badMetrics = computeScratchMetricsAndDrc(
    badLayout,
    blinkerSpecs.widthMm,
    blinkerSpecs.lengthMm,
    blinkerSpecs.mountingHolesM,
    blinkerSpecs.holeRadiusM,
  );
  assert.ok(badMetrics.drcErrors >= 2, `Expected >=2 DRC violations (overlap + edge), got ${badMetrics.drcErrors}`);
  assert.ok(badMetrics.drcIssues.some((s) => s.toLowerCase().includes('overlap')));
  assert.ok(badMetrics.drcIssues.some((s) => s.toLowerCase().includes('edge')));

  // 3. Recipe JSON round-trip, 3D build, interactive snapshot, 6-point Sanity Gate, ELYSIUM export & codegen
  const pcbDef = getCustomParametricAsset('pcb_board_maker_v1');
  const baseRecipe = pcbDef.presets[0].recipe;
  const scratchRecipeRaw = {
    ...baseRecipe,
    name: 'Custom Scratch LED Blinker',
    geometryParams: {
      ...baseRecipe.geometryParams,
      scratchMode: 1,
      heatsinkEnabled: 0,
    },
    pcbScratch: blinker,
  };
  const scratchRecipe = JSON.parse(JSON.stringify(scratchRecipeRaw));
  assert.equal(scratchRecipe.pcbScratch.components.length, blinker.components.length);
  assert.equal(scratchRecipe.pcbScratch.traces.length, blinker.traces.length);

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x0e663b, roughness: 0.34 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x1b1e24, roughness: 0.45 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xdfb24c, metalness: 0.94, roughness: 0.2 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x22d3ee }),
    maps: {} as never,
    dispose: () => {},
  };
  const wind = new THREE.Vector3();

  // Build populated scratch board
  {
    const gen = generateAssetForRecipe(scratchRecipe, dummyMats, true);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, scratchRecipe);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? scratchRecipe.vrmAnchors, off);
    const audit = runSanityGateAudit(wrap, col, { recipe: scratchRecipe, vrmAnchors: anchors });

    const summary = audit.checks.map((c) => `${c.id}=${c.status}(${c.detail})`).join(' | ');
    assert.equal(audit.overall, 'PASS', `Scratch PCB failed Sanity Gate: ${summary}`);

    assert.ok(gen.interactiveBridge);
    gen.update(0.05, 1.0, 0.28, wind);
    const st = gen.interactiveBridge.getState();
    assert.equal(st.kind, 'pcb_board');
    if (st.kind === 'pcb_board') {
      assert.equal(st.scratchMode, true);
      assert.equal(st.componentCount, blinker.components.length);
      assert.equal(st.traceCount, blinker.traces.length);
      assert.equal(st.drcErrors, 0);
      assert.ok((st.scratchTraceLengthMm ?? 0) > 0);
    }

    const pkg = buildElysiumMultiLodExportPackage(wrap, scratchRecipe, col, audit, anchors, 'pcb_board_maker_v1');
    assert.ok(pkg.exportRoot.children.length > 0);

    const code = generateStandaloneThreeModule(scratchRecipe, null);
    assert.ok(code.includes('U1_'), 'Standalone Three.js module must emit placed scratch ref U1_');
    assert.ok(code.includes('J1_'), 'Standalone Three.js module must emit placed scratch ref J1_');

    gen.dispose();
  }

  // Build completely blank scratch board
  {
    const blankRecipe = { ...scratchRecipe, name: 'Blank FR-4 Board', pcbScratch: createBlankScratchLayout() };
    const gen = generateAssetForRecipe(blankRecipe, dummyMats, true);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, blankRecipe);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? blankRecipe.vrmAnchors, off);
    const audit = runSanityGateAudit(wrap, col, { recipe: blankRecipe, vrmAnchors: anchors });

    const summary = audit.checks.map((c) => `${c.id}=${c.status}(${c.detail})`).join(' | ');
    assert.equal(audit.overall, 'PASS', `Blank scratch PCB failed Sanity Gate: ${summary}`);
    gen.dispose();
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('49. 200A Split-Phase Electrical Service Panel (elec_service_panel_200a_v1) ships 3 archetypes, split-phase L1/L2/Neutral math, NEC 250.24 bonding check, fault scenarios, 6-point Sanity Gate PASS & ELYSIUM export', () => {
  assert.equal(SERVICE_PANEL_ARCHETYPES.length, 3);

  // 1. Pure split-phase physics & NEC 250.24 neutral-ground bonding rules
  const mainArch = SERVICE_PANEL_ARCHETYPES[0];
  const subArch = SERVICE_PANEL_ARCHETYPES[2];
  const mainDefault = createDefaultBreakerStates('main_200a');
  const mainNominal = evaluateServicePanelTelemetry({
    archetype: mainArch,
    mainOn: true,
    bondingScrewInstalled: true,
    breakerStates: mainDefault,
    loadFactor: 0.82,
    gfciFaultBreakerId: null,
    scenario: 'normal',
  });
  assert.equal(mainNominal.bondFault, false);
  assert.ok(mainNominal.l1Amps > 20 && mainNominal.l2Amps > 20);
  assert.equal(mainNominal.neutralAmps, Number(Math.abs(mainNominal.l1Amps - mainNominal.l2Amps).toFixed(1)));
  assert.ok(mainNominal.l1Volts > 105 && mainNominal.l1Volts < 121, 'Must model realistic transformer IR voltage sag');
  assert.ok(mainNominal.lineVolts240 > 220 && mainNominal.lineVolts240 < 242);

  // Removing green bonding screw in main service MUST flag NEC 250.24 bond fault
  const mainUnbonded = evaluateServicePanelTelemetry({
    archetype: mainArch,
    mainOn: true,
    bondingScrewInstalled: false,
    breakerStates: mainDefault,
    loadFactor: 0.82,
    gfciFaultBreakerId: null,
    scenario: 'bond_fault',
  });
  assert.equal(mainUnbonded.bondFault, true);
  assert.equal(mainUnbonded.status, 'BOND_FAULT');

  // Installing green bonding screw in 100A Sub-Panel MUST flag NEC 250.24 bond fault; removing clears it
  const subDefault = createDefaultBreakerStates('subpanel_100a');
  const subFault = evaluateServicePanelTelemetry({
    archetype: subArch,
    mainOn: true,
    bondingScrewInstalled: true,
    breakerStates: subDefault,
    loadFactor: 0.8,
    gfciFaultBreakerId: null,
    scenario: 'bond_fault',
  });
  assert.equal(subFault.bondFault, true);
  assert.equal(subFault.status, 'BOND_FAULT');
  const subClean = evaluateServicePanelTelemetry({
    archetype: subArch,
    mainOn: true,
    bondingScrewInstalled: false,
    breakerStates: subDefault,
    loadFactor: 0.8,
    gfciFaultBreakerId: null,
    scenario: 'normal',
  });
  assert.equal(subClean.bondFault, false);

  // Main disconnect OFF de-energizes panel cleanly
  const mainOff = evaluateServicePanelTelemetry({
    archetype: mainArch,
    mainOn: false,
    bondingScrewInstalled: true,
    breakerStates: mainDefault,
    loadFactor: 0.82,
    gfciFaultBreakerId: null,
    scenario: 'normal',
  });
  assert.equal(mainOff.status, 'MAIN_OFF');
  assert.equal(mainOff.totalKw, 0);
  assert.equal(mainOff.l1Amps, 0);

  // 2. Catalog discovery
  const catalog = buildProceduralCatalog([]);
  const hits = searchQuickJumpEntries(catalog, '200a', 5);
  assert.ok(hits.some((e) => e.defaultRecipe.customAssetId === 'elec_service_panel_200a_v1'));

  const panelDef = getCustomParametricAsset('elec_service_panel_200a_v1');
  assert.equal(panelDef.category, 'Electrical & Power');
  assert.equal(panelDef.presets.length, 3);

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x6c737c, roughness: 0.42 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x23262b, roughness: 0.48 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xc97843, metalness: 0.92, roughness: 0.26 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.4 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xfde047 }),
    maps: {} as never,
    dispose: () => {},
  };
  const wind = new THREE.Vector3();

  // 3. Build, 6-point Sanity Gate & interactive checks across all 3 archetypes + Bare Box mode
  const variants = [
    ...panelDef.presets.map((p) => p.recipe),
    {
      ...panelDef.presets[0].recipe,
      name: '200A Bare Box Enclosure',
      geometryParams: { ...panelDef.presets[0].recipe.geometryParams, mountStyle: 1 },
    },
  ];

  for (const rec of variants) {
    const gen = generateAssetForRecipe(rec, dummyMats, true);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, rec);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? rec.vrmAnchors, off);
    const audit = runSanityGateAudit(wrap, col, { recipe: rec, vrmAnchors: anchors });

    const summary = audit.checks.map((c) => `${c.id}=${c.status}(${c.detail})`).join(' | ');
    assert.equal(audit.overall, 'PASS', `Service panel "${rec.name}" failed Sanity Gate: ${summary}`);

    assert.ok(gen.interactiveBridge, 'Service panel must expose interactiveBridge');
    gen.interactiveBridge.dispatchAction('panel_set_scenario', 'overload_trip');
    gen.update(0.05, 1.0, 0, wind);
    const stOver = gen.interactiveBridge.getState();
    assert.equal(stOver.kind, 'service_panel');
    if (stOver.kind === 'service_panel') {
      assert.ok(stOver.trippedCount >= 1, 'Overload scenario must trip at least 1 breaker');
    }

    gen.interactiveBridge.dispatchAction('panel_set_scenario', 'gfci_fault');
    const stGfci = gen.interactiveBridge.getState();
    if (stGfci.kind === 'service_panel') {
      assert.equal(stGfci.status, 'GFCI_FAULT');
      const gfciBreaker = getBreakersForArchetype(stGfci.archetypeId).find((b) => b.protection === 'gfci');
      if (gfciBreaker) gen.interactiveBridge.dispatchAction('panel_gfci_test', gfciBreaker.id);
    }

    gen.interactiveBridge.dispatchAction('panel_reset_all');
    gen.interactiveBridge.dispatchAction('panel_toggle_door');
    gen.interactiveBridge.dispatchAction('panel_toggle_deadfront');
    gen.interactiveBridge.dispatchAction('panel_toggle_main');
    gen.update(0.05, 1.2, 0.15, wind);

    const stFinal = gen.interactiveBridge.getState();
    if (stFinal.kind === 'service_panel') {
      assert.equal(stFinal.mainOn, false);
      assert.equal(stFinal.status, 'MAIN_OFF');
    }

    const pkg = buildElysiumMultiLodExportPackage(wrap, rec, col, audit, anchors, 'elec_service_panel_200a_v1');
    const vrmGroup = pkg.exportRoot.getObjectByName('VRM_Anchors');
    assert.ok(vrmGroup?.getObjectByName('VRM_ANCHOR_panel_door_handle'));
    assert.ok(vrmGroup?.getObjectByName('VRM_ANCHOR_main_breaker_grip'));
    assert.ok(pkg.manifest.simulationData?.domainLabel.includes('Service Panel'));
    assert.ok(pkg.manifest.consumableLifespans && pkg.manifest.consumableLifespans.items.length >= 3);
    assert.ok(pkg.manifest.interactionContract?.snapTargets.includes('utility_wall_stud_bay'));

    const code = generateStandaloneThreeModule(rec, null);
    assert.ok(code.includes('PanelDoorPivot') && code.includes('GreenBondingScrew') && code.includes('EnclosureTub'));

    gen.dispose();
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('50. Thermal-Magnetic Circuit Breaker (elec_circuit_breaker_v1) ships 3 cutaway-ready archetypes, I²t thermal overload & instantaneous magnetic short-circuit physics, 6-point Sanity Gate PASS & ELYSIUM export', () => {
  assert.equal(CIRCUIT_BREAKER_ARCHETYPES.length, 3);
  const spec1p = CIRCUIT_BREAKER_ARCHETYPES[0];

  // 1. Nominal load never trips; I²t overload bends & trips thermally
  let st = createInitialBreakerSimState(14, 'on');
  for (let i = 0; i < 40; i++) st = stepBreakerPhysics(st, spec1p, 0.25);
  assert.equal(st.mechState, 'on', '14A on a 20A breaker must never trip');
  assert.ok(st.heat01 < 0.4);

  let overloadSt = createInitialBreakerSimState(52, 'on'); // 2.6x overload
  for (let i = 0; i < 40 && overloadSt.mechState === 'on'; i++) {
    overloadSt = stepBreakerPhysics(overloadSt, spec1p, 0.2);
  }
  assert.equal(overloadSt.mechState, 'tripped', 'Sustained 2.6x overload must trigger thermal bimetallic trip');
  assert.equal(overloadSt.tripCause, 'thermal_overload');
  assert.ok(overloadSt.contactOpen01 >= 0.99);

  // Instantaneous magnetic trip on 10x short circuit
  const shortSt = stepBreakerPhysics(createInitialBreakerSimState(200, 'on'), spec1p, 0.016);
  assert.equal(shortSt.mechState, 'tripped');
  assert.equal(shortSt.tripCause, 'magnetic_short');
  assert.equal(shortSt.plungerStroke01, 1);
  assert.equal(shortSt.arcIntensity01, 1);

  // Manual toggle requires TRIPPED -> OFF -> ON (real breaker latch behavior)
  const afterOff = triggerBreakerManualToggle(shortSt, spec1p);
  assert.equal(afterOff.mechState, 'off');
  const afterOn = triggerBreakerManualToggle(afterOff, spec1p);
  assert.equal(afterOn.mechState, 'on');

  // GFCI test button trips immediately
  const gfciTripped = triggerBreakerGfciTest(afterOn);
  assert.equal(gfciTripped.mechState, 'tripped');
  assert.equal(gfciTripped.tripCause, 'gfci_test');

  // 2. Build all 3 archetypes, verify 6-point Sanity Gate PASS, Explode halves, interactive bridge, ELYSIUM export & codegen
  const cbDef = getCustomParametricAsset('elec_circuit_breaker_v1');
  assert.equal(cbDef.category, 'Electrical & Power');
  assert.equal(cbDef.presets.length, 3);

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x20232a, roughness: 0.44 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x14171c, roughness: 0.72 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xc87137, metalness: 0.94, roughness: 0.24 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.4 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x7dd3fc }),
    maps: {} as never,
    dispose: () => {},
  };
  const wind = new THREE.Vector3();

  for (const preset of cbDef.presets) {
    const gen = generateAssetForRecipe(preset.recipe, dummyMats, true);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, preset.recipe);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? preset.recipe.vrmAnchors, off);
    const audit = runSanityGateAudit(wrap, col, { recipe: preset.recipe, vrmAnchors: anchors });

    const summary = audit.checks.map((c) => `${c.id}=${c.status}(${c.detail})`).join(' | ');
    assert.equal(audit.overall, 'PASS', `Circuit breaker "${preset.label}" failed Sanity Gate: ${summary}`);

    assert.ok(gen.root.getObjectByName('ShellFrontHalf'));
    assert.ok(gen.root.getObjectByName('ShellBackHalf'));
    assert.ok(gen.root.getObjectByName('BreakerInternalMechanism'));
    assert.ok(gen.root.getObjectByName('BimetallicOverloadStrip'));
    assert.ok(gen.interactiveBridge);

    gen.update(0.05, 0.5, 0.25, wind);
    const frontHalf = gen.root.getObjectByName('ShellFrontHalf')!;
    assert.ok(frontHalf.position.z > 0.05, 'Explode must slide front clamshell half forward to expose innards');

    gen.interactiveBridge.dispatchAction('cb_short_circuit');
    const snap = gen.interactiveBridge.getState();
    assert.equal(snap.kind, 'circuit_breaker');
    if (snap.kind === 'circuit_breaker') {
      assert.equal(snap.mechState, 'tripped');
      assert.equal(snap.tripCause, 'magnetic_short');
    }

    const pkg = buildElysiumMultiLodExportPackage(wrap, preset.recipe, col, audit, anchors, 'elec_circuit_breaker_v1');
    const vrmGroup = pkg.exportRoot.getObjectByName('VRM_Anchors');
    assert.ok(vrmGroup?.getObjectByName('VRM_ANCHOR_breaker_handle_grip'));

    const code = generateStandaloneThreeModule(preset.recipe, null);
    assert.ok(code.includes('BreakerHandlePivot') && code.includes('BimetallicOverloadStrip'));

    gen.dispose();
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('51. Parametric Desktop PC Workstation (pc_desktop_tower_v1) ships 4 form-factor archetypes, dimensional scaling, live thermal/POST simulation, 6-point Sanity Gate PASS & ELYSIUM export', () => {
  assert.equal(DESKTOP_PC_ARCHETYPES.length, 4);

  // Verify parametric dimensional scaling updates real volume & mass deterministically
  const baseSpecs = computeDesktopPcSpecs({ archetype: 0, widthScale: 1, heightScale: 1, depthScale: 1 });
  const largeSpecs = computeDesktopPcSpecs({ archetype: 0, widthScale: 1.15, heightScale: 1.12, depthScale: 1.12 });
  assert.ok(largeSpecs.volumeLiters > baseSpecs.volumeLiters * 1.35);
  assert.ok(largeSpecs.massKg > baseSpecs.massKg);

  // Verify live thermal/power/POST simulation
  let sim = createInitialDesktopPcSimState(baseSpecs, false);
  assert.equal(sim.postCode, 'AA');
  sim = triggerDesktopPcPowerButton(sim);
  assert.equal(sim.powerMode, 'off');
  sim = triggerDesktopPcPowerButton(sim);
  assert.equal(sim.powerMode, 'booting');
  for (let i = 0; i < 40; i++) sim = stepDesktopPcPhysics(sim, baseSpecs, 0.08);
  assert.equal(sim.powerMode, 'idle');
  assert.equal(sim.postCode, 'AA');

  const idleWatts = sim.wattageW;
  sim = { ...sim, powerMode: 'rendering', fanCurve: 'turbo' };
  for (let i = 0; i < 40; i++) sim = stepDesktopPcPhysics(sim, baseSpecs, 0.08);
  assert.ok(sim.wattageW > idleWatts * 2.5, 'Rendering workload must ramp wattage significantly');
  assert.ok(sim.cpuTempC > 60 && sim.fanRpm > 1200, 'Rendering load must heat CPU and ramp fan RPM');

  // Verify catalog lookup & library search
  const hits = searchQuickJumpEntries(buildProceduralCatalog(), 'desktop pc', 12);
  assert.ok(hits.some((e) => e.defaultRecipe.customAssetId === 'pc_desktop_tower_v1'));

  const pcDef = getCustomParametricAsset('pc_desktop_tower_v1');
  assert.equal(pcDef.presets.length, 4);

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial(),
    secondary: new THREE.MeshPhysicalMaterial(),
    accent: new THREE.MeshPhysicalMaterial(),
    glass: new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.25 }),
    emissive: new THREE.MeshStandardMaterial(),
    maps: {} as never,
    dispose: () => {},
  };
  const wind = new THREE.Vector3(0, 0, 0);

  for (const preset of pcDef.presets) {
    const gen = generateAssetForRecipe(preset.recipe, dummyMats, true);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, preset.recipe);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? preset.recipe.vrmAnchors, off);
    const audit = runSanityGateAudit(wrap, col, { recipe: preset.recipe, vrmAnchors: anchors });

    const summary = audit.checks.map((c) => `${c.id}=${c.status}(${c.detail})`).join(' | ');
    assert.equal(audit.overall, 'PASS', `Desktop PC "${preset.label}" failed Sanity Gate: ${summary}`);

    assert.ok(gen.root.getObjectByName('ChassisFrame'));
    assert.ok(gen.root.getObjectByName('MotherboardPCB'));
    assert.ok(gen.root.getObjectByName('Ddr5RamBank'));
    assert.ok(gen.root.getObjectByName('Ddr5Heatspreaders'));
    assert.ok(gen.root.getObjectByName('SocketsAndLatches'));
    assert.ok(gen.root.getObjectByName('GpuAssembly'));
    assert.ok(gen.root.getObjectByName('GlassSidePanel'));
    assert.ok(gen.root.getObjectByName('FrontFasciaGroup'));
    assert.ok(gen.interactiveBridge);

    gen.update(0.05, 0.5, 0.25, wind);
    const frontFascia = gen.root.getObjectByName('FrontFasciaGroup')!;
    const sideGlass = gen.root.getObjectByName('GlassSidePanel')!;
    assert.ok(frontFascia.position.z > 0.1, 'Explode must pull front fascia forward');
    assert.ok(sideGlass.position.x > 0.15, 'Explode must slide side panel outward');

    gen.interactiveBridge.dispatchAction('pc_set_mode', 'gaming');
    gen.interactiveBridge.dispatchAction('pc_toggle_panel');
    const snap = gen.interactiveBridge.getState();
    assert.equal(snap.kind, 'desktop_pc');
    if (snap.kind === 'desktop_pc') {
      assert.equal(snap.powerMode, 'gaming');
      assert.equal(snap.sidePanelOpen, true);
    }

    const pkg = buildElysiumMultiLodExportPackage(wrap, preset.recipe, col, audit, anchors, 'pc_desktop_tower_v1');
    const vrmGroup = pkg.exportRoot.getObjectByName('VRM_Anchors');
    assert.ok(vrmGroup?.getObjectByName('VRM_ANCHOR_pc_power_button'));

    const code = generateStandaloneThreeModule(preset.recipe, null);
    assert.ok(code.includes('ChassisFrame') && code.includes('GpuAssembly') && code.includes('GlassSidePanel'));

    gen.dispose();
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('52. Musician Studio & 8 Playable Instruments (5 upgraded user uploads + Violin, Saxophone & DJ Turntable) pass 6-point Sanity Gate, interactive audio bridges, and ELYSIUM export', () => {
  assert.equal(MUSIC_INSTRUMENT_ASSET_IDS.length, 8);
  assert.equal(Object.keys(HARP_SCALES).length, 4);
  assert.ok(Math.abs(midiToFreq(69) - 440) < 0.01);

  const musicianProf = PROFESSION_PROFILES.find((p) => p.id === 'musician');
  assert.ok(musicianProf, 'Musician workspace profile must exist');
  assert.ok(musicianProf.featuredAssets.some((f) => f.assetId === 'keytar_synth_v2'));
  assert.ok(musicianProf.featuredAssets.some((f) => f.assetId === 'inst_upright_piano_v1'));

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial(),
    secondary: new THREE.MeshPhysicalMaterial(),
    accent: new THREE.MeshPhysicalMaterial(),
    glass: new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.25 }),
    emissive: new THREE.MeshStandardMaterial(),
    maps: {} as never,
    dispose: () => {},
  };
  const wind = new THREE.Vector3();

  for (const assetId of MUSIC_INSTRUMENT_ASSET_IDS) {
    const def = getCustomParametricAsset(assetId);
    assert.equal(def.category, 'Instruments & Synth');
    for (const preset of def.presets) {
      const gen = generateAssetForRecipe(preset.recipe, dummyMats, true);
      const wrap = new THREE.Group();
      wrap.add(gen.root);
      const off = groundAssetRootWithOffset(wrap, 0);
      const col = synthesizeColliders(wrap, preset.recipe);
      const anchors = offsetVrmAnchors(gen.vrmAnchors ?? preset.recipe.vrmAnchors, off);
      const audit = runSanityGateAudit(wrap, col, { recipe: preset.recipe, vrmAnchors: anchors });

      const summary = audit.checks.map((c) => `${c.id}=${c.status}(${c.detail})`).join(' | ');
      assert.equal(audit.overall, 'PASS', `Instrument "${preset.label}" (${assetId}) failed Sanity Gate: ${summary}`);
      assert.ok(gen.interactiveBridge, `Instrument ${assetId} must expose interactiveBridge`);
      if (assetId === 'inst_upright_piano_v1') {
        const wKeys = gen.root.getObjectByName('PianoWhiteKeys') as THREE.InstancedMesh | undefined;
        const bKeys = gen.root.getObjectByName('PianoBlackKeys') as THREE.InstancedMesh | undefined;
        assert.equal(wKeys?.count, 52, 'Upright piano must have 52 white keys');
        assert.equal(bKeys?.count, 36, 'Upright piano must have 36 black keys (88 total)');
      }
      const st = gen.interactiveBridge.getState();
      assert.equal(st.kind, 'instrument');
      if (st.kind === 'instrument' && st.quickButtons.length > 0) {
        const b = st.quickButtons[0];
        gen.interactiveBridge.dispatchAction(b.action, b.payload);
      }
      gen.update(0.05, 0.5, 0.2, wind);

      const pkg = buildElysiumMultiLodExportPackage(wrap, preset.recipe, col, audit, anchors, assetId);
      assert.ok(pkg.exportRoot.getObjectByName('VRM_Anchors'));
      gen.dispose();
    }
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('53. Cross-object data integrity: relationship graph, snapTargets, dedicated profiles, and zero UI-vs-export drift across all 272 assets', () => {
  const catalogIds = new Set(CUSTOM_PARAMETRIC_ASSETS.map((a) => a.id));

  // 1. Every relationship source & target ID must exist in CUSTOM_PARAMETRIC_ASSETS
  const relEntries = getAllRelationshipEntries();
  assert.ok(relEntries.length >= 20, 'Relationship graph must cover core ecosystems');
  for (const { sourceId, links } of relEntries) {
    assert.ok(catalogIds.has(sourceId), `Dangling relationship sourceId: ${sourceId}`);
    assert.ok(links.length > 0, `Empty relationship list for ${sourceId}`);
    for (const link of links) {
      assert.ok(catalogIds.has(link.targetId), `Dangling relationship targetId: ${sourceId} -> ${link.targetId}`);
      assert.ok(link.socketId.length > 0 && link.protocol.length > 0 && link.summary.length > 0);
    }
  }

  // 2. Audit ALL 272 assets for absurd snapTargets & UI-vs-export parity
  for (const def of CUSTOM_PARAMETRIC_ASSETS) {
    const rec = def.presets[0].recipe;
    const simWithCat = getAssetSimulationProfile(rec, def.category);
    const simNoCat = getAssetSimulationProfile(rec);
    assert.equal(
      simNoCat.domainLabel,
      simWithCat.domainLabel,
      `Simulation domain drift on ${def.id}: "${simNoCat.domainLabel}" vs "${simWithCat.domainLabel}"`,
    );
    assert.equal(
      simNoCat.structural.realWorldMassKg,
      simWithCat.structural.realWorldMassKg,
      `Mass drift on ${def.id}: ${simNoCat.structural.realWorldMassKg} vs ${simWithCat.structural.realWorldMassKg}`,
    );

    const lifeWithCat = getAssetLifespanProfile(rec, def.category);
    const lifeNoCat = getAssetLifespanProfile(rec);
    assert.equal(
      lifeNoCat.summaryLabel,
      lifeWithCat.summaryLabel,
      `Lifespan drift on ${def.id}: "${lifeNoCat.summaryLabel}" vs "${lifeWithCat.summaryLabel}"`,
    );

    const intWithCat = getElysiumInteractionContract(rec, simWithCat, def.category, rec.vrmAnchors);
    const intNoCat = getElysiumInteractionContract(rec, simNoCat, undefined, rec.vrmAnchors);
    assert.deepEqual(
      intNoCat.snapTargets,
      intWithCat.snapTargets,
      `snapTargets drift on ${def.id}: ${JSON.stringify(intNoCat.snapTargets)} vs ${JSON.stringify(intWithCat.snapTargets)}`,
    );

    // No toaster snapping into itself
    if (def.id === 'appliance_toaster_v1') {
      assert.ok(!intWithCat.snapTargets.includes('toaster_slot'), 'Toaster must not snap inside toaster_slot');
    }
    // Only raw living botanicals/produce belong in garden_bed
    const isBotanical =
      def.id.startsWith('veg_') ||
      def.id.startsWith('fruit_') ||
      def.id.includes('apple_tree') ||
      def.id.includes('orchard_tree') ||
      rec.family === 'biome_terrain';
    if (!isBotanical) {
      assert.ok(
        !intWithCat.snapTargets.includes('garden_bed'),
        `Non-botanical asset ${def.id} must not snap to garden_bed (got ${intWithCat.snapTargets.join(', ')})`,
      );
    }
    // Livestock must not park on airport runways
    if (def.id === 'livestock_cow_v1') {
      assert.ok(!intWithCat.snapTargets.includes('runway_pad') && !intWithCat.snapTargets.includes('hangar_floor'));
      assert.ok(intWithCat.snapTargets.includes('pasture_meadow'));
    }
    // Desktop PC tower must not snap into a PCIe slot
    if (def.id === 'pc_desktop_tower_v1') {
      assert.ok(!intWithCat.snapTargets.includes('pcie_riser_slot'));
      assert.ok(intWithCat.snapTargets.includes('desk_top_pad'));
    }
  }

  // 3. Verify specific domain fixes
  const breakerRec = getDefaultCustomAssetRecipe('elec_circuit_breaker_v1');
  const breakerSim = getAssetSimulationProfile(breakerRec);
  assert.ok(breakerSim.structural.realWorldMassKg < 1.0, `Breaker mass must be < 1kg (got ${breakerSim.structural.realWorldMassKg})`);
  assert.equal(breakerSim.structural.carryClass, 'one_hand');
  assert.equal(classifyUsageCategory(breakerRec), 'electronics');
  assert.ok(getAssetLifespanProfile(breakerRec).summaryLabel.includes('Breaker'));
  assert.ok(getElysiumInteractionContract(breakerRec, breakerSim).snapTargets.includes('service_panel_bus_stab'));

  const panelRec = getDefaultCustomAssetRecipe('elec_service_panel_200a_v1');
  const panelInt = getElysiumInteractionContract(panelRec);
  assert.equal(panelInt.defaultPlacementSurface, 'wall_mount');
  assert.equal(panelInt.grabMode, 'fixed_interact_parts');
  assert.equal(classifyUsageCategory(panelRec), 'electronics');

  const pcRec = getDefaultCustomAssetRecipe('pc_desktop_tower_v1');
  const pcSim = getAssetSimulationProfile(pcRec);
  assert.equal(pcSim.structural.realWorldMassKg, 12.8);
  assert.equal(pcSim.structural.carryClass, 'two_hand');
  assert.equal(pcSim.energy.idleWatts, 65);
  assert.equal(pcSim.energy.activePeakWatts, 850);
  assert.ok(getAssetLifespanProfile(pcRec).summaryLabel.includes('Desktop PC'));

  const bagelRec = getDefaultCustomAssetRecipe('food_artisan_bagel');
  assert.equal(getAssetSimulationProfile(bagelRec).energy.kcalPerServing, 270);

  for (const ctrlId of VEHICLE_CONTROL_ASSET_IDS) {
    const ctrlRec = getDefaultCustomAssetRecipe(ctrlId);
    assert.equal(getAssetSimulationProfile(ctrlRec).domainLabel, 'Cockpit & Automotive Switchgear');
  }

  const allMusicIds = ['keytar_synth_v2', ...MUSIC_INSTRUMENT_ASSET_IDS];
  for (const instId of allMusicIds) {
    const rec = getDefaultCustomAssetRecipe(instId);
    const sim = getAssetSimulationProfile(rec);
    const life = getAssetLifespanProfile(rec);
    assert.equal(classifyUsageCategory(rec), 'instrument', `${instId} must classify as instrument`);
    assert.ok(sim.acoustics.activePeakDb >= 48, `${instId} must report realistic acoustic dB`);
    assert.ok(!life.summaryLabel.includes('Structural & Surface'), `${instId} must have dedicated musical lifespan profile`);
  }

  // 4. Verify objectRelationships embed into ELYSIUM manifest & userData.elysium
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial(),
    secondary: new THREE.MeshPhysicalMaterial(),
    accent: new THREE.MeshPhysicalMaterial(),
    glass: new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.25 }),
    emissive: new THREE.MeshStandardMaterial(),
    maps: {} as never,
    dispose: () => {},
  };
  const pianoGen = generateAssetForRecipe(getDefaultCustomAssetRecipe('inst_upright_piano_v1'), dummyMats, false);
  const pianoWrap = new THREE.Group();
  pianoWrap.add(pianoGen.root);
  const off = groundAssetRootWithOffset(pianoWrap, 0);
  const col = synthesizeColliders(pianoWrap, getDefaultCustomAssetRecipe('inst_upright_piano_v1'));
  const anchors = offsetVrmAnchors(pianoGen.vrmAnchors ?? [], off);
  const audit = runSanityGateAudit(pianoWrap, col, { recipe: getDefaultCustomAssetRecipe('inst_upright_piano_v1'), vrmAnchors: anchors });
  const pkg = buildElysiumMultiLodExportPackage(
    pianoWrap,
    getDefaultCustomAssetRecipe('inst_upright_piano_v1'),
    col,
    audit,
    anchors,
    'inst_upright_piano_v1',
  );
  const expectedLinks = getAssetRelationships('inst_upright_piano_v1');
  assert.ok(expectedLinks.length >= 3);
  assert.deepEqual(pkg.manifest.objectRelationships, expectedLinks);
  assert.deepEqual((pkg.exportRoot.userData.elysium as { objectRelationships?: unknown }).objectRelationships, expectedLinks);
  pianoGen.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('54. Cross-object pass 2: strict graph symmetry, socketId parity, mass accuracy, and zero generic fallbacks across all 272 assets', () => {
  const entries = getAllRelationshipEntries();
  const adj = new Map(entries.map((e) => [e.sourceId, e.links]));
  const catalogIds = new Set(CUSTOM_PARAMETRIC_ASSETS.map((a) => a.id));

  // 1. Every relationship edge must be symmetric with matching socketId and valid target IDs
  for (const { sourceId, links } of entries) {
    assert.ok(catalogIds.has(sourceId), `Dangling sourceId: ${sourceId}`);
    for (const lk of links) {
      assert.ok(catalogIds.has(lk.targetId), `Dangling targetId: ${sourceId} -> ${lk.targetId}`);
      const rev = adj.get(lk.targetId)?.find((x) => x.targetId === sourceId && x.socketId === lk.socketId);
      assert.ok(rev, `Missing symmetric reverse edge or mismatched socketId: ${sourceId} -> ${lk.targetId} [${lk.socketId}]`);
    }
  }

  // 2. Verify key mass/identity fixes
  assert.equal(getAssetSimulationProfile(getDefaultCustomAssetRecipe('locking_diff_axle')).structural.realWorldMassKg, 48);
  assert.equal(getAssetSimulationProfile(getDefaultCustomAssetRecipe('vtol_aircraft_v2')).structural.realWorldMassKg, 6400);
  assert.equal(getAssetSimulationProfile(getDefaultCustomAssetRecipe('tractor_fel_loader')).structural.realWorldMassKg, 540);
  assert.equal(getAssetSimulationProfile(getDefaultCustomAssetRecipe('tractor_3pt_pto')).structural.realWorldMassKg, 380);
  assert.ok(getAssetSimulationProfile(getDefaultCustomAssetRecipe('fruit_coconut')).structural.realWorldMassKg >= 20);

  // 3. Zero generic lifespan fallbacks, zero generic simulation fallbacks, zero generic prop classifications, and zero mass mismatches > 8x
  for (const a of CUSTOM_PARAMETRIC_ASSETS) {
    const r = getDefaultCustomAssetRecipe(a.id);
    const sim = getAssetSimulationProfile(r, a.category);
    const life = getAssetLifespanProfile(r, a.category);
    const usage = classifyUsageCategory(r, a.category);

    assert.notEqual(
      sim.domainLabel,
      'Precision Industrial & Studio Hardware',
      `${a.id} (${a.category}) fell through to generic simulation profile`,
    );
    assert.notEqual(
      life.summaryLabel,
      'Structural & Surface Maintenance Guide',
      `${a.id} (${a.category}) fell through to generic lifespan profile`,
    );
    assert.notEqual(
      usage,
      'prop',
      `${a.id} (${a.category}) fell through to generic prop VRM classification`,
    );

    const rm = Number(r.physicsParams?.massKg ?? 0);
    const sm = sim.structural.realWorldMassKg;
    if (rm > 0 && sm > 0) {
      const ratio = Math.max(rm / sm, sm / rm);
      assert.ok(
        ratio <= 8,
        `${a.id} mass mismatch > 8x (recipe=${rm}kg vs sim=${sm}kg, ratio=${ratio.toFixed(1)}x)`,
      );
    }
  }
});

test('55. Archivist & Tabletop GM (Elias) + Angler workspaces & all Boats, Fish, Fishing Poles, and Reels pass grounding, Sanity Gate, animations, and symmetric links', () => {
  // 1. Verify Archivist & Angler profession workspaces
  const archivist = PROFESSION_PROFILES.find((p) => p.id === 'archivist')!;
  assert.ok(archivist, 'Missing archivist profession profile');
  assert.equal(archivist.defaultUiMode, 'simple');
  assert.ok(archivist.featuredAssets.some((f) => f.assetId === 'wpn_astral_codex_grimoire'), 'Archivist must feature grimoire');
  assert.ok(archivist.featuredAssets.some((f) => f.assetId === 'wpn_kintsugi_odachi'), 'Archivist must feature blade');
  assert.ok(archivist.featuredAssets.some((f) => f.assetId === 'wpn_astral_kintsugi_staff'), 'Archivist must feature relic');
  assert.ok(archivist.featuredAssets.some((f) => f.assetId === 'trex_creature_v2'), 'Archivist must feature D&D mini');
  assert.ok(archivist.featuredAssets.some((f) => f.assetId === 'luminaire_fixture_v2'), 'Archivist must feature dungeon terrain');
  assert.ok(archivist.featuredAssets.some((f) => f.assetId === 'torii_shrine_v2'), 'Archivist must feature sacred gate');

  const angler = PROFESSION_PROFILES.find((p) => p.id === 'angler')!;
  assert.ok(angler, 'Missing angler profession profile');
  assert.equal(angler.defaultUiMode, 'simple');
  assert.equal(angler.primaryLibraryCategory, 'Boats & Fishing');

  // 2. Build, animate, explode, and audit ALL 4 Maritime & Fishing assets across EVERY preset
  const fishingIds = [
    'boat_fishing_skiff_v1',
    'boat_sailboat_v1',
    'fish_trophy_species_v1',
    'fish_rod_pole_v1',
    'fish_reel_unit_v1',
    'boat_oar_paddle_v1',
    'safety_life_vest_v1',
  ];
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x7a4b26, roughness: 0.35 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x2c3340, roughness: 0.45 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd9a441, roughness: 0.25 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };

  for (const id of fishingIds) {
    const def = CUSTOM_PARAMETRIC_ASSETS.find((a) => a.id === id);
    assert.ok(def, `Missing custom asset ${id}`);
    assert.equal(def.category, 'Boats & Fishing');
    assert.ok(getAssetRelationships(id).length >= 1, `${id} must have cross-object links`);

    for (const preset of def.presets) {
      const handle = def.generate(preset.recipe, dummyMats, true);
      handle.update(0.016, 0.0, 0.0, new THREE.Vector3());
      const box = new THREE.Box3().setFromObject(handle.root);
      assert.ok(!box.isEmpty(), `${id}/${preset.id} must produce non-empty geometry`);
      assert.ok(Math.abs(box.min.y) < 0.025, `${id}/${preset.id} must ground at y=0 (got ${box.min.y.toFixed(4)})`);

      // Audit grounding & 6-point Sanity Gate at rest pose (y = 0, explode = 0)
      const colliders = synthesizeColliders(handle.root, preset.recipe);
      const report = runSanityGateAudit(handle.root, colliders, {
        recipe: preset.recipe,
        vrmAnchors: handle.vrmAnchors,
      });
      assert.notEqual(
        report.overall,
        'FAIL',
        `${id}/${preset.id} failed Sanity Gate: ${report.checks.map((c) => `${c.id}=${c.status}(${c.detail})`).join(', ')}`,
      );

      // Animate & explode without NaN or errors
      handle.update(0.016, 1.25, 0.2, new THREE.Vector3());
      handle.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const pos = (obj as THREE.Mesh).geometry.getAttribute('position');
          if (pos) {
            const arr = pos.array as ArrayLike<number>;
            for (let k = 0; k < Math.min(arr.length, 60); k++) {
              assert.ok(Number.isFinite(arr[k]), `${id}/${preset.id} vertex coordinate must be finite`);
            }
          }
        }
      });
      handle.dispose();
    }
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('PartSocket compatibility, exact snap-transform solver, live hub/wheel/sailboat sockets, Sanity Gate #7, GLB Part_Sockets export, and hub<->wheel links', () => {
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x8d96a3 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x48505c }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xe59a38 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };

  // 1. Direct hub_upright <-> tire_wheel and hub_upright <-> suspension_corner relationships
  const hubRels = getAssetRelationships('hub_upright');
  assert.ok(
    hubRels.some((r) => r.targetId === 'tire_wheel' && r.socketId === 'wheel_hub_lug_pattern'),
    'hub_upright must link directly to tire_wheel via wheel_hub_lug_pattern',
  );
  assert.ok(
    hubRels.some((r) => r.targetId === 'suspension_corner' && r.socketId === 'knuckle_ball_joints'),
    'hub_upright must link directly to suspension_corner via knuckle_ball_joints',
  );

  // 2. Live hub_upright & tire_wheel partSockets snap flush face-to-face (straight & steered)
  const hubDef = getCustomParametricAsset('hub_upright');
  const wheelDef = getCustomParametricAsset('tire_wheel');
  const hubRecipe = structuredClone(hubDef.presets[0].recipe);
  const wheelRecipe = structuredClone(wheelDef.presets[0].recipe);
  hubRecipe.geometryParams.steerAngle = 25;
  hubRecipe.geometryParams.lugCount = 6;
  wheelRecipe.geometryParams.spokeCount = 6;

  const hubHandle = hubDef.generate(hubRecipe, dummyMats, true);
  const wheelHandle = wheelDef.generate(wheelRecipe, dummyMats, true);
  const hubFlange = hubHandle.partSockets!.find((s) => s.id === 'hub_wheel_flange')!;
  const wheelPad = wheelHandle.partSockets!.find((s) => s.id === 'wheel_hub_pad')!;
  assert.ok(hubFlange && wheelPad, 'Both hub_upright and tire_wheel must emit live wheel flange sockets');

  const snap = computePartSocketSnapTransform(hubFlange, wheelPad);
  assert.equal(snap.compatible, true, `6-lug hub & wheel must mate cleanly: ${snap.compatibility.reasons.join('; ')}`);
  assert.ok(snap.axisAlignmentDot > 0.9999, `Mating axes must oppose exactly (dot=${snap.axisAlignmentDot})`);
  assert.ok(snap.distanceErrorM < 1e-4, `Snap gap must be <0.1mm (got ${snap.distanceErrorM}m)`);

  // 3. Mismatched bolt count & PCD must be rejected
  const badWheelPad = {
    ...wheelPad,
    interfaceSpec: { ...wheelPad.interfaceSpec, boltCount: 5, boltCircleM: 0.1143 },
  };
  const badCompat = checkPartSocketCompatibility(hubFlange, badWheelPad);
  assert.equal(badCompat.compatible, false);
  assert.equal(badCompat.dimensionsMatch, false);
  assert.ok(badCompat.reasons.some((r) => r.includes('Bolt count')));
  assert.ok(badCompat.reasons.some((r) => r.includes('Bolt circle')));

  // 4. Grounding offset & catalog fallbacks (skiff <-> paddle, rod <-> reel, panel <-> breaker)
  const shifted = offsetPartSockets([hubFlange], { dx: 0.1, dy: 0.25, dz: -0.05 });
  assert.ok(Math.abs(shifted[0].position[1] - (hubFlange.position[1] + 0.25)) < 1e-4);

  for (const [idA, idB, sockId] of [
    ['boat_fishing_skiff_v1', 'boat_oar_paddle_v1', 'oarlock_pin_mount'],
    ['fish_rod_pole_v1', 'fish_reel_unit_v1', 'fishing_reel_foot_seat'],
    ['elec_service_panel_200a_v1', 'elec_circuit_breaker_v1', 'service_panel_bus_stab'],
  ] as const) {
    const aDef = getCustomParametricAsset(idA);
    const bDef = getCustomParametricAsset(idB);
    const aSocks = resolvePartSockets(aDef.presets[0].recipe);
    const bSocks = resolvePartSockets(bDef.presets[0].recipe);
    const sa = aSocks.find((s) => s.socketId === sockId)!;
    const sb = bSocks.find((s) => s.socketId === sockId)!;
    const res = computePartSocketSnapTransform(sa, sb);
    assert.equal(res.compatible, true, `${idA} <-> ${idB} must be socket-compatible`);
    assert.ok(res.distanceErrorM < 1e-4);
    assert.ok(res.axisAlignmentDot > 0.9999);
  }

  // 5. Sailboat emits mechanical rig sockets & Sanity Gate #7 verifies finite/unit-normal/bounds
  const sailDef = getCustomParametricAsset('boat_sailboat_v1');
  const sailHandle = sailDef.generate(sailDef.presets[0].recipe, dummyMats, true);
  assert.ok((sailHandle.partSockets?.length ?? 0) >= 4, 'Monohull sailboat must emit helm, mast, gooseneck, rudder sockets');
  const sailBox = new THREE.Box3().setFromObject(sailHandle.root);
  const sailCheck = auditPartSockets(sailHandle.partSockets!, sailBox);
  assert.equal(sailCheck.status, 'PASS', sailCheck.detail);

  // Sanity Gate #7 catches NaN and non-unit normals
  const nanCheck = auditPartSockets(
    [{ ...hubFlange, position: [Number.NaN, 0, 0] }],
    new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1, 1)),
  );
  assert.equal(nanCheck.status, 'FAIL');
  const normWarn = auditPartSockets(
    [{ ...hubFlange, axis: [0, 0, 5] }],
    new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1, 1)),
  );
  assert.equal(normWarn.status, 'WARN');

  // 6. GLB export embeds zero-geometry PART_SOCKET_* nodes inside Part_Sockets
  const cleanGlb = buildCleanGlbExportGroup(hubHandle.root, [], hubHandle.partSockets!);
  const socketsGroup = cleanGlb.getObjectByName('Part_Sockets');
  assert.ok(socketsGroup, 'GLB export must contain Part_Sockets scene-graph group');
  const exportedFlange = socketsGroup!.getObjectByName('PART_SOCKET_hub_wheel_flange');
  assert.ok(exportedFlange, 'GLB export must contain PART_SOCKET_hub_wheel_flange node');
  assert.equal(exportedFlange!.userData.socketId, 'wheel_hub_lug_pattern');
  assert.equal(exportedFlange!.children.length, 0, 'Exported socket node must contain zero mesh geometry');

  // 7. 3D Gizmos builder creates expected children
  const gizmos = buildPartSocketGizmos(hubHandle.partSockets!, 0.5);
  assert.equal(gizmos.children.length, hubHandle.partSockets!.length);

  hubHandle.dispose();
  wheelHandle.dispose();
  sailHandle.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('VRM kinematic constraints enforce fixed_lock, hinge_1dof, ball_socket_3dof swing-twist, prismatic_slide, spring_tether, breakForce, gizmos & GLB export', () => {
  // 1. Fixed lock snaps drifted & rotated item flush with zero drift
  const pistolGripAnchor = {
    id: 'test_pistol_grip',
    role: 'hand_grip_r' as const,
    gripPose: 'pistol' as const,
    position: [0.2, 0.9, 0.1] as [number, number, number],
    rotationEuler: [0, 0, 0] as [number, number, number],
    kinematicConstraint: getDefaultKinematicConstraint('hand_grip_r', 'pistol'),
  };
  assert.equal(pistolGripAnchor.kinematicConstraint.type, 'fixed_lock');
  const driftedQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.6, -0.4, 0.3));
  const fixedRes = solveVrmSocketConstraint(
    pistolGripAnchor,
    [0.24, 0.95, 0.13],
    [driftedQuat.x, driftedQuat.y, driftedQuat.z, driftedQuat.w],
  );
  assert.equal(fixedRes.locked, true);
  assert.ok(Math.hypot(fixedRes.position[0] - 0.2, fixedRes.position[1] - 0.9, fixedRes.position[2] - 0.1) < 1e-4);
  assert.ok(new THREE.Quaternion(...fixedRes.quaternion).angleTo(new THREE.Quaternion()) < 1e-4);

  // Break force releases lock cleanly
  const broken = solveVrmSocketConstraint(
    pistolGripAnchor,
    [0.24, 0.95, 0.13],
    [driftedQuat.x, driftedQuat.y, driftedQuat.z, driftedQuat.w],
    400,
  );
  assert.equal(broken.exceededBreakForce, true);
  assert.equal(broken.locked, false);

  // 2. Hinge 1-DOF clamps seat lean strictly inside [-18°, +28°] and kills off-axis roll/yaw
  const seatAnchor = {
    id: 'test_seat',
    role: 'sit_bone' as const,
    position: [0, 0.45, 0] as [number, number, number],
    rotationEuler: [0, 0, 0] as [number, number, number],
    kinematicConstraint: getDefaultKinematicConstraint('sit_bone'),
  };
  const extremeLean = new THREE.Quaternion().setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(65), 0.3, 0.2));
  const seatRes = solveVrmSocketConstraint(
    seatAnchor,
    [0.05, 0.5, -0.04],
    [extremeLean.x, extremeLean.y, extremeLean.z, extremeLean.w],
  );
  assert.equal(seatRes.locked, true);
  assert.ok(seatRes.clampedAxes.includes('hinge_limit'));
  const seatAngleDeg = THREE.MathUtils.radToDeg(
    new THREE.Quaternion(...seatRes.quaternion).angleTo(new THREE.Quaternion()),
  );
  assert.ok(seatAngleDeg <= 28.5 && seatAngleDeg >= 27.5, `Seat hinge must clamp at +28° (got ${seatAngleDeg.toFixed(2)}°)`);

  // 3. Ball-socket 3-DOF swing-twist clamps cone half-angle <= 55° and twist within [-85°, +85°]
  const rawBall = new THREE.Quaternion()
    .setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(95))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(120)));
  const clamped = clampQuaternionToConeTwist(
    rawBall,
    new THREE.Vector3(0, 1, 0),
    THREE.MathUtils.degToRad(55),
    THREE.MathUtils.degToRad(-85),
    THREE.MathUtils.degToRad(85),
  );
  assert.equal(clamped.clampedSwing, true);
  assert.equal(clamped.clampedTwist, true);

  // 4. Prismatic slide clamps magazine travel along [0, 0.22]m and removes lateral slip
  const magAnchor = {
    id: 'test_mag',
    role: 'mag_grab' as const,
    position: [0, 0.5, 0] as [number, number, number],
    rotationEuler: [0, 0, 0] as [number, number, number],
    kinematicConstraint: getDefaultKinematicConstraint('mag_grab'),
  };
  const magRes = solveVrmSocketConstraint(magAnchor, [0.15, 0.1, 0.12], [0, 0, 0, 1]);
  assert.ok(Math.abs(magRes.position[0]) < 1e-4 && Math.abs(magRes.position[2]) < 1e-4, 'Lateral mag drift must be clamped to 0');
  assert.ok(Math.abs(magRes.position[1] - (0.5 - 0.22)) < 1e-4, `Mag travel must clamp at -0.22m (got ${magRes.position[1]})`);

  // 5. Three.js runtime snap helper moves an attached mesh cleanly onto the socket
  const prop = new THREE.Object3D();
  prop.position.set(1, 2, 3);
  const applied = applyVrmSocketConstraintToObject(prop, pistolGripAnchor);
  assert.equal(applied.locked, true);
  assert.ok(prop.position.distanceTo(new THREE.Vector3(0.2, 0.9, 0.1)) < 1e-4);

  // 6. Universal coverage + GLB export embedding + Sanity Gate validator
  const hubDef = getCustomParametricAsset('hub_upright');
  const enriched = resolveUniversalVrmAnchors(hubDef.presets[0].recipe, null, hubDef.presets[0].recipe.vrmAnchors);
  assert.ok(enriched.every((a) => Boolean(a.kinematicConstraint)), 'Every resolved VRM anchor must carry a kinematicConstraint');
  assert.equal(auditVrmKinematicConstraints(enriched).ok, true);
  assert.equal(
    auditVrmKinematicConstraints([
      {
        ...seatAnchor,
        kinematicConstraint: {
          type: 'hinge_1dof',
          axis: [1, 0, 0],
          hingeLimitsDeg: [40, -10],
          snapToleranceM: 0.1,
          autoLock: true,
        },
      },
    ]).ok,
    false,
    'Inverted hinge limits must fail audit',
  );
  const glb = buildCleanGlbExportGroup(new THREE.Group(), enriched);
  const vrmGrp = glb.getObjectByName('VRM_Anchors')!;
  assert.ok(vrmGrp.children[0].userData.kinematicConstraint, 'Exported VRM_ANCHOR node must embed kinematicConstraint');
});

test('All 120 linked assets in objectRelationships auto-resolve valid complementary 3D PartSockets', () => {
  const allEntries = getAllRelationshipEntries();
  assert.ok(allEntries.length >= 120, `Expected >=120 linked assets, got ${allEntries.length}`);
  const dummyBox = new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 1.0, 0.5));
  for (const entry of allEntries) {
    const recipe = {
      version: '1.0.0' as const,
      name: entry.sourceId,
      seed: 101,
      family: 'custom_asset' as const,
      customAssetId: entry.sourceId,
      presetId: entry.sourceId,
      geometryParams: {},
      constructionTiers: { explodeM: 0, wallThicknessM: 0.02, showInternalFrame: false, hallmarkDeboss: false },
      materialParams: { preset: 'brushed_metal' as const, baseColor: '#999999', accentColor: '#e59a38', roughness: 0.4, metalness: 0.5, clearcoat: 0.2, normalStrength: 0.5, wear: 0.1, emissiveIntensity: 0, patternScale: 2 },
      colliderParams: { strategy: 'obb' as const, paddingM: 0.01, autoGround: true },
      physicsParams: { massKg: 10, friction: 0.5, restitution: 0.2, windStrength: 0, damping: 0.2 },
      audioParams: { profile: 'metal_clang' as const, baseFreqHz: 400, resonance: 0.5, decaySec: 0.3 },
      vrmAnchors: [],
    };
    const sockets = resolvePartSockets(recipe);
    assert.ok(sockets.length > 0, `${entry.sourceId} must resolve >= 1 PartSocket`);
    const audit = auditPartSockets(sockets, dummyBox);
    assert.notEqual(audit.status, 'FAIL', `${entry.sourceId} failed part socket audit: ${audit.detail}`);
  }
});

test('Inspector engineering tidbits compute imperial/metric scale, density, stability, musical note, socket specs & sub-part matching', () => {
  assert.equal(frequencyToMusicalNote(440), 'A4');
  assert.equal(formatMetersAsImperial(1.83), "6'0\"");
  assert.equal(formatMetersAsImperial(0.254), '10.0"');

  const hubDef = getCustomParametricAsset('hub_upright');
  const recipe = hubDef.presets[0].recipe;
  const sim = getAssetSimulationProfile(recipe);
  const tidbits = computeAssetEngineeringTidbits(recipe, sim, {
    overall: 'PASS',
    boundsM: { w: 0.28, h: 0.34, d: 0.24, minY: 0 },
    triangles: 4200,
    drawCalls: 14,
    tightnessRatioPct: 92,
    checks: [],
  });
  assert.ok(tidbits.metricDimsLabel.includes('0.28'));
  assert.ok(tidbits.imperialDimsLabel.includes('"'));
  assert.ok(tidbits.bulkDensityKgM3 > 0);
  assert.ok(tidbits.tipAngleDeg > 0 && tidbits.tipAngleDeg < 90);
  assert.ok(tidbits.groundPressureKpa > 0 && tidbits.groundPressurePsi > 0);
  assert.ok(tidbits.budgetSummary.includes('4,200 tris'));

  const sockets = resolvePartSockets(recipe);
  const flange = sockets.find((s) => s.id === 'hub_wheel_flange')!;
  const specStr = formatPartSocketSpecSummary(flange);
  assert.ok(specStr.includes('6-lug') && specStr.includes('PCD'), `Unexpected flange spec: ${specStr}`);

  const kcStr = formatKinematicConstraintSummary(getDefaultKinematicConstraint('sit_bone'));
  assert.ok(kcStr.includes('Hinge 1-DOF') && kcStr.includes('-18°..28°'));

  const anchors = resolveUniversalVrmAnchors(recipe, null, recipe.vrmAnchors);
  const matched = matchSocketsForSubPart('Forged Wheel Hub Flange', 'hub_flange_spin', sockets, anchors);
  assert.ok(matched.matchedPartSockets.some((s) => s.id === 'hub_wheel_flange'));
});

test('60. Pure deterministic Calculator Engine (arithmetic, scientific trig/log/π, memory, error recovery & keyboard mapping)', () => {
  const pressSeq = (keys: Parameters<typeof stepCalculatorState>[1][]) => {
    let st = createInitialCalculatorState('0');
    for (const k of keys) st = stepCalculatorState(st, k);
    return st;
  };

  // Arithmetic chaining: 12.5 × 4 + 8 = 58
  const arith = pressSeq(['1', '2', '.', '5', '×', '4', '+', '8', '=']);
  assert.equal(arith.display, '58');
  assert.equal(arith.error, false);
  assert.ok(arith.tapeLines.some((l) => l.includes('58')));

  // Scientific: sin(30°) = 0.5, √(81) = 9, 10² = 100
  const sin30 = pressSeq(['3', '0', 'sin']);
  assert.equal(sin30.display, '0.5');
  const sqrt81 = pressSeq(['8', '1', '√']);
  assert.equal(sqrt81.display, '9');
  const sq10 = pressSeq(['1', '0', 'x²']);
  assert.equal(sq10.display, '100');

  // Memory M+, MR, MC
  const mem = pressSeq(['2', '5', 'M+', 'AC', 'MR']);
  assert.equal(mem.display, '25');
  assert.equal(mem.memory, 25);
  const memCleared = stepCalculatorState(mem, 'MC');
  assert.equal(memCleared.memory, 0);

  // Divide by zero produces ERR and cleanly recovers when typing a digit
  const divZero = pressSeq(['9', '÷', '0', '=']);
  assert.equal(divZero.error, true);
  assert.equal(divZero.display, 'ERR');
  const recovered = stepCalculatorState(divZero, '7');
  assert.equal(recovered.error, false);
  assert.equal(recovered.display, '7');

  // Keyboard mapping
  assert.equal(mapKeyboardKeyToCalcKey('*'), '×');
  assert.equal(mapKeyboardKeyToCalcKey('/'), '÷');
  assert.equal(mapKeyboardKeyToCalcKey('Enter'), '=');
  assert.equal(mapKeyboardKeyToCalcKey('Backspace'), 'BKSP');
  assert.equal(mapKeyboardKeyToCalcKey('Escape'), 'AC');
});

test('61. Housekeeping & Cleaning Subsection (6 heroes / 18 presets) + Interactive 3D Calculator build, ground, socket & pass Sanity Gate', () => {
  // Department + Profession wiring
  const hkDept = LIBRARY_DEPARTMENTS.find((d) => d.id === 'housekeeping_cleaning');
  assert.ok(hkDept, 'Missing housekeeping_cleaning department');
  assert.ok(hkDept.categories.includes('Housekeeping & Cleaning'));

  const housekeeper = PROFESSION_PROFILES.find((p) => p.id === 'housekeeper');
  assert.ok(housekeeper, 'Missing housekeeper profession workspace');
  assert.equal(housekeeper.primaryLibraryCategory, 'Housekeeping & Cleaning');

  // Quick-jump finds calculator & housekeeping assets
  const catalog = buildProceduralCatalog([]);
  const calcHits = searchQuickJumpEntries(catalog, 'calculator', 6);
  assert.ok(calcHits.length >= 1 && calcHits[0].defaultRecipe.customAssetId === 'elec_calculator_v1');
  const vacHits = searchQuickJumpEntries(catalog, 'vacuum', 6);
  assert.ok(vacHits.length >= 1 && vacHits[0].defaultRecipe.customAssetId === 'hk_vacuum_cleaner_v1');

  const materials = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x3b82f6, roughness: 0.35 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x2c3340, roughness: 0.45 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd9a441, roughness: 0.25 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };

  // Build & audit every preset of every Housekeeping asset (6 × 3 = 18 presets)
  assert.equal(HOUSEKEEPING_ASSET_IDS.length, 6);
  for (const def of HOUSEKEEPING_CUSTOM_ASSETS) {
    assert.equal(def.category, 'Housekeeping & Cleaning');
    assert.ok(getAssetRelationships(def.id).length >= 1, `Expected relationships for ${def.id}`);
    for (const preset of def.presets) {
      const handle = def.generate(preset.recipe, materials, true);
      handle.update(0.016, 0.5, 0, new THREE.Vector3(0, 0, 0));
      handle.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(handle.root);
      assert.ok(Math.abs(box.min.y) < 0.015, `${preset.id} not grounded at y=0 (min.y=${box.min.y})`);
      assert.ok((handle.vrmAnchors?.length ?? 0) >= 1, `${preset.id} missing VRM anchors`);
      assert.ok((handle.partSockets?.length ?? 0) >= 1, `${preset.id} missing part sockets`);

      const colliders = synthesizeColliders(handle.root, preset.recipe);
      const report = runSanityGateAudit(handle.root, colliders, {
        recipe: preset.recipe,
        vrmAnchors: handle.vrmAnchors,
      });
      assert.notEqual(report.overall, 'FAIL', `${preset.id} failed Sanity Gate: ${JSON.stringify(report.checks)}`);

      const sim = getAssetSimulationProfile(preset.recipe, def.category);
      assert.ok(sim.domainLabel.length > 4);
      const life = getAssetLifespanProfile(preset.recipe, def.category);
      assert.ok(life.items.length >= 2);
      handle.dispose();
    }
  }

  // Verify Push Shop Broom pole is coaxially seated inside its steel collar at rest AND unscrews along its axis!
  const broomDef = HOUSEKEEPING_CUSTOM_ASSETS.find((a) => a.id === 'hk_broom_dustpan_v1')!;
  const pushPreset = broomDef.presets.find((p) => p.id === 'hk_broom_push_shop')!;
  const pushRest = broomDef.generate(pushPreset.recipe, materials, true);
  pushRest.update(0.016, 0, 0, new THREE.Vector3());
  pushRest.root.updateMatrixWorld(true);
  const collarObj = pushRest.root.getObjectByName('acme_threaded_collar')!;
  const brassTipObj = pushRest.root.getObjectByName('acme_brass_thread_tip')!;
  const handleGrp = pushRest.root.getObjectByName('push_broom_unscrewable_handle')!;
  assert.ok(collarObj && brassTipObj && handleGrp, 'Push shop broom missing collar or unscrewable ACME handle');
  const collarWorld = new THREE.Vector3();
  const tipWorld = new THREE.Vector3();
  collarObj.getWorldPosition(collarWorld);
  brassTipObj.getWorldPosition(tipWorld);
  assert.ok(collarWorld.distanceTo(tipWorld) < 0.015, `Push broom handle detached from collar: dist=${collarWorld.distanceTo(tipWorld)}`);

  // Unscrewing moves handle coaxially out of collar and rotates threads
  const unscrewedRecipe = {
    ...pushPreset.recipe,
    geometryParams: { ...pushPreset.recipe.geometryParams, unscrewHandle: 1 },
  };
  const pushUnscrewed = broomDef.generate(unscrewedRecipe, materials, true);
  pushUnscrewed.update(0.016, 0, 0, new THREE.Vector3());
  pushUnscrewed.root.updateMatrixWorld(true);
  const collarU = new THREE.Vector3();
  const tipU = new THREE.Vector3();
  pushUnscrewed.root.getObjectByName('acme_threaded_collar')!.getWorldPosition(collarU);
  pushUnscrewed.root.getObjectByName('acme_brass_thread_tip')!.getWorldPosition(tipU);
  const sep = collarU.distanceTo(tipU);
  assert.ok(sep > 0.10 && sep < 0.18, `Expected unscrewed ACME separation ~0.14m, got ${sep}`);
  assert.ok(pushUnscrewed.root.getObjectByName('push_broom_unscrewable_handle')!.rotation.y > 4, 'Expected coaxial thread rotation on unscrew');
  pushRest.dispose();
  pushUnscrewed.dispose();

  // Build & test all 3 Interactive 3D Calculator archetypes + live 3D key click + keyboard input
  assert.ok(getAssetRelationships('elec_calculator_v1').length >= 2);
  for (const preset of CALCULATOR_CUSTOM_ASSET.presets) {
    const handle = CALCULATOR_CUSTOM_ASSET.generate(preset.recipe, materials, true);
    handle.update(0.016, 0.25, 0, new THREE.Vector3(0, 0, 0));
    handle.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(handle.root);
    assert.ok(Math.abs(box.min.y) < 0.01, `${preset.id} not grounded at y=0 (min.y=${box.min.y})`);
    assert.ok(handle.interactiveBridge, `${preset.id} missing interactiveBridge`);

    // Drive via dispatchAction & keyboard
    handle.interactiveBridge!.dispatchAction('press_key', 'AC');
    handle.interactiveBridge!.handleKeyDown?.('6');
    handle.interactiveBridge!.handleKeyDown?.('*');
    handle.interactiveBridge!.handleKeyDown?.('7');
    handle.interactiveBridge!.handleKeyDown?.('Enter');
    const snap = handle.interactiveBridge!.getState();
    assert.equal(snap.kind, 'calculator');
    if (snap.kind === 'calculator') {
      assert.equal(snap.display, '42');
    }

    // Drive via 3D key mesh raycast hit!
    let key9Mesh: THREE.Object3D | null = null;
    handle.root.traverse((obj) => {
      if (obj.name === 'calc_key_9') key9Mesh = obj;
    });
    assert.ok(key9Mesh, `${preset.id} missing clickable 3D mesh calc_key_9`);
    const hitRes = handle.interactiveBridge!.handlePointerHit?.({
      distance: 0.5,
      point: new THREE.Vector3(),
      object: key9Mesh!,
    } as THREE.Intersection);
    assert.equal(hitRes?.handled, true);
    const afterHit = handle.interactiveBridge!.getState();
    if (afterHit.kind === 'calculator') {
      assert.equal(afterHit.display, '9');
    }

    const colliders = synthesizeColliders(handle.root, preset.recipe);
    const report = runSanityGateAudit(handle.root, colliders, {
      recipe: preset.recipe,
      vrmAnchors: handle.vrmAnchors,
    });
    assert.notEqual(report.overall, 'FAIL', `${preset.id} failed Sanity Gate`);
    handle.dispose();
  }
  materials.primary.dispose();
  materials.secondary.dispose();
  materials.accent.dispose();
  materials.glass.dispose();
  materials.emissive.dispose();
});

test('62. Universal Patent & Standards Reference Database (100% coverage), Thermal Validity & ELYSIUM Patent+Simulation Export', () => {
  const auditEntries: Array<{
    recipe: ReturnType<typeof getDefaultCustomAssetRecipe>;
    simProfile: ReturnType<typeof getAssetSimulationProfile>;
    categoryHint?: string;
  }> = [];

  // 1. Validate 100% of custom procedural assets
  for (const def of CUSTOM_PARAMETRIC_ASSETS) {
    const rec = getDefaultCustomAssetRecipe(def.id);
    const sim = getAssetSimulationProfile(rec, def.category);
    const pat = getAssetPatentReference(rec, sim, def.category);

    assert.ok(pat.primaryPatentId.length >= 4, `${def.id} missing primaryPatentId`);
    assert.ok(pat.filingYear >= 1100 && pat.filingYear <= 2030, `${def.id} invalid filingYear`);
    assert.ok(pat.assigneeOrInventor.length >= 4, `${def.id} missing assigneeOrInventor`);
    assert.ok(pat.patentTitle.length >= 10, `${def.id} missing patentTitle`);
    assert.ok(pat.engineeringStandard.length >= 4, `${def.id} missing engineeringStandard`);
    assert.ok(pat.fidelityScorePct >= 80 && pat.fidelityScorePct <= 99, `${def.id} out-of-range fidelityScorePct`);
    assert.ok(pat.patentClaimsMatched.length >= 2, `${def.id} needs >=2 matched patent claims`);
    assert.ok(pat.proceduralSimplifications.length >= 1, `${def.id} needs >=1 simplification`);
    assert.ok(pat.simulationAnchors.length >= 3, `${def.id} needs >=3 patent-vs-sim anchors`);

    // Zero thermal inversions across all non-food mechanical/aerospace/electrical/livestock assets
    const isPerishableFood =
      sim.thermal.flammability === 'spoilage_sensitive' &&
      (def.id.startsWith('food_') || def.id.startsWith('holiday_'));
    if (!isPerishableFood) {
      assert.ok(
        sim.thermal.activeOperatingTempC < sim.thermal.damageOrSpoilTempC,
        `${def.id} thermal inversion: op=${sim.thermal.activeOperatingTempC}C >= dmg=${sim.thermal.damageOrSpoilTempC}C`,
      );
    }

    auditEntries.push({ recipe: rec, simProfile: sim, categoryHint: def.category });
  }

  // 2. Validate all 6 built-in studio families
  for (const fam of FAMILY_DEFINITIONS) {
    if (fam.id === 'custom_asset') continue;
    const rec = getDefaultRecipe(fam.id);
    const sim = getAssetSimulationProfile(rec);
    const pat = getAssetPatentReference(rec, sim);
    assert.ok(pat.primaryPatentId.length >= 4 && pat.simulationAnchors.length >= 3, `Family ${fam.id} invalid patent ref`);
    auditEntries.push({ recipe: rec, simProfile: sim });
  }

  const summary = auditProceduralPatentCoverage(auditEntries);
  assert.ok(summary.totalChecked >= 290, `Expected >=290 assets audited, got ${summary.totalChecked}`);
  assert.ok(summary.utilityPatentCount >= 90, `Expected >=90 utility patents, got ${summary.utilityPatentCount}`);
  assert.ok(summary.averageFidelityPct >= 90, `Expected >=90% average fidelity, got ${summary.averageFidelityPct}%`);
  assert.ok(
    summary.verifiedAnchorCount / Math.max(1, summary.totalAnchorCount) >= 0.9,
    `Expected >=90% verified patent-vs-sim anchors, got ${summary.verifiedAnchorCount}/${summary.totalAnchorCount}`,
  );

  // 3. Verify archetype-aware patent & simulation differentiation
  const vacBase = getDefaultCustomAssetRecipe('hk_vacuum_cleaner_v1');
  const vacUprightSim = getAssetSimulationProfile({ ...vacBase, geometryParams: { ...vacBase.geometryParams, archetype: 0 } }, 'Housekeeping & Cleaning');
  const vacStickSim = getAssetSimulationProfile({ ...vacBase, geometryParams: { ...vacBase.geometryParams, archetype: 1 } }, 'Housekeeping & Cleaning');
  const vacRobotSim = getAssetSimulationProfile({ ...vacBase, geometryParams: { ...vacBase.geometryParams, archetype: 2 } }, 'Housekeeping & Cleaning');
  assert.equal(vacUprightSim.energy.activePeakWatts, 1400);
  assert.equal(vacStickSim.energy.activePeakWatts, 420);
  assert.equal(vacRobotSim.energy.activePeakWatts, 55);
  assert.ok(getAssetPatentReference({ ...vacBase, geometryParams: { ...vacBase.geometryParams, archetype: 0 } }, vacUprightSim).primaryPatentId.includes('US4571800A'));
  assert.ok(getAssetPatentReference({ ...vacBase, geometryParams: { ...vacBase.geometryParams, archetype: 1 } }, vacStickSim).primaryPatentId.includes('US8458852B2'));
  assert.ok(getAssetPatentReference({ ...vacBase, geometryParams: { ...vacBase.geometryParams, archetype: 2 } }, vacRobotSim).primaryPatentId.includes('US6883201B2'));

  const pushBroomRec = {
    ...getDefaultCustomAssetRecipe('hk_broom_dustpan_v1'),
    geometryParams: { ...getDefaultCustomAssetRecipe('hk_broom_dustpan_v1').geometryParams, archetype: 1 },
  };
  const pushBroomPat = getAssetPatentReference(pushBroomRec, getAssetSimulationProfile(pushBroomRec, 'Housekeeping & Cleaning'), 'Housekeeping & Cleaning');
  assert.ok(pushBroomPat.primaryPatentId.includes('US1754217A'));
  assert.ok(pushBroomPat.engineeringStandard.includes('ACME'));

  // Tractor vs Excavator distinct real-world masses (not identical 14,500 kg fallback)
  const tractorSim = getAssetSimulationProfile(getDefaultCustomAssetRecipe('tractor_complete_v8'), 'Heavy Equipment');
  const excavatorSim = getAssetSimulationProfile(getDefaultCustomAssetRecipe('excavator_complete_v8'), 'Heavy Equipment');
  assert.equal(tractorSim.structural.realWorldMassKg, 4850);
  assert.ok(excavatorSim.structural.realWorldMassKg >= 18000);

  // 4. Verify ELYSIUM export package embeds BOTH simulationData AND patentReference
  const calcRec = getDefaultCustomAssetRecipe('elec_calculator_v1');
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x38414e }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0xd9dce2 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xe59a38 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };
  const calcGen = getCustomParametricAsset('elec_calculator_v1').generate(calcRec, dummyMats, false);
  const expRoot = new THREE.Group();
  expRoot.add(calcGen.root);
  const off = groundAssetRootWithOffset(expRoot, 0);
  const col = synthesizeColliders(expRoot, calcRec);
  const anchors = offsetVrmAnchors(calcGen.vrmAnchors ?? calcRec.vrmAnchors, off);
  const sanity = runSanityGateAudit(expRoot, col, { recipe: calcRec, vrmAnchors: anchors });
  const pkg = buildElysiumMultiLodExportPackage(expRoot, calcRec, col, sanity, anchors, 'elec_calculator_v1', 'Electronics & PCBs');

  assert.ok(pkg.manifest.simulationData, 'ELYSIUM manifest must include simulationData');
  assert.ok(pkg.manifest.patentReference, 'ELYSIUM manifest must include patentReference');
  assert.ok(pkg.manifest.patentReference.primaryPatentId.includes('US3819921A'));
  const extras = pkg.exportRoot.userData?.elysium as {
    patentReference?: { primaryPatentId?: string; simulationAnchors?: unknown[] };
    simulationData?: { domainLabel?: string };
  };
  assert.ok(extras?.simulationData?.domainLabel, 'GLB userData.elysium must embed simulationData');
  assert.equal(extras?.patentReference?.primaryPatentId, pkg.manifest.patentReference.primaryPatentId);
  assert.ok((extras?.patentReference?.simulationAnchors?.length ?? 0) >= 3);

  calcGen.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('63. Live Multi-Asset 3D Socket Assembly, Coaxial Explode, Live 3D Sim Material FX & Robot Assembly Manifest', () => {
  // 1. Compatible 3D mate discovery across real multi-part ecosystems
  const testPairs: Array<[string, string]> = [
    ['hub_upright', 'tire_wheel'],
    ['fish_rod_pole_v1', 'fish_reel_unit_v1'],
    ['appliance_toaster_v1', 'food_bread_slice'],
    ['elec_service_panel_200a_v1', 'elec_circuit_breaker_v1'],
  ];

  for (const [hostId, expectedChildId] of testPairs) {
    const hostRec = getDefaultCustomAssetRecipe(hostId);
    const hostSockets = resolvePartSockets(hostRec);
    const mates = findCompatibleMatesForAsset(hostRec, hostSockets);
    const match = mates.find((m) => m.targetId === expectedChildId);
    assert.ok(
      match,
      `Expected ${hostId} to discover compatible 3D mate ${expectedChildId} (got: ${mates.map((m) => m.targetId).join(', ')})`,
    );
    assert.ok(match.hostSocketId.length > 0 && match.childSocketId.length > 0);
  }

  // 2. Exact socket snap (explodeM=0) and coaxial separation along hostSocket.axis (explodeM=0.25)
  const hubRec = getDefaultCustomAssetRecipe('hub_upright');
  const tireRec = getDefaultCustomAssetRecipe('tire_wheel');
  const hubSockets = resolvePartSockets(hubRec);
  const tireSockets = resolvePartSockets(tireRec);
  const hubFlange = hubSockets.find((s) => s.socketId === 'wheel_hub_lug_pattern') ?? hubSockets[0];
  const tireFace = tireSockets.find((s) => s.socketId === 'wheel_hub_lug_pattern') ?? tireSockets[0];
  assert.ok(hubFlange && tireFace, 'Hub and Tire must expose mating sockets');

  const mated = computeAttachedChildTransform(hubFlange, tireFace, 0);
  assert.equal(mated.compatible, true, 'Hub & Tire sockets must report compatible');
  assert.ok(mated.distanceErrorM < 0.001, `Socket snap gap must be < 1mm, got ${mated.distanceErrorM}m`);
  assert.equal(mated.separationM, 0);

  const exploded = computeAttachedChildTransform(hubFlange, tireFace, 0.25);
  assert.ok(exploded.separationM > 0.1, `Expected positive coaxial separation, got ${exploded.separationM}`);
  const disp = new THREE.Vector3(
    exploded.position[0] - mated.position[0],
    exploded.position[1] - mated.position[1],
    exploded.position[2] - mated.position[2],
  );
  const axisVec = new THREE.Vector3(...mated.axis).normalize();
  assert.ok(
    Math.abs(disp.length() - exploded.separationM) < 0.002,
    `Coaxial displacement magnitude ${disp.length()} must equal separationM ${exploded.separationM}`,
  );
  assert.ok(
    disp.clone().normalize().dot(axisVec) > 0.999,
    'Exploded child must separate strictly along +hostSocket.axis',
  );

  // 3. Live 3D Simulation Material FX solver across Fresh, Aged, Hot Stress, Frost, Spoilage & Disabled
  const engineRec = getDefaultCustomAssetRecipe('crate_engine');
  const engineSim = getAssetSimulationProfile(engineRec, 'Automotive & Off-Road');
  const engineLife = getAssetLifespanProfile(engineRec, 'Automotive & Off-Road');

  const freshInputs = { ageProgress01: 0, ambientTempC: 22, usage: 'normal' as const };
  const freshReadout = simulateAssetConditions(engineSim, engineLife, freshInputs);
  const fxFresh = computeSimVisualEffects(engineSim, freshReadout, freshInputs, true);
  assert.equal(fxFresh.wearBlend01, 0);
  assert.equal(fxFresh.frostIntensity01, 0);

  const agedInputs = { ageProgress01: 0.8, ambientTempC: 24, usage: 'normal' as const };
  const agedReadout = simulateAssetConditions(engineSim, engineLife, agedInputs);
  const fxAged = computeSimVisualEffects(engineSim, agedReadout, agedInputs, true);
  assert.ok(fxAged.wearBlend01 > 0.4, `Expected strong aging patina, got ${fxAged.wearBlend01}`);
  assert.ok(fxAged.roughnessDelta > 0.2, `Expected aged roughness increase, got ${fxAged.roughnessDelta}`);

  const hotInputs = { ageProgress01: 0.35, ambientTempC: 48, usage: 'heavy' as const };
  const hotReadout = simulateAssetConditions(engineSim, engineLife, hotInputs);
  const fxHot = computeSimVisualEffects(engineSim, hotReadout, hotInputs, true);
  assert.ok(fxHot.heatGlowIntensity >= 0.25, `Expected thermal glow under heavy hot load, got ${fxHot.heatGlowIntensity}`);
  assert.equal(fxHot.badgeTone, 'hot');

  const frostInputs = { ageProgress01: 0.1, ambientTempC: -18, usage: 'idle' as const };
  const frostReadout = simulateAssetConditions(engineSim, engineLife, frostInputs);
  const fxFrost = computeSimVisualEffects(engineSim, frostReadout, frostInputs, true);
  assert.ok(fxFrost.frostIntensity01 >= 0.3, `Expected frost sheen at -18C, got ${fxFrost.frostIntensity01}`);
  assert.equal(fxFrost.badgeTone, 'cold');

  const fxDisabled = computeSimVisualEffects(engineSim, hotReadout, hotInputs, false);
  assert.equal(fxDisabled.enabled, false);
  assert.equal(fxDisabled.heatGlowIntensity, 0);
  assert.equal(fxDisabled.wearBlend01, 0);

  // Perishable food uses organic spoilage blend instead of metallic heat glow
  const breadRec = getDefaultCustomAssetRecipe('food_bread_slice');
  const breadSim = getAssetSimulationProfile(breadRec, 'Food & Culinary');
  const breadLife = getAssetLifespanProfile(breadRec, 'Food & Culinary');
  const spoilInputs = { ageProgress01: 0.85, ambientTempC: 30, usage: 'normal' as const };
  const spoilReadout = simulateAssetConditions(breadSim, breadLife, spoilInputs);
  const fxSpoil = computeSimVisualEffects(breadSim, spoilReadout, spoilInputs, true);
  assert.ok(fxSpoil.spoilageBlend01 > 0.5, `Expected organic spoilage blend on bread, got ${fxSpoil.spoilageBlend01}`);
  assert.equal(fxSpoil.heatGlowIntensity, 0, 'Perishable bread should not glow like hot steel');
  assert.equal(fxSpoil.badgeTone, 'spoil');

  // 4. Deterministic Machine/Robot Assembly Manifest + ELYSIUM export embedding
  const attachedChild: AttachedAssemblyChild = {
    attachmentId: `${hubFlange.id}__tire_wheel`,
    childAssetId: 'tire_wheel',
    childLabel: 'Tire & Wheel',
    hostSocketId: hubFlange.id,
    hostSocketName: hubFlange.label ?? hubFlange.id,
    childSocketId: tireFace.id,
    childSocketName: tireFace.label ?? tireFace.id,
    socketTypeId: hubFlange.socketId,
    protocol: hubFlange.protocol ?? '6-Lug Bolt Circle',
    seed: tireRec.seed,
    positionM: mated.position,
    quaternion: mated.quaternion,
    axis: mated.axis,
    distanceErrorM: mated.distanceErrorM,
    compatible: mated.compatible,
    summary: 'Bolts wheel directly onto hub flange',
  };

  const hubSim = getAssetSimulationProfile(hubRec, 'Automotive & Off-Road');
  const hubPat = getAssetPatentReference(hubRec, hubSim, 'Automotive & Off-Road');
  const robotSpec = buildMachineAssemblyManifest(
    hubRec,
    hubSockets,
    hubRec.vrmAnchors,
    [attachedChild],
    hubSim,
    hubPat,
  );
  assert.equal(robotSpec.schema, 'MERAKI_ROBOT_ASSEMBLY_v1.0');
  assert.equal(robotSpec.units, 'meters_y_up');
  assert.equal(robotSpec.attachments.length, 1);
  assert.equal(robotSpec.attachments[0].childAssetId, 'tire_wheel');
  assert.ok(robotSpec.patentBenchmark.primaryPatentId.length >= 4);

  // Verify ELYSIUM export embeds attachedAssemblies in both manifest and glTF extras
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x6b7280 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x374151 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xe59a38 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x101824 }),
    maps: {} as never,
    dispose: () => {},
  };
  const hubGen = getCustomParametricAsset('hub_upright').generate(hubRec, dummyMats, false);
  const expRoot = new THREE.Group();
  expRoot.add(hubGen.root);
  const off = groundAssetRootWithOffset(expRoot, 0);
  const col = synthesizeColliders(expRoot, hubRec);
  const anchors = offsetVrmAnchors(hubGen.vrmAnchors ?? hubRec.vrmAnchors, off);
  const sanity = runSanityGateAudit(expRoot, col, { recipe: hubRec, vrmAnchors: anchors });
  const pkg = buildElysiumMultiLodExportPackage(
    expRoot,
    hubRec,
    col,
    sanity,
    anchors,
    'hub_upright',
    'Automotive & Off-Road',
    [attachedChild],
  );
  assert.equal(pkg.manifest.attachedAssemblies?.length, 1);
  assert.equal(pkg.manifest.attachedAssemblies?.[0].childAssetId, 'tire_wheel');
  const extras = pkg.exportRoot.userData?.elysium as {
    attachedAssemblies?: AttachedAssemblyChild[];
  };
  assert.equal(extras?.attachedAssemblies?.length, 1);
  assert.equal(extras?.attachedAssemblies?.[0].hostSocketId, hubFlange.id);

  hubGen.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('64. Walk-In Sailboat Companionway & Furnished Cabin Interior + Multi-Elevation VRM Walk & Stair Solver', () => {
  const sailRec = getDefaultCustomAssetRecipe('boat_sailboat_v1');
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial(),
    secondary: new THREE.MeshPhysicalMaterial(),
    accent: new THREE.MeshPhysicalMaterial(),
    glass: new THREE.MeshPhysicalMaterial(),
    emissive: new THREE.MeshStandardMaterial(),
    dispose: () => {},
  } as unknown as Parameters<typeof generateAssetForRecipe>[1];
  const sailGen = generateAssetForRecipe(sailRec, dummyMats, true);
  const root = new THREE.Group();
  root.add(sailGen.root);
  const off = groundAssetRootWithOffset(root);

  const rawZones = sailGen.root.userData?.walkableZones as WalkableZone[] | undefined;
  assert.ok(Array.isArray(rawZones) && rawZones.length >= 4, 'Sailboat must expose cockpit, companionway stairs, cabin sole & foredeck walkable zones');
  const zones = offsetWalkableZones(rawZones, off);

  // 1. Primary boarding spawn places VRM right in the cockpit facing forward (+Z) into the open companionway
  const spawn = getPrimaryWalkSpawn(zones);
  assert.ok(spawn, 'Sailboat must expose primary boarding spawn');
  assert.ok(spawn.position[1] > 1.0, `Cockpit boarding spawn must be elevated above keel (got y=${spawn.position[1]})`);

  // 2. Sampling from cockpit -> mid companionway ladder -> below-deck cabin sole descends smoothly
  const cockpitSample = sampleWalkableFloor(0, spawn.position[2], zones, 0);
  assert.equal(cockpitSample.zoneId, 'cockpit_sole');
  assert.equal(cockpitSample.isInterior, false);

  const stairZone = zones.find((z) => z.id === 'companionway_stairs');
  assert.ok(stairZone, 'Companionway stair zone must exist');
  const midStairZ = (stairZone.minZ + stairZone.maxZ) * 0.5;
  const midStairSample = sampleWalkableFloor(0, midStairZ, zones, 0);
  assert.equal(midStairSample.zoneId, 'companionway_stairs');
  assert.equal(midStairSample.isInterior, true);

  const cabinZone = zones.find((z) => z.id === 'cabin_interior_sole');
  assert.ok(cabinZone, 'Cabin interior sole zone must exist');
  const cabinMidZ = (cabinZone.minZ + cabinZone.maxZ) * 0.5;
  const cabinSample = sampleWalkableFloor(0, cabinMidZ, zones, 0);
  assert.equal(cabinSample.zoneId, 'cabin_interior_sole');
  assert.equal(cabinSample.isInterior, true);
  assert.ok(
    cockpitSample.floorY > midStairSample.floorY && midStairSample.floorY > cabinSample.floorY,
    `Floor must descend smoothly from cockpit (${cockpitSample.floorY}) -> stairs (${midStairSample.floorY}) -> cabin (${cabinSample.floorY})`,
  );
  assert.ok(
    cabinSample.ceilingY !== null && cabinSample.eyeY < cabinSample.ceilingY,
    'Headroom ducking must keep VRM camera eyes cleanly below enclosed cabin deckhead',
  );

  // 3. VRM walk-in cabin floor anchor plants avatar feet right on the elevated cabin floor + stride animates cleanly
  const anchors = offsetVrmAnchors(sailGen.vrmAnchors ?? [], off);
  const cabinAnchor = anchors.find((a) => a.id === 'anchor_sailboat_cabin_floor');
  assert.ok(cabinAnchor, 'Sailboat must expose clickable Walk Inside Cabin Floor VRM anchor');
  const avatar = buildVrmScaleAvatar();
  const pose = poseVrmScaleAvatar(avatar, cabinAnchor, anchors);
  assert.equal(pose.posture, 'standing');
  assert.ok(Math.abs(avatar.position.y - cabinAnchor.position[1]) < 0.01, 'VRM feet must plant directly on elevated cabin floor');

  animateVrmWalkStride(avatar, Math.PI * 0.5, 1, cabinSample.crouch01);
  const pelvis = avatar.getObjectByName('VrmPelvisGroup');
  assert.ok(pelvis && Number.isFinite(pelvis.position.y), 'Walking stride & crouch must produce finite pelvis Y');

  // 4. Full 7-point Sanity Gate PASS on upgraded walk-in sailboat
  const col = synthesizeColliders(root, sailRec);
  const audit = runSanityGateAudit(root, col, {
    recipe: sailRec,
    vrmAnchors: anchors,
    partSockets: sailGen.partSockets,
  });
  assert.equal(audit.overall, 'PASS', `Walk-in sailboat must pass Sanity Gate (got ${audit.overall}: ${JSON.stringify(audit.checks)})`);

  sailGen.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('65. Chamfer Geometry Toolkit, Crowned Yacht Roof Camber, and Chamfered Builders Sanity Gate PASS', () => {
  // 1. Chamfered box, cylinder, rounded plate, and crowned yacht roof all produce finite unit normals
  const cBox = createChamferedBoxGeometry(0.4, 0.2, 0.3, 0.02, 1);
  const cCyl = createChamferedCylinderGeometry(0.12, 0.14, 0.25, 16, 0.015);
  const rPlate = createRoundedPlateGeometry(0.5, 0.04, 0.3, 0.04, 0.008);
  const roof = createCrownedYachtRoofGeometry(1.4, -1.0, 1.0, 0.055, 0.085, 0.032, {
    halfW: 0.38,
    zEnd: -0.38,
  });

  for (const [label, geo] of [
    ['chamferedBox', cBox],
    ['chamferedCylinder', cCyl],
    ['roundedPlate', rPlate],
    ['crownedYachtRoof', roof],
  ] as const) {
    const pos = geo.getAttribute('position');
    const nrm = geo.getAttribute('normal');
    assert.ok(pos && pos.count >= 24, `${label} must emit valid vertices`);
    assert.ok(nrm && nrm.count === pos.count, `${label} must have matching normals`);
    for (let i = 0; i < nrm.count; i++) {
      const len = Math.hypot(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
      assert.ok(Number.isFinite(len) && Math.abs(len - 1) < 1e-2, `${label} normal #${i} must be unit-length (got ${len})`);
    }
  }

  // Verify roof crown camber: centerline vertices sit higher than outboard eave edges
  const rPos = roof.getAttribute('position');
  let maxCenterY = -Infinity;
  let maxEaveY = -Infinity;
  for (let i = 0; i < rPos.count; i++) {
    const x = Math.abs(rPos.getX(i));
    const y = rPos.getY(i);
    if (x < 0.08) maxCenterY = Math.max(maxCenterY, y);
    if (x > 0.65) maxEaveY = Math.max(maxEaveY, y);
  }
  assert.ok(
    maxCenterY - maxEaveY > 0.06,
    `Crowned yacht roof centerline (${maxCenterY.toFixed(3)}) must arch cleanly above rolled eaves (${maxEaveY.toFixed(3)})`,
  );

  // Tiny boxes fall back safely without NaN
  const tinyBox = createChamferedBoxGeometry(0.001, 0.001, 0.001);
  assert.ok(tinyBox.getAttribute('position').count >= 24);
  tinyBox.dispose();
  cBox.dispose();
  cCyl.dispose();
  rPlate.dispose();
  roof.dispose();

  // 2. All chamfer-upgraded flagship builders pass Sanity Gate cleanly within draw-call & triangle budgets
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial(),
    secondary: new THREE.MeshPhysicalMaterial(),
    accent: new THREE.MeshPhysicalMaterial(),
    glass: new THREE.MeshPhysicalMaterial(),
    emissive: new THREE.MeshStandardMaterial(),
    dispose: () => {},
  } as unknown as Parameters<typeof generateAssetForRecipe>[1];

  for (const id of [
    'boat_sailboat_v1',
    'wpn_scar_tactical',
    'pc_desktop_tower_v1',
    'crate_engine',
    'excavator_boom_bucket',
  ] as const) {
    const rec = getDefaultCustomAssetRecipe(id);
    const gen = generateAssetForRecipe(rec, dummyMats, true);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, rec);
    const audit = runSanityGateAudit(wrap, col, {
      recipe: rec,
      vrmAnchors: offsetVrmAnchors(gen.vrmAnchors ?? rec.vrmAnchors, off),
      partSockets: gen.partSockets,
    });
    assert.equal(
      audit.overall,
      'PASS',
      `${id} failed Sanity Gate after chamfer pass: ${JSON.stringify(audit.checks.filter((c) => c.status !== 'PASS'))}`,
    );
    gen.dispose();
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('66. Medical & Healthcare Equipment Suite (11 heroes / 36 presets incl. Bed Controls/Remote & da Vinci Surgical Robot) pass Sanity Gate, sockets, patents & sim data', () => {
  assert.equal(MEDICAL_ASSET_IDS.length, 11);
  assert.equal(MEDICAL_CUSTOM_ASSETS.length, 11);

  const medDept = LIBRARY_DEPARTMENTS.find((d) => d.id === 'medical_healthcare');
  assert.ok(medDept, 'Missing medical_healthcare department');
  assert.ok(medDept.categories.includes('Medical & Healthcare'));

  const doctorProf = getProfessionProfile('doctor');
  assert.equal(doctorProf.id, 'doctor');
  assert.equal(doctorProf.primaryLibraryCategory, 'Medical & Healthcare');
  assert.equal(doctorProf.featuredAssets.length, 12);
  assert.ok(
    doctorProf.featuredAssets.some((f) => f.assetId === 'med_davinci_robot_v1'),
    'Doctor & Clinic studio must feature med_davinci_robot_v1',
  );

  const catalog = buildProceduralCatalog([]);
  for (const term of ['stethoscope', 'wheelchair', 'syringe', 'snellen', 'xray', 'otoscope', 'dentist', 'davinci']) {
    const hits = searchQuickJumpEntries(catalog, term, 5);
    assert.ok(hits.length >= 1, `Quick-jump search failed to find medical term "${term}"`);
  }

  // Verify symmetric Hospital Bed <-> da Vinci OR Table Dock relationship
  const bedRels = getAssetRelationships('med_hospital_bed_v1');
  const dvRels = getAssetRelationships('med_davinci_robot_v1');
  assert.ok(
    bedRels.some((r) => r.targetId === 'med_davinci_robot_v1' && r.socketId === 'med_davinci_or_table_dock'),
    'Hospital Bed must link to da Vinci Surgical Robot via med_davinci_or_table_dock',
  );
  assert.ok(
    dvRels.some((r) => r.targetId === 'med_hospital_bed_v1' && r.socketId === 'med_davinci_or_table_dock'),
    'da Vinci Surgical Robot must link back to Hospital Bed via med_davinci_or_table_dock',
  );

  const dummyMats = {
    primary: new THREE.MeshStandardMaterial(),
    secondary: new THREE.MeshStandardMaterial(),
    accent: new THREE.MeshStandardMaterial(),
    glass: new THREE.MeshStandardMaterial(),
    emissive: new THREE.MeshStandardMaterial(),
    dispose: () => {},
  } as unknown as Parameters<typeof generateAssetForRecipe>[1];

  let totalPresets = 0;
  let verifiedBedControlsAndRemote = false;
  for (const def of MEDICAL_CUSTOM_ASSETS) {
    assert.equal(def.category, 'Medical & Healthcare');
    assert.ok(getAssetRelationships(def.id).length >= 1, `${def.id} must have symmetric clinical relationships`);
    for (const preset of def.presets) {
      totalPresets++;
      const rec = preset.recipe;
      const gen = generateAssetForRecipe(rec, dummyMats, true);
      if (def.id === 'med_hospital_bed_v1' && preset.id === 'med_hospital_bed_elevated') {
        const names = new Set<string>();
        gen.root.traverse((o) => {
          if (o.name) names.add(o.name);
        });
        assert.ok(names.has('bed_patient_remote_handset'), 'Hospital Bed must include tethered patient remote handset');
        assert.ok(names.has('bed_footboard_nurse_panel'), 'Hospital Bed must include footboard nurse control panel');
        assert.ok(names.has('bed_side_rail_control_starboard'), 'Hospital Bed must include side-rail nurse control pod');
        verifiedBedControlsAndRemote = true;
      }
      if (def.id === 'med_wheelchair_v1' && preset.id === 'med_wheelchair_elevated_leg') {
        const names = new Set<string>();
        let rightLegPivotX = 0;
        let leftLegPivotX = 0;
        gen.root.traverse((o) => {
          if (o.name) names.add(o.name);
          if (o.name === 'wheelchair_elevating_legrest_R') rightLegPivotX = o.rotation.x;
          if (o.name === 'wheelchair_elevating_legrest_L') leftLegPivotX = o.rotation.x;
        });
        assert.ok(names.has('wheelchair_front_rigging_L') && names.has('wheelchair_front_rigging_R'), 'Wheelchair must include swing-away front rigging');
        assert.ok(names.has('wheelchair_legrest_pad_L') && names.has('wheelchair_legrest_pad_R'), 'Wheelchair must include padded calf legrests');
        assert.ok(names.has('wheelchair_footrest_L') && names.has('wheelchair_footrest_R'), 'Wheelchair must include flip-up footrests');
        assert.ok(names.has('wheelchair_metal_skirts'), 'Wheelchair must include brushed metal clothing skirts');
        assert.ok(names.has('wheelchair_brakes'), 'Wheelchair must include push-to-lock wheel brakes');
        assert.ok(rightLegPivotX < leftLegPivotX - 0.5, 'Right elevated legrest must pivot significantly higher than left lowered legrest');
      }
      const wrap = new THREE.Group();
      wrap.add(gen.root);
      const off = groundAssetRootWithOffset(wrap, 0);
      const col = synthesizeColliders(wrap, rec);
      const audit = runSanityGateAudit(wrap, col, {
        recipe: rec,
        vrmAnchors: offsetVrmAnchors(gen.vrmAnchors ?? rec.vrmAnchors, off),
        partSockets: gen.partSockets,
      });
      assert.equal(
        audit.overall,
        'PASS',
        `Medical preset ${def.id}/${preset.id} failed Sanity Gate: ${JSON.stringify(audit.checks.filter((c) => c.status !== 'PASS'))}`,
      );
      gen.update(0.016, 1.25, 0, new THREE.Vector3());
      const sim = getAssetSimulationProfile(rec, def.category);
      assert.ok(sim.domainLabel.length >= 6, `${preset.id} missing clinical simulation profile`);
      const pat = getAssetPatentReference(rec, sim, def.category);
      assert.ok(pat.primaryPatentId.length >= 4, `${preset.id} missing medical patent reference`);
      const life = getAssetLifespanProfile(rec, def.category);
      assert.ok(life.items.length >= 2, `${preset.id} missing clinical lifespan schedule`);
      gen.dispose();
    }
  }
  assert.ok(verifiedBedControlsAndRemote, 'Must verify hospital bed nurse controls and patient remote handset');
  assert.ok(totalPresets >= 36, `Expected >= 36 medical presets covering all 25 Kuraplan items + da Vinci robot, got ${totalPresets}`);

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('67. Universal Quick Tricks across 100% of catalog items + upright aft-gunwale boat_rod_holder snap on Sailboat & Fishing Skiff (stand hidden, zero mast float)', () => {
  // 1. Verify 100% Quick Tricks coverage across every custom parametric asset + base procedural families
  for (const def of CUSTOM_PARAMETRIC_ASSETS) {
    const rec = getDefaultCustomAssetRecipe(def.id);
    const tricks = getAssetQuickTricks(rec, def.category);
    assert.ok(tricks.length >= 2, `${def.id} (${def.category}) must expose >= 2 Quick Tricks`);
    for (const t of tricks) {
      assert.ok(t.title.trim().length >= 8, `${def.id} trick missing title`);
      assert.ok(t.tip.trim().length >= 16, `${def.id} trick missing tip`);
      assert.ok(t.whyItWorks.trim().length >= 16, `${def.id} trick missing whyItWorks`);
    }
  }
  for (const fam of FAMILY_DEFINITIONS) {
    for (const preset of fam.presets) {
      const tricks = getAssetQuickTricks(preset.recipe);
      assert.ok(tricks.length >= 2, `Base family ${fam.id}/${preset.id} must expose >= 2 Quick Tricks`);
    }
  }

  // Wheelchair #1 trick must explicitly teach going backwards over bumps/curbs/thresholds
  const wcRecipe = getDefaultCustomAssetRecipe('med_wheelchair_v1');
  const wcTricks = getAssetQuickTricks(wcRecipe, 'Medical & Healthcare');
  assert.ok(
    wcTricks.some((t) => /backward/i.test(t.title) && /(bump|curb|threshold)/i.test(t.title + ' ' + t.tip)),
    'Wheelchair Quick Tricks must include going backwards over bumps/curbs/thresholds',
  );

  // MachineAssemblyManifest embeds quickTricks for robotics & ELYSIUM consumers
  const wcSim = getAssetSimulationProfile(wcRecipe, 'Medical & Healthcare');
  const wcPat = getAssetPatentReference(wcRecipe, wcSim, 'Medical & Healthcare');
  const manifest = buildMachineAssemblyManifest(wcRecipe, [], [], [], wcSim, wcPat, 'Medical & Healthcare');
  assert.ok(manifest.quickTricks.length >= 3, 'Robot assembly manifest must embed quickTricks');

  // 2. Verify Fishing Rod snaps cleanly into gunwale rod holders on BOTH Sailboat & Fishing Skiff
  const dummyMats = {
    primary: new THREE.MeshStandardMaterial(),
    secondary: new THREE.MeshStandardMaterial(),
    accent: new THREE.MeshStandardMaterial(),
    glass: new THREE.MeshStandardMaterial(),
    emissive: new THREE.MeshStandardMaterial(),
    dispose: () => {},
  } as unknown as Parameters<typeof generateAssetForRecipe>[1];

  // Standalone rod includes RodDisplayStand; mounted rod (hideDisplayStand=1) omits RodDisplayStand
  const standaloneRodRec = getDefaultCustomAssetRecipe('fish_rod_pole_v1');
  const standaloneRodGen = generateAssetForRecipe(standaloneRodRec, dummyMats, true);
  let hasStandStandalone = false;
  standaloneRodGen.root.traverse((o) => {
    if (o.name === 'RodDisplayStand') hasStandStandalone = true;
  });
  assert.equal(hasStandStandalone, true, 'Standalone fishing rod must display RodDisplayStand');

  const mountedRodRec = {
    ...standaloneRodRec,
    geometryParams: { ...standaloneRodRec.geometryParams, hideDisplayStand: 1 },
  };
  const mountedRodGen = generateAssetForRecipe(mountedRodRec, dummyMats, true);
  let hasStandMounted = false;
  mountedRodGen.root.traverse((o) => {
    if (o.name === 'RodDisplayStand') hasStandMounted = true;
  });
  assert.equal(hasStandMounted, false, 'Mounted fishing rod must omit RodDisplayStand');

  const rodWrapper = new THREE.Group();
  rodWrapper.add(mountedRodGen.root);
  const rodGround = groundAssetRootWithOffset(rodWrapper, 0);
  const rodSockets = offsetPartSockets(
    resolvePartSockets(mountedRodRec, mountedRodGen.partSockets, rodWrapper),
    rodGround,
  );
  const rodPlug = rodSockets.find((s) => s.socketId === 'boat_rod_holder');
  assert.ok(rodPlug, 'fish_rod_pole_v1 must expose explicit boat_rod_holder plug socket');

  for (const boatId of ['boat_sailboat_v1', 'boat_fishing_skiff_v1'] as const) {
    const boatRec = getDefaultCustomAssetRecipe(boatId);
    const boatGen = generateAssetForRecipe(boatRec, dummyMats, true);
    const boatWrap = new THREE.Group();
    boatWrap.add(boatGen.root);
    const boatOff = groundAssetRootWithOffset(boatWrap, 0);
    const boatCol = synthesizeColliders(boatWrap, boatRec);
    const boatSockets = offsetPartSockets(
      resolvePartSockets(boatRec, boatGen.partSockets, boatWrap),
      boatOff,
    );
    const audit = runSanityGateAudit(boatWrap, boatCol, {
      recipe: boatRec,
      vrmAnchors: offsetVrmAnchors(boatGen.vrmAnchors ?? boatRec.vrmAnchors, boatOff),
      partSockets: boatSockets,
    });
    assert.equal(audit.overall, 'PASS', `${boatId} must pass Sanity Gate with rod holder hardware`);

    const holderSock = boatSockets.find((s) => s.socketId === 'boat_rod_holder');
    assert.ok(holderSock, `${boatId} must expose explicit boat_rod_holder receptacle`);
    // Cockpit gunwale height check: must NEVER float up at 3m mast center!
    assert.ok(
      holderSock.position[1] >= 0.35 && holderSock.position[1] <= 1.85,
      `${boatId} boat_rod_holder Y=${holderSock.position[1]}m must sit on cockpit gunwale (not mid-air at mast)`,
    );
    assert.ok(
      holderSock.axis[2] < -0.15 && holderSock.axis[1] > 0.65,
      `${boatId} rod holder axis ${JSON.stringify(holderSock.axis)} must angle upward and aft over the wake`,
    );

    const mates = findCompatibleMatesForAsset(boatRec, boatSockets, []);
    const rodMate = mates.find((m) => m.targetId === 'fish_rod_pole_v1');
    assert.ok(rodMate && rodMate.exactSocketMatch, `${boatId} must list fish_rod_pole_v1 as an exact Snap-On mate`);

    const snap = computeAttachedChildTransform(holderSock, rodPlug, 0);
    assert.equal(snap.compatible, true, `${boatId} <-> fish_rod_pole_v1 must be compatible`);
    assert.ok(snap.distanceErrorM < 0.001, `${boatId} snap gap must be <1mm (got ${snap.distanceErrorM})`);
    assert.ok(snap.axisAlignmentDot > 0.9999);

    // Verify upright roll stabilization keeps rod local +Y pointing skyward (dot > 0.4, never upside-down!)
    const q = new THREE.Quaternion(...snap.quaternion);
    const rotatedUp = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    assert.ok(
      rotatedUp.y > 0.45,
      `${boatId} snapped rod must remain world-upright (rotatedUp.y=${rotatedUp.y.toFixed(3)})`,
    );

    // Verify mounted fishing line drops dead-plumb vertical along world -Y with zero grounding double-offset
    const testPivot = new THREE.Group();
    testPivot.position.set(...snap.position);
    testPivot.quaternion.copy(q);
    testPivot.add(rodWrapper);
    boatWrap.add(testPivot);
    boatWrap.updateMatrixWorld(true);
    mountedRodGen.update(0, 0, 0, new THREE.Vector3());
    const lineObj = mountedRodGen.root.getObjectByName('FishingLine') as THREE.Line;
    assert.ok(lineObj, 'Mounted rod must contain FishingLine');
    assert.equal(lineObj.position.length(), 0, 'FishingLine local position must stay at (0,0,0) without double-offset');
    const lpAttr = lineObj.geometry.getAttribute('position') as THREE.BufferAttribute;
    const pTipW = new THREE.Vector3(lpAttr.getX(0), lpAttr.getY(0), lpAttr.getZ(0)).applyMatrix4(lineObj.matrixWorld);
    const pBobW = new THREE.Vector3(lpAttr.getX(1), lpAttr.getY(1), lpAttr.getZ(1)).applyMatrix4(lineObj.matrixWorld);
    assert.ok(pBobW.y < pTipW.y - 0.45, `${boatId} bobber must hang >=0.45m below rod tip in world Y`);
    assert.ok(
      Math.hypot(pBobW.x - pTipW.x, pBobW.z - pTipW.z) < 0.03,
      `${boatId} fishing line must hang plumb vertical along world gravity`,
    );
    boatWrap.remove(testPivot);

    boatGen.dispose();
  }

  standaloneRodGen.dispose();
  mountedRodGen.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('68. Life Vest 3D anatomy & boat-snap pass + Gaming2Gamers Sanctuary Superyacht multi-deck audit', () => {
  const dummyMats = {
    primary: new THREE.MeshStandardMaterial(),
    secondary: new THREE.MeshStandardMaterial(),
    accent: new THREE.MeshStandardMaterial(),
    glass: new THREE.MeshPhysicalMaterial(),
    emissive: new THREE.MeshStandardMaterial(),
    dispose: () => {},
  } as unknown as Parameters<typeof generateAssetForRecipe>[1];

  // 1. Life Vest (safety_life_vest_v1) across all 3 presets: standalone & hideDisplayStand=1
  const pfdDef = getCustomParametricAsset('safety_life_vest_v1');
  assert.ok(pfdDef, 'safety_life_vest_v1 definition must exist');
  assert.equal(pfdDef.presets.length, 3, 'safety_life_vest_v1 must expose 3 presets');
  assert.ok(
    getAssetQuickTricks(getDefaultCustomAssetRecipe('safety_life_vest_v1')).length >= 4,
    'safety_life_vest_v1 must expose >=4 quick tricks',
  );

  for (const preset of pfdDef.presets) {
    const rec = preset.recipe;
    const gen = generateAssetForRecipe(rec, dummyMats, true);
    assert.ok(gen.root.getObjectByName('LifeVestDisplayStand'), `Standalone ${preset.id} must include LifeVestDisplayStand`);

    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, rec);
    const socks = offsetPartSockets(resolvePartSockets(rec, gen.partSockets, wrap), off);
    const audit = runSanityGateAudit(wrap, col, {
      recipe: rec,
      vrmAnchors: offsetVrmAnchors(gen.vrmAnchors ?? rec.vrmAnchors, off),
      partSockets: socks,
    });
    assert.equal(audit.overall, 'PASS', `Standalone ${preset.id} must pass 7-point Sanity Gate (${JSON.stringify(audit.checks.filter((c) => c.status !== 'PASS'))})`);
    // Sculpted chamfered pass must have real anatomical mesh density (> 1,200 triangles)
    assert.ok(audit.triangles >= 1200, `${preset.id} must have sculpted chamfered detail (>=1200 tris, got ${audit.triangles})`);
    const plug = socks.find((s) => s.socketId === 'boat_safety_locker');
    assert.ok(plug && plug.role === 'plug', `${preset.id} must expose boat_safety_locker plug`);
    gen.dispose();

    // Mounted variant (hideDisplayStand: 1)
    const mountedRec = {
      ...rec,
      geometryParams: { ...rec.geometryParams, hideDisplayStand: 1 },
    };
    const mGen = generateAssetForRecipe(mountedRec, dummyMats, true);
    assert.equal(mGen.root.getObjectByName('LifeVestDisplayStand'), undefined, `Mounted ${preset.id} must omit LifeVestDisplayStand`);
    const mWrap = new THREE.Group();
    mWrap.add(mGen.root);
    const mOff = groundAssetRootWithOffset(mWrap, 0);
    const mBox = computeSolidAssetBox(mWrap);
    assert.ok(Math.abs(mBox.min.y) < 0.001, `Mounted ${preset.id} must remain grounded at y=0 (got ${mBox.min.y})`);
    const mSocks = offsetPartSockets(resolvePartSockets(mountedRec, mGen.partSockets, mWrap), mOff);
    assert.ok(mSocks.some((s) => s.socketId === 'boat_safety_locker'), `Mounted ${preset.id} must expose grounded boat_safety_locker plug`);
    mGen.dispose();
  }

  // 2. Gaming2Gamers Sanctuary Superyacht (boat_gaming2gamers_yacht_v1) across all 3 presets
  const yachtDef = getCustomParametricAsset('boat_gaming2gamers_yacht_v1');
  assert.ok(yachtDef, 'boat_gaming2gamers_yacht_v1 definition must exist');
  assert.equal(yachtDef.presets.length, 3, 'boat_gaming2gamers_yacht_v1 must expose 3 presets');
  assert.ok(
    getAssetQuickTricks(getDefaultCustomAssetRecipe('boat_gaming2gamers_yacht_v1')).length >= 4,
    'G2G Yacht must expose >=4 quick tricks',
  );

  const anglerBench = getProfessionProfile('angler');
  assert.equal(
    anglerBench.featuredAssets[0]?.assetId,
    'boat_gaming2gamers_yacht_v1',
    'Angler & Maritime bench must feature G2G Yacht first',
  );

  for (const preset of yachtDef.presets) {
    const rec = preset.recipe;
    const gen = generateAssetForRecipe(rec, dummyMats, true);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, rec);
    const socks = offsetPartSockets(resolvePartSockets(rec, gen.partSockets, wrap), off);
    const zones = offsetWalkableZones(
      gen.root.userData?.walkableZones as WalkableZone[] | undefined,
      off,
    );
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? rec.vrmAnchors, off);

    const audit = runSanityGateAudit(wrap, col, {
      recipe: rec,
      vrmAnchors: anchors,
      partSockets: socks,
    });
    assert.equal(
      audit.overall,
      'PASS',
      `G2G Yacht preset ${preset.id} must pass 7-point Sanity Gate: ${JSON.stringify(audit.checks.filter((c) => c.status !== 'PASS'))}`,
    );
    assert.ok(audit.triangles <= 65000, `G2G Yacht triangles (${audit.triangles}) must stay <= 65,000`);
    assert.ok(audit.drawCalls <= 48, `G2G Yacht drawCalls (${audit.drawCalls}) must stay <= 48`);

    // Verify 4 construction tiers exist
    for (const tierName of [
      'HullAndSwimPlatform',
      'MainDeckAndGamingLounge',
      'FlybridgeAndDronePad',
      'RadarArchAndSatcom',
    ]) {
      assert.ok(gen.root.getObjectByName(tierName), `G2G Yacht ${preset.id} must contain tier ${tierName}`);
    }

    // Verify multi-elevation VRM walkable decks & interior 6-rig LAN Sanctuary saloon
    assert.ok(zones.length >= 6, 'G2G Yacht must define >=6 walkable zones');
    const swimZone = zones.find((z) => z.id === 'swim_platform');
    assert.ok(swimZone, 'swim_platform zone must exist');
    const swimSample = sampleWalkableFloor(0, (swimZone.minZ + swimZone.maxZ) * 0.5, zones, 0, swimZone.floorY);
    assert.equal(swimSample.zoneId, 'swim_platform', 'Swim platform must be walkable aft');

    const saloonZone = zones.find((z) => z.id === 'g2g_lan_saloon_interior');
    assert.ok(saloonZone, 'g2g_lan_saloon_interior zone must exist');
    const saloonSample = sampleWalkableFloor(0, (saloonZone.minZ + saloonZone.maxZ) * 0.5, zones, 0, saloonZone.floorY);
    assert.equal(saloonSample.zoneId, 'g2g_lan_saloon_interior', 'G2G LAN Saloon interior must be walkable at main deck level');
    assert.equal(saloonSample.isInterior, true, 'G2G LAN Saloon must be flagged as interior for VRM cutaway camera');
    assert.ok((saloonSample.ceilingY ?? 0) - saloonSample.floorY >= 1.9, 'G2G LAN Saloon must provide >=1.9m standing VRM headroom');

    const flyZone = zones.find((z) => z.id === 'flybridge_sky_deck');
    assert.ok(flyZone, 'flybridge_sky_deck zone must exist');
    const flySample = sampleWalkableFloor(0, (flyZone.minZ + flyZone.maxZ) * 0.5, zones, 0, flyZone.floorY);
    assert.ok(flySample.zoneId === 'flybridge_sky_deck' && flySample.floorY > 3.1, 'Flybridge sky-deck must be walkable above saloon roof');

    // Verify animation & explodeM finite vertex integrity
    gen.update(0.016, 1.25, 0.35, new THREE.Vector3(0, 0, 0));
    wrap.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const pos = (obj as THREE.Mesh).geometry.getAttribute('position');
        if (pos && pos.count > 0) {
          assert.ok(Number.isFinite(pos.getX(0)) && Number.isFinite(pos.getY(0)), `Mesh ${obj.name} vertices must remain finite`);
        }
      }
    });
    gen.update(0, 0, 0, new THREE.Vector3());
    gen.dispose();
  }

  // 3. Verify Life Vest (safety_life_vest_v1) snaps cleanly onto ALL THREE vessels (Skiff, Sailboat, G2G Yacht)
  const mountedPfdRec = {
    ...getDefaultCustomAssetRecipe('safety_life_vest_v1'),
    geometryParams: {
      ...getDefaultCustomAssetRecipe('safety_life_vest_v1').geometryParams,
      hideDisplayStand: 1,
    },
  };
  const mountedPfdGen = generateAssetForRecipe(mountedPfdRec, dummyMats, true);
  const pfdWrap = new THREE.Group();
  pfdWrap.add(mountedPfdGen.root);
  const pfdOff = groundAssetRootWithOffset(pfdWrap, 0);
  const pfdPlug = offsetPartSockets(
    resolvePartSockets(mountedPfdRec, mountedPfdGen.partSockets, pfdWrap),
    pfdOff,
  ).find((s) => s.socketId === 'boat_safety_locker');
  assert.ok(pfdPlug, 'Mounted life vest must expose boat_safety_locker plug');

  for (const vesselId of ['boat_fishing_skiff_v1', 'boat_sailboat_v1', 'boat_gaming2gamers_yacht_v1'] as const) {
    const vRec = getDefaultCustomAssetRecipe(vesselId);
    const vGen = generateAssetForRecipe(vRec, dummyMats, true);
    const vWrap = new THREE.Group();
    vWrap.add(vGen.root);
    const vOff = groundAssetRootWithOffset(vWrap, 0);
    const vSocks = offsetPartSockets(resolvePartSockets(vRec, vGen.partSockets, vWrap), vOff);

    const railRec = vSocks.find((s) => s.socketId === 'boat_safety_locker' && s.role === 'receptacle');
    assert.ok(railRec, `${vesselId} must expose explicit boat_safety_locker stern rail receptacle`);
    assert.ok(
      railRec.position[1] >= 0.4 && railRec.position[1] <= 2.4,
      `${vesselId} boat_safety_locker Y=${railRec.position[1]}m must sit at realistic stern rail height (never 4m mid-air)`,
    );

    const mates = findCompatibleMatesForAsset(vRec, vSocks, []);
    const pfdMate = mates.find((m) => m.targetId === 'safety_life_vest_v1');
    assert.ok(pfdMate && pfdMate.exactSocketMatch, `${vesselId} must list safety_life_vest_v1 as an exact Snap-On mate`);

    const snap = computeAttachedChildTransform(railRec, pfdPlug, 0);
    assert.equal(snap.compatible, true, `${vesselId} <-> safety_life_vest_v1 must snap cleanly`);
    assert.ok(snap.distanceErrorM < 0.001, `${vesselId} life vest snap gap must be <1mm (got ${snap.distanceErrorM})`);

    const q = new THREE.Quaternion(...snap.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    assert.ok(up.y > 0.95, `${vesselId} snapped life vest must hang upright (up.y=${up.y.toFixed(3)})`);

    // Also verify G2G Yacht snaps fishing rod cleanly
    if (vesselId === 'boat_gaming2gamers_yacht_v1') {
      const rodMate = mates.find((m) => m.targetId === 'fish_rod_pole_v1');
      assert.ok(rodMate && rodMate.exactSocketMatch, 'G2G Yacht must also snap fish_rod_pole_v1 on aft gunwale');
    }

    vGen.dispose();
  }

  mountedPfdGen.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('69. Original Prusa MK4S Open-Frame i3 Bed-Slinger, Nextruder 360° Cooling, 25-Point Loadcell Tap & Prusament Honeycomb Spool Snap', () => {
  // 1. Decoupled pure kinematics, 25-point Loadcell Nozzle-Tap probing & thermal state machine
  const baseRec = getDefaultCustomAssetRecipe('maker_prusa_mk4s_v1');
  let sim = createInitialPrusaMk4sState(baseRec);
  assert.equal(sim.mode, 'printing');
  assert.equal(sim.nozzleTargetC, 215);
  assert.equal(sim.bedTargetC, 60);
  assert.equal(sim.fan360Pct, 100);

  const poseA = evaluatePrusaToolpathKinematics(sim, 0.25);
  const poseB = evaluatePrusaToolpathKinematics(sim, 0.95);
  assert.notEqual(poseA.bedOffsetZ, poseB.bedOffsetZ, 'i3 bed-slinger must sling heatbed along Z during printing');
  assert.notEqual(poseA.headOffsetX, poseB.headOffsetX, 'Nextruder must traverse X-axis during printing');
  assert.ok(
    Math.abs(poseA.bedOffsetZ) <= PRUSA_MK4S_SPECS.bedTravelHalfZM &&
      Math.abs(poseA.headOffsetX) <= PRUSA_MK4S_SPECS.xTravelHalfXM,
    'Toolpath must stay strictly inside 250×210 mm MK52 build volume',
  );

  // Serpentine 5×5 (25-point) Loadcell grid coverage
  const pt0 = computeLoadcellGridPoint(0);
  const pt4 = computeLoadcellGridPoint(4);
  const pt24 = computeLoadcellGridPoint(24);
  assert.ok(pt0.x < -0.09 && pt4.x > 0.09, 'Row 0 must sweep left-to-right across PEI bed');
  assert.notEqual(pt0.bedOffsetZ, pt24.bedOffsetZ, '25-point grid must span rear-to-front bed Z');

  // Trigger 25-point Loadcell probing and step until completion -> auto-transitions into printing
  sim = dispatchPrusaMk4sAction(sim, 'run_loadcell_probe').next;
  assert.equal(sim.mode, 'probing_loadcell');
  let sawNozzleTapContact = false;
  for (let step = 0; step < 300; step++) {
    sim = stepPrusaMk4sSim(sim, 0.06);
    const p = evaluatePrusaToolpathKinematics(sim, step * 0.06);
    if (p.isLoadcellTapContact) sawNozzleTapContact = true;
    if (sim.mode === 'printing') break;
  }
  assert.equal(sim.mode, 'printing', '25-point Loadcell MBL must auto-transition into active printing');
  assert.equal(sawNozzleTapContact, true, 'Loadcell probing must physically tap CHT nozzle to y=0 on PEI sheet');
  assert.ok(sim.nozzleTargetC === 215, 'After 170°C no-ooze probing, nozzle target must return to 215°C PLA');

  // Switch to PC-CF filament & flex-pop PEI sheet
  sim = dispatchPrusaMk4sAction(sim, 'set_filament', 'pccf').next;
  assert.equal(sim.nozzleTargetC, 275);
  assert.equal(sim.bedTargetC, 110);
  assert.equal(sim.peiSheetId, 'satin');
  sim = dispatchPrusaMk4sAction(sim, 'flex_pop_sheet').next;
  assert.equal(sim.mode, 'sheet_flex_complete');
  assert.equal(sim.sheetFlex01, 1);

  // 2. Computer Engineer bench features Prusa MK4S first & both assets expose >=4 authentic Quick Tricks
  const engBench = getProfessionProfile('engineer');
  assert.equal(engBench.featuredAssets[0]?.assetId, 'maker_prusa_mk4s_v1');
  assert.ok(getAssetQuickTricks(baseRec).length >= 4, 'Prusa MK4S must expose >=4 owner quick tricks');
  assert.ok(
    getAssetQuickTricks(getDefaultCustomAssetRecipe('maker_prusament_spool_v1')).length >= 4,
    'Prusament Spool must expose >=4 owner quick tricks',
  );

  // 3. 7-Point Sanity Gate across all 3 Original Prusa MK4S presets & all 3 Prusament Spool presets
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x181c22 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x262d38 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xf96515 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x38bdf8 }),
    maps: {} as never,
    dispose: () => {},
  };

  const mk4sDef = getCustomParametricAsset('maker_prusa_mk4s_v1');
  assert.equal(mk4sDef.presets.length, 3);
  for (const preset of mk4sDef.presets) {
    const rec = preset.recipe;
    const gen = generateAssetForRecipe(rec, dummyMats, true);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, rec);
    const socks = offsetPartSockets(resolvePartSockets(rec, gen.partSockets, wrap), off);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? rec.vrmAnchors, off);
    const audit = runSanityGateAudit(wrap, col, {
      recipe: rec,
      vrmAnchors: anchors,
      partSockets: socks,
    });
    assert.equal(
      audit.overall,
      'PASS',
      `Prusa MK4S preset ${preset.id} must pass 7-point Sanity Gate: ${JSON.stringify(audit.checks.filter((c) => c.status !== 'PASS'))}`,
    );
    assert.ok(audit.triangles <= 45000, `Prusa MK4S triangles (${audit.triangles}) must stay <= 45,000`);
    assert.ok(audit.drawCalls <= 36, `Prusa MK4S drawCalls (${audit.drawCalls}) must stay <= 36`);

    for (const tierName of [
      'YChassisAndPowerBase',
      'MagneticHeatbedAndPrint',
      'ZGantryAndSpoolArch',
      'XCarriageAndNextruder360',
    ]) {
      assert.ok(gen.root.getObjectByName(tierName), `Prusa MK4S must contain construction tier ${tierName}`);
    }

    assert.ok(gen.interactiveBridge, 'Prusa MK4S must expose interactiveBridge');
    const snap0 = gen.interactiveBridge!.getState();
    assert.equal(snap0.kind, 'prusa_mk4s');
    gen.interactiveBridge!.dispatchAction('set_model', 'cali_tower');
    const snap1 = gen.interactiveBridge!.getState();
    assert.equal(snap1.kind === 'prusa_mk4s' && snap1.modelId, 'cali_tower');

    gen.update(0.016, 0.8, 0.3, new THREE.Vector3());
    gen.update(0, 0, 0, new THREE.Vector3());
    gen.dispose();
  }

  const spoolDef = getCustomParametricAsset('maker_prusament_spool_v1');
  assert.equal(spoolDef.presets.length, 3);
  for (const preset of spoolDef.presets) {
    const rec = preset.recipe;
    const gen = generateAssetForRecipe(rec, dummyMats, true);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const col = synthesizeColliders(wrap, rec);
    const socks = offsetPartSockets(resolvePartSockets(rec, gen.partSockets, wrap), off);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? rec.vrmAnchors, off);
    const audit = runSanityGateAudit(wrap, col, {
      recipe: rec,
      vrmAnchors: anchors,
      partSockets: socks,
    });
    assert.equal(
      audit.overall,
      'PASS',
      `Prusament Spool preset ${preset.id} must pass 7-point Sanity Gate: ${JSON.stringify(audit.checks.filter((c) => c.status !== 'PASS'))}`,
    );
    gen.dispose();
  }

  // 4. Verify <1mm Coaxial Mechanical Snap of Prusament 1kg Spool onto MK4S Right T-Bar Spindle
  const hostGen = generateAssetForRecipe(baseRec, dummyMats, true);
  const hostWrap = new THREE.Group();
  hostWrap.add(hostGen.root);
  const hostOff = groundAssetRootWithOffset(hostWrap, 0);
  const hostSocks = offsetPartSockets(resolvePartSockets(baseRec, hostGen.partSockets, hostWrap), hostOff);
  const rightSpindle = hostSocks.find((s) => s.socketId === 'prusament_spool_holder' && s.role === 'receptacle');
  assert.ok(rightSpindle, 'Prusa MK4S must expose right-hand prusament_spool_holder receptacle');

  const mates = findCompatibleMatesForAsset(baseRec, hostSocks, []);
  const spoolMate = mates.find((m) => m.targetId === 'maker_prusament_spool_v1');
  assert.ok(spoolMate && spoolMate.exactSocketMatch, 'Prusa MK4S must list maker_prusament_spool_v1 as an exact Snap-On mate');

  const mountedSpoolRec = {
    ...getDefaultCustomAssetRecipe('maker_prusament_spool_v1'),
    geometryParams: {
      ...getDefaultCustomAssetRecipe('maker_prusament_spool_v1').geometryParams,
      hideDisplayStand: 1,
    },
  };
  const childGen = generateAssetForRecipe(mountedSpoolRec, dummyMats, true);
  const childWrap = new THREE.Group();
  childWrap.add(childGen.root);
  const childOff = groundAssetRootWithOffset(childWrap, 0);
  const childPlug = offsetPartSockets(
    resolvePartSockets(mountedSpoolRec, childGen.partSockets, childWrap),
    childOff,
  ).find((s) => s.socketId === 'prusament_spool_holder' && s.role === 'plug');
  assert.ok(childPlug, 'Prusament Spool must expose prusament_spool_holder bore plug');

  const snap = computeAttachedChildTransform(rightSpindle, childPlug, 0);
  assert.equal(snap.compatible, true, 'Prusa MK4S <-> Prusament Spool must be mechanically compatible');
  assert.ok(snap.distanceErrorM < 0.001, `Spool snap distance error must be <1mm (got ${snap.distanceErrorM})`);
  const q = new THREE.Quaternion(...snap.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  assert.ok(up.y > 0.98, `Snapped Prusament Spool must sit upright on right T-bar arm (up.y=${up.y.toFixed(3)})`);

  hostGen.dispose();
  childGen.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('Golden Technologies GP161 / GP162 Power Chair & 24V Robotic Chassis transfers all manual specs, nVR2 1–10 LED diagnostics, maintenance rules, and 5 tool-less sub-parts cleanly', () => {
  // 1. Exact Manual Technical Specifications Transfer (GP161 OM pp. 35-36 + GP162 Envy + Rover)
  const gp161 = GOLDEN_MODEL_SPECS.gp161_envy_lite;
  const gp162 = GOLDEN_MODEL_SPECS.gp162_envy;
  const rover = GOLDEN_MODEL_SPECS.gp162_rover;

  assert.equal(gp161.weightCapacityLbs, 250);
  assert.equal(gp161.operatingRangeMiles, 7.25);
  assert.equal(gp161.batteryAmpHours, 18);
  assert.equal(gp161.lengthInches, 33.25);
  assert.equal(gp161.widthInches, 22.5);
  assert.equal(gp161.assembledWeightLbs, 113);
  assert.deepEqual(gp161.partWeightsLbs, {
    frontHalf: 34.5,
    rearHalf: 30.5,
    seatWithArmsOrDeck: 23,
    batteryPack: 25,
  });
  assert.equal(gp161.tires.rearDriveDiameterInches, 8);
  assert.equal(gp161.tires.frontCasterDiameterInches, 6);
  assert.equal(gp161.tires.antiTipDiameterInches, 2);
  assert.equal(gp161.turningRadiusInches, 28.5);
  assert.equal(gp161.groundClearanceInches, 2.5);
  assert.equal(gp161.maxSafeInclineDeg, 6);
  assert.equal(gp161.maxStepCurbInches, 1.5);
  assert.equal(gp161.emiImmunityVm, 20);

  assert.equal(gp162.weightCapacityLbs, 300);
  assert.equal(gp162.operatingRangeMiles, 15.5);
  assert.equal(gp162.batteryAmpHours, 22);
  assert.equal(gp162.lengthInches, 36.0);
  assert.equal(gp162.assembledWeightLbs, 129);
  assert.equal(gp162.tires.rearDriveDiameterInches, 9);
  assert.equal(gp162.tires.antiTipDiameterInches, 3);
  assert.equal(rover.hasRoboticPayloadDeck, true);
  assert.equal(rover.hasStadiumSeat, false);

  // 2. All 7 Comfort Adjustments & Exact Metric Tools (17/14/10/8mm Wrenches + 8/5/4mm Allen) + 6 Maintenance Rules
  assert.equal(GOLDEN_COMFORT_ADJUSTMENTS.length, 7);
  const allToolsText = GOLDEN_COMFORT_ADJUSTMENTS.map((a) => a.toolsRequired).join(' | ');
  for (const toolToken of ['17mm', '14mm', '10mm', '8mm Allen', '5mm Allen', '4mm Allen']) {
    assert.ok(allToolsText.includes(toolToken), `Comfort adjustments must include ${toolToken}`);
  }
  assert.equal(GOLDEN_MAINTENANCE_CHECKLIST.length, 6);
  assert.equal(Object.keys(NVR2_FAULT_CODES).length, 10);

  // 3. PG Drives nVR2 50A Safety Interlocks, 1–10 LED Diagnostics & Proportional Differential Kinematics
  let st = createInitialGoldenGp162State({ variantIndex: 0, speedSetting: 5 });
  const nominal = evaluateNvr2DisplayAndSafety(st, 0.2);
  assert.equal(nominal.drivePermitted, true);
  assert.equal(nominal.gaugeAnimation, 'steady');

  // Shipping Deactivate Blocks (Fig. 2A) isolate 24V bus and prevent power-on
  st = dispatchGoldenGp162Action(st, 'toggle_deactivate_blocks').next;
  assert.equal(st.deactivateBlocksInstalled, true);
  assert.equal(st.powerOn, false);
  const blockedTry = dispatchGoldenGp162Action(st, 'toggle_power').next;
  assert.equal(blockedTry.powerOn, false, 'Cannot power up while 2 Deactivate Blocks remain under battery pack');
  st = dispatchGoldenGp162Action(st, 'toggle_deactivate_blocks').next;
  assert.equal(st.powerOn, true);

  // XLR Charger connection -> stepping_up LEDs & 6-LED latch until Off/On restart (Manual p. 24)
  st = dispatchGoldenGp162Action(st, 'toggle_charger').next;
  const chgDisp = evaluateNvr2DisplayAndSafety(st, 0.5);
  assert.equal(chgDisp.drivePermitted, false);
  assert.equal(chgDisp.gaugeAnimation, 'step_up_charging');
  st = dispatchGoldenGp162Action(st, 'toggle_charger').next; // Unplug while ON -> requires Off/On restart!
  const latchDisp = evaluateNvr2DisplayAndSafety(st, 0.05);
  assert.equal(latchDisp.drivePermitted, false);
  assert.equal(latchDisp.activeFaultCode, 6);
  st = dispatchGoldenGp162Action(st, 'toggle_power').next; // OFF
  st = dispatchGoldenGp162Action(st, 'toggle_power').next; // ON -> clears 6-LED charger latch!
  assert.equal(evaluateNvr2DisplayAndSafety(st, 0.1).drivePermitted, true);

  // Yellow Freewheel Levers pushed DOWN -> 9-LED brake inhibit (Manual pp. 26, 28)
  st = dispatchGoldenGp162Action(st, 'toggle_freewheel').next;
  const fwDisp = evaluateNvr2DisplayAndSafety(st, 0.05);
  assert.equal(fwDisp.drivePermitted, false);
  assert.equal(fwDisp.activeFaultCode, 9);
  st = dispatchGoldenGp162Action(st, 'toggle_freewheel').next;

  // OONAPU ripple & Electronic Lock speed ripple (Manual pp. 24, 27)
  st = dispatchGoldenGp162Action(st, 'trigger_oonapu').next;
  assert.equal(evaluateNvr2DisplayAndSafety(st, 0.2).gaugeAnimation, 'ripple_oonapu');
  st = dispatchGoldenGp162Action(st, 'steer_pulse', 'stop').next;
  assert.equal(st.oonapuActive, false);

  st = dispatchGoldenGp162Action(st, 'toggle_electronic_lock').next;
  assert.equal(evaluateNvr2DisplayAndSafety(st, 0.2).speedAnimation, 'ripple_locked');
  st = dispatchGoldenGp162Action(st, 'toggle_electronic_lock').next;

  // Thermal Rollback derates speed & flashes 5-LED speed bar (Manual pp. 28-29)
  st = { ...st, demoCruiseActive: true, joystickForward01: 1.0, joystickTurn01: 0 };
  const fullKin = solveGoldenDifferentialDrive(st);
  const stThermal = dispatchGoldenGp162Action(st, 'toggle_thermal_rollback').next;
  const deratedKin = solveGoldenDifferentialDrive(stThermal);
  assert.ok(deratedKin.linearSpeedMph < fullKin.linearSpeedMph, 'Thermal Rollback must reduce max speed');

  // Reverse speed is automatically scaled proportionally below forward speed (Manual p. 22)
  const revKin = solveGoldenDifferentialDrive({ ...st, joystickForward01: -1.0 });
  assert.ok(Math.abs(revKin.linearSpeedMph) < fullKin.linearSpeedMph, 'Reverse speed must be proportionally lower than forward speed');

  // Step simulation advances rear differential drive wheel angles deterministically
  const stepped = stepGoldenGp162Sim(st, 0.25, 1.0);
  assert.ok(stepped.leftWheelAngleRad > 0 && stepped.rightWheelAngleRad > 0);

  // 4. Metadata Registries Coverage (Lifespan, Patent, Simulation, Quick Tricks, ELYSIUM)
  const heroIds = [
    'robo_golden_gp162_chassis_v1',
    'gp162_rear_drivetrain',
    'gp162_front_frame_basket',
    'gp162_battery_charger_pack',
    'gp162_nvr2_joystick_pod',
    'gp162_stadium_seat_rigging',
  ] as const;

  for (const aid of heroIds) {
    const rec = getDefaultCustomAssetRecipe(aid);
    const life = getAssetLifespanProfile(rec);
    assert.ok(life.items.length >= 4, `${aid} must transfer all 4 maintenance & warranty subsystems`);
    const sim = getAssetSimulationProfile(rec);
    assert.ok(sim.structural.realWorldMassKg > 0.5);
    const pat = getAssetPatentReference(rec, sim);
    assert.ok(pat.engineeringStandard.includes('20 V/m'), `${aid} blueprint must cite 20 V/m EMI immunity`);
    const tricks = getAssetQuickTricks(rec);
    assert.ok(tricks.length >= 4, `${aid} must expose >= 4 owner & robotics quick tricks`);
  }

  const roverContract = getElysiumInteractionContract(getDefaultCustomAssetRecipe('robo_golden_gp162_chassis_v1'));
  assert.equal(roverContract.grabMode, 'mountable_vehicle');

  // 5. 7-Point Sanity Gate across all 3 Hero Presets + All Presets of the 5 Disassembly Sub-Parts
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x181c22 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x262d38 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xb91c1c }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x22c55e }),
    maps: {} as never,
    dispose: () => {},
  };

  for (const aid of heroIds) {
    const def = getCustomParametricAsset(aid);
    assert.ok(def.presets.length >= 2, `${aid} must provide >= 2 presets`);
    for (const preset of def.presets) {
      const rec = preset.recipe;
      const gen = generateAssetForRecipe(rec, dummyMats, true);
      const wrap = new THREE.Group();
      wrap.add(gen.root);
      const off = groundAssetRootWithOffset(wrap, 0);
      const col = synthesizeColliders(wrap, rec);
      const socks = offsetPartSockets(resolvePartSockets(rec, gen.partSockets, wrap), off);
      const anchors = offsetVrmAnchors(gen.vrmAnchors ?? rec.vrmAnchors, off);
      const audit = runSanityGateAudit(wrap, col, {
        recipe: rec,
        vrmAnchors: anchors,
        partSockets: socks,
      });
      assert.equal(
        audit.overall,
        'PASS',
        `${aid} preset ${preset.id} must pass 7-point Sanity Gate: ${JSON.stringify(audit.checks.filter((c) => c.status !== 'PASS'))}`,
      );
      assert.ok(audit.drawCalls <= 36, `${aid} drawCalls (${audit.drawCalls}) must stay <= 36`);

      if (aid === 'robo_golden_gp162_chassis_v1') {
        assert.ok(gen.interactiveBridge, 'Hero chassis must expose interactiveBridge');
        const snap = gen.interactiveBridge!.getState();
        assert.equal(snap.kind, 'golden_gp162');
        gen.interactiveBridge!.dispatchAction('set_variant', 'gp161_envy_lite');
        const snap161 = gen.interactiveBridge!.getState();
        assert.equal(snap161.kind === 'golden_gp162' && snap161.modelCode, 'GP161');
      }

      gen.update(0.016, 0.5, 0.25, new THREE.Vector3());
      gen.update(0, 0, 0, new THREE.Vector3());
      gen.dispose();
    }
  }

  // 6. Verify <1mm Coaxial Mechanical Snaps of Stadium Seat & 24V Battery Pack onto Chassis Sockets
  const hostRec = getDefaultCustomAssetRecipe('robo_golden_gp162_chassis_v1');
  const hostGen = generateAssetForRecipe(hostRec, dummyMats, true);
  const hostWrap = new THREE.Group();
  hostWrap.add(hostGen.root);
  const hostOff = groundAssetRootWithOffset(hostWrap, 0);
  const hostSocks = offsetPartSockets(resolvePartSockets(hostRec, hostGen.partSockets, hostWrap), hostOff);

  for (const [subId, sockId] of [
    ['gp162_stadium_seat_rigging', 'gp162_center_seat_post'],
    ['gp162_battery_charger_pack', 'gp162_battery_cradle'],
    ['gp162_rear_drivetrain', 'gp162_frame_transaxle_latch'],
    ['gp162_nvr2_joystick_pod', 'gp162_nvr2_arm_rail'],
  ] as const) {
    const recSocket = hostSocks.find((s) => s.socketId === sockId && s.role === 'receptacle');
    assert.ok(recSocket, `Chassis must expose ${sockId} receptacle`);
    const subRec = getDefaultCustomAssetRecipe(subId);
    const subGen = generateAssetForRecipe(subRec, dummyMats, true);
    const subWrap = new THREE.Group();
    subWrap.add(subGen.root);
    const subOff = groundAssetRootWithOffset(subWrap, 0);
    const subPlug = offsetPartSockets(resolvePartSockets(subRec, subGen.partSockets, subWrap), subOff).find(
      (s) => s.socketId === sockId && s.role === 'plug',
    );
    assert.ok(subPlug, `${subId} must expose ${sockId} plug`);
    const snap = computeAttachedChildTransform(recSocket, subPlug, 0);
    assert.equal(snap.compatible, true, `${subId} must snap cleanly onto ${sockId}`);
    assert.ok(snap.distanceErrorM < 0.001, `${subId} snap error must be <1mm (got ${snap.distanceErrorM})`);
    subGen.dispose();
  }

  hostGen.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('71. Multi-Studio Expansion Pack: Espresso Machine, SAR/4K Quadcopter, Front-Load Washer-Dryer, 20V Brushless Drill, 1536Wh LiFePO4 Solar Station & D20 Dice Tower (18 Presets + Interlocks)', () => {
  // 1. Pure deterministic math & safety interlocks
  // Espresso: 9-bar extraction vs 3.2-bar pre-infusion bloom vs 0-bar unlocked portafilter
  let esp = createInitialEspressoState(0, true);
  assert.ok(esp.brewBar > 8.5);
  esp = { ...esp, preInfuse: true };
  for (let i = 0; i < 20; i++) esp = stepEspressoSim(esp, 0.08);
  assert.ok(esp.brewBar > 2.8 && esp.brewBar < 3.8, `Pre-infusion must settle near 3.2 bar (got ${esp.brewBar})`);
  esp = { ...esp, portafilterLocked: false };
  for (let i = 0; i < 20; i++) esp = stepEspressoSim(esp, 0.08);
  assert.ok(esp.brewBar < 0.2, 'Unlocking 58mm portafilter must drop brew pressure to 0 bar');

  // Quadcopter: folding arms must interlock motors to 0 RPM
  let drone = createInitialQuadcopterState(0, true, false);
  assert.equal(drone.motorRpm, 6400);
  drone = { ...drone, armsFolded: true };
  for (let i = 0; i < 25; i++) drone = stepQuadcopterSim(drone, 0.08, i * 0.08);
  assert.ok(drone.armFold01 > 0.85 && drone.motorRpm < 150, 'Folded arms must spin motors down via safety interlock');

  // Front-Load Washer-Dryer: porthole door cannot swing open at 1,200 RPM high spin
  let washer = createInitialWasherState(0, 2);
  assert.equal(washer.mode, 'high_spin');
  washer = stepWasherDryerSim({ ...washer, doorOpen: true }, 0.08, 0.5);
  assert.equal(washer.doorOpen, false, 'Spin-cycle safety interlock must keep glass porthole locked at 1,200 RPM');
  washer = { ...washer, mode: 'stopped', doorOpen: true };
  for (let i = 0; i < 20; i++) washer = stepWasherDryerSim(washer, 0.08, 1.0);
  assert.ok(washer.doorOpen01 > 0.85 && washer.drumRpm < 50, 'Stopped drum must release safety interlock and open door');

  // 20V Cordless Drill: Gear 2 (2000 RPM) -> Gear 1 (550 RPM) -> detached battery cuts spindle
  let drill = createInitialDrillState(0, true, 14);
  assert.equal(drill.spindleRpm, 2000);
  drill = { ...drill, highGear: false };
  for (let i = 0; i < 15; i++) drill = stepCordlessDrillSim(drill, 0.08);
  assert.ok(Math.abs(drill.spindleRpm - 550) < 25, `Gear 1 must regulate spindle to ~550 RPM (got ${drill.spindleRpm})`);
  drill = { ...drill, batteryDetached: true };
  for (let i = 0; i < 20; i++) drill = stepCordlessDrillSim(drill, 0.08);
  assert.ok(drill.spindleRpm < 30, 'Sliding off 20V pack must de-energize brushless spindle');

  // 1536Wh LiFePO4 Solar Power Station: folding solar wings drops MPPT input watts to 0W
  let solar = createInitialSolarStationState(0, true);
  assert.equal(solar.capacityWh, 1536);
  assert.equal(solar.solarInputWatts, 215);
  solar = { ...solar, solarDeployed: false, acInverterOn: false };
  for (let i = 0; i < 25; i++) solar = stepSolarStationSim(solar, 0.08);
  assert.ok(solar.solarInputWatts < 10 && solar.loadOutputWatts === 80, 'Stowed panels + AC OFF must cut solar & AC draw');

  // Tabletop D20 Dice Tower: deterministic hash rolls + Natural-20 critical trajectory from crown to velvet tray
  const rA = computeDeterministicD20Roll(9661, 4);
  const rB = computeDeterministicD20Roll(9661, 4);
  assert.equal(rA, rB, 'D20 roll hash must be 100% deterministic');
  assert.ok(rA >= 1 && rA <= 20);
  let tower = triggerD20Roll(createInitialDiceTowerState(0, 9661), true);
  assert.equal(tower.lastRollValue, 20);
  assert.equal(tower.isCrit20, true);
  const topPose = sampleD20Trajectory(0, tower.rollCount);
  for (let i = 0; i < 25; i++) tower = stepDiceTowerSim(tower, 0.08);
  const restPose = sampleD20Trajectory(tower.rollingProgress01, tower.rollCount);
  assert.equal(tower.rollingProgress01, 1);
  assert.ok(topPose.y > 0.22 && restPose.y < 0.05 && restPose.z > 0.07, 'D20 must cascade from crown funnel into front velvet tray');

  // 2. Full 7-Point Sanity Gate, HUD Interactive Bridge, Quick Tricks & Usage Classification across all 18 presets
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x334155 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x1e293b }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xf59e0b }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x38bdf8 }),
    maps: {} as never,
    dispose: () => {},
  };

  assert.equal(EXPANSION_ASSET_IDS.length, 6);
  for (const aid of EXPANSION_ASSET_IDS) {
    const def = getCustomParametricAsset(aid);
    assert.ok(def, `Missing expansion asset definition: ${aid}`);
    assert.equal(def.presets.length, 3, `${aid} must define 3 distinct presets`);

    const defaultRec = getDefaultCustomAssetRecipe(aid);
    assert.ok(getAssetQuickTricks(defaultRec).length >= 4, `${aid} must expose >=4 domain-accurate quick tricks`);
    assert.ok(getAssetRelationships(aid).length >= 2, `${aid} must wire >=2 cross-studio object relationships`);

    if (aid === 'aircraft_quadcopter_drone_v1') {
      assert.equal(classifyUsageCategory(defaultRec, def.category), 'handheld_tool');
    }

    for (const preset of def.presets) {
      const rec = preset.recipe;
      const gen = generateAssetForRecipe(rec, dummyMats, true);
      const wrap = new THREE.Group();
      wrap.add(gen.root);
      const off = groundAssetRootWithOffset(wrap, 0);
      const col = synthesizeColliders(wrap, rec);
      const socks = offsetPartSockets(resolvePartSockets(rec, gen.partSockets, wrap), off);
      const anchors = offsetVrmAnchors(gen.vrmAnchors ?? rec.vrmAnchors, off);
      const audit = runSanityGateAudit(wrap, col, {
        recipe: rec,
        vrmAnchors: anchors,
        partSockets: socks,
      });

      assert.equal(
        audit.overall,
        'PASS',
        `${aid} preset ${preset.id} must pass 7-point Sanity Gate: ${JSON.stringify(audit.checks.filter((c) => c.status !== 'PASS'))}`,
      );
      assert.ok(audit.drawCalls <= 36, `${aid} (${preset.id}) drawCalls (${audit.drawCalls}) must stay <= 36`);
      assert.ok(audit.triangles <= 40000, `${aid} (${preset.id}) triangles (${audit.triangles}) must stay <= 40,000`);

      assert.ok(gen.interactiveBridge, `${aid} (${preset.id}) must expose live HUD interactiveBridge`);
      const snap0 = gen.interactiveBridge!.getState();
      assert.equal(snap0.kind, 'vehicle_control');
      if (snap0.kind === 'vehicle_control') {
        assert.ok(snap0.panelTitle && snap0.panelTitle.length > 3, `${aid} HUD must expose custom panelTitle`);
        assert.ok(snap0.actions.length >= 4, `${aid} HUD must expose >=4 interactive actions`);
        gen.interactiveBridge!.dispatchAction(snap0.actions[0].id);
      }

      // Step live animation + explodeM and verify finite mesh coordinates
      gen.update(0.016, 0.75, 0.28, new THREE.Vector3(0, 0, 0));
      wrap.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const pos = (obj as THREE.Mesh).geometry.getAttribute('position');
          if (pos && pos.count > 0) {
            assert.ok(
              Number.isFinite(pos.getX(0)) && Number.isFinite(pos.getY(0)),
              `${aid} mesh ${obj.name} vertices must remain finite`,
            );
          }
        }
      });
      gen.update(0, 0, 0, new THREE.Vector3());
      gen.dispose();
    }
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('72. VRM multi-percentile anthropometrics (ISO 7250-1), ISO dimensional audit (Golden GP162 robotic chassis, handheld & large craft) & 3D laser caliper gizmos', () => {
  // 1. Multi-percentile VRM anthropometrics (P5 1.53m, VRM 1.0 1.70m, P50 1.755m, P95 1.88m)
  assert.equal(VRM_STATURE_PRESETS.length, 4);
  const vrm170 = computeVrmAnthropometrics(1.7);
  assert.equal(vrm170.statureM, 1.7);
  assert.equal(vrm170.scaleFactor, 1);
  assert.ok(Math.abs(vrm170.eyeHeightM - 1.6) < 0.02);
  assert.ok(Math.abs(vrm170.shoulderAcromionM - 1.37) < 0.02);
  assert.ok(Math.abs(vrm170.kneePoplitealM - 0.435) < 0.02);

  const p5 = computeVrmAnthropometrics(1.53);
  const p95 = computeVrmAnthropometrics(1.88);
  assert.ok(p5.scaleFactor < 1 && p95.scaleFactor > 1.1);
  assert.ok(
    p95.forwardFunctionalReachM > vrm170.forwardFunctionalReachM &&
      vrm170.forwardFunctionalReachM > p5.forwardFunctionalReachM,
  );

  // Verify scaled VRM 1.0 mannequin preserves floor datum in standing pose and exact sit_bone world Y in seated pose
  const vrmAvatar = buildVrmScaleAvatar();
  const seatAnchor = {
    id: 'seat_gp162',
    role: 'sit_bone' as const,
    position: [0, 0.56, -0.04] as [number, number, number],
    rotationEuler: [0, 0, 0] as [number, number, number],
  };

  poseVrmScaleAvatar(vrmAvatar, null, [], [0.95, 0, 0], 1.88);
  assert.ok(Math.abs(vrmAvatar.scale.y - 1.88 / 1.7) < 1e-4, 'Standing P95 VRM must scale uniformly by 1.88 / 1.70');
  assert.equal(vrmAvatar.position.y, 0, 'Standing scaled VRM heels must remain grounded at y = 0');

  poseVrmScaleAvatar(vrmAvatar, seatAnchor, [seatAnchor], [0.95, 0, 0], 1.88);
  vrmAvatar.updateMatrixWorld(true);
  const pelvis = vrmAvatar.getObjectByName('VrmPelvisGroup');
  assert.ok(pelvis, 'VRM avatar must include VrmPelvisGroup');
  const pelvisWorldPos = new THREE.Vector3();
  pelvis!.getWorldPosition(pelvisWorldPos);
  const expectedPelvisWorldY = 0.56 + 0.06 * (1.88 / 1.7);
  assert.ok(
    Math.abs(pelvisWorldPos.y - expectedPelvisWorldY) < 1e-3,
    `Seated P95 VRM pelvis world Y (${pelvisWorldPos.y.toFixed(4)}) must stay planted on seat (${expectedPelvisWorldY.toFixed(4)})`,
  );

  // 2. ISO dimensional calibration audit on Golden GP162 24V Robotic Chassis
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x334155 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x1e293b }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xf59e0b }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0x38bdf8 }),
    maps: {} as never,
    dispose: () => {},
  };

  const gp162Rec = getDefaultCustomAssetRecipe('robo_golden_gp162_chassis_v1');
  const gp162Def = getCustomParametricAsset('robo_golden_gp162_chassis_v1');
  const gp162Gen = generateAssetForRecipe(gp162Rec, dummyMats, true);
  const gp162Wrap = new THREE.Group();
  gp162Wrap.add(gp162Gen.root);
  const gp162Off = groundAssetRootWithOffset(gp162Wrap, 0);
  const gp162Socks = offsetPartSockets(resolvePartSockets(gp162Rec, gp162Gen.partSockets, gp162Wrap), gp162Off);
  const gp162Anchors = offsetVrmAnchors(gp162Gen.vrmAnchors ?? gp162Rec.vrmAnchors, gp162Off);
  const gp162Box = computeSolidAssetBox(gp162Wrap);
  const gp162Size = gp162Box.getSize(new THREE.Vector3());
  const gp162BoundsM = {
    w: gp162Size.x,
    h: gp162Size.y,
    d: gp162Size.z,
    minY: gp162Box.min.y,
  };

  assert.equal(
    classifyIsoCalibrationDomain(gp162Rec, gp162Def?.category, gp162Anchors, gp162BoundsM),
    'robotic_mobility_chassis',
  );
  const gp162Iso = evaluateIsoDimensionalAudit({
    recipe: gp162Rec,
    boundsM: gp162BoundsM,
    vrmAnchors: gp162Anchors,
    vrmStatureM: 1.7,
    categoryHint: gp162Def?.category,
  });
  assert.equal(gp162Iso.domain, 'robotic_mobility_chassis');
  assert.equal(
    gp162Iso.overallStatus,
    'PASS',
    `Golden GP162 robotic chassis must PASS ISO 7176-5 / 21542 / 3691-4 audit: ${JSON.stringify(gp162Iso.checks)}`,
  );
  const widthCheck = gp162Iso.checks.find((c) => c.id === 'iso_7176_5_width_doorway');
  const lengthCheck = gp162Iso.checks.find((c) => c.id === 'iso_7176_5_length_turning');
  assert.ok(
    widthCheck?.status === 'PASS' && gp162Iso.envelope.widthM <= 0.7,
    'GP162 width must fit <= 700 mm ISO 7176-5 envelope',
  );
  assert.ok(
    lengthCheck?.status === 'PASS' && gp162Iso.envelope.depthM <= 1.2,
    'GP162 length must fit <= 1200 mm ISO 7176-5 envelope',
  );
  assert.ok(
    gp162Iso.clearanceGate.fitsGateWidth && gp162Iso.clearanceGate.gateWidthMarginMm >= 100,
    'GP162 must clear 815 mm ISO 21542 doorway with generous margin',
  );

  // Verify domain classification & audit across handheld tool & large vehicle craft
  const drillRec = getDefaultCustomAssetRecipe('tool_cordless_drill_v1');
  const drillBounds = { w: 0.082, h: 0.235, d: 0.195, minY: 0 };
  assert.equal(
    classifyIsoCalibrationDomain(drillRec, 'Tools & Workshop', [], drillBounds),
    'handheld_tool_instrument',
  );
  const drillIso = evaluateIsoDimensionalAudit({
    recipe: drillRec,
    boundsM: drillBounds,
    vrmAnchors: [
      { id: 'grip_r', role: 'hand_grip_r', position: [0, 0.11, -0.02], rotationEuler: [0, 0, 0] },
    ],
    vrmStatureM: 1.7,
    categoryHint: 'Tools & Workshop',
  });
  assert.equal(drillIso.overallStatus, 'PASS');

  const jetRec = getDefaultCustomAssetRecipe('aircraft_b747_jumbo');
  const jetIso = evaluateIsoDimensionalAudit({
    recipe: jetRec,
    boundsM: { w: 64.4, h: 19.4, d: 70.6, minY: 0 },
    vrmAnchors: [],
    vrmStatureM: 1.7,
    categoryHint: 'Aircraft & Space',
  });
  assert.equal(jetIso.domain, 'vehicle_aircraft_vessel');
  assert.equal(jetIso.clearanceGate.standardRef, 'ISO 3691-4 §5.2');

  // 3. Two-point 3D Laser Caliper math, ISO 2768-1 Class m tolerances & preset spans
  assert.equal(getIso2768MediumToleranceMm(4.2), 0.1);
  assert.equal(getIso2768MediumToleranceMm(580), 0.8);
  assert.equal(getIso2768MediumToleranceMm(1700), 1.2);
  assert.equal(formatCalibrationLength(0.5715, 'mm'), '572 mm');
  assert.equal(formatCalibrationLength(0.0425, 'mm'), '42.5 mm');
  assert.equal(formatCalibrationLength(0.5715, 'm'), '0.572 m');
  assert.equal(formatCalibrationLength(0.5715, 'in'), '22.5 in');

  const meas = computeCaliperMeasurement(
    { positionM: [0, 0, 0], label: 'Datum Origin', source: 'surface' },
    { positionM: [0.3, 0.4, 0], label: 'Upper Frame', source: 'surface' },
  );
  assert.ok(Math.abs(meas.distanceM - 0.5) < 1e-6);
  assert.ok(Math.abs(meas.distanceMm - 500) < 1e-3);
  assert.equal(meas.iso2768ToleranceMm, 0.8);
  assert.ok(meas.slopeDeg > 53 && meas.slopeDeg < 53.2);

  const p50Profile = computeVrmAnthropometrics(1.755);
  const spans = buildPresetCaliperSpans(gp162BoundsM, gp162Anchors, gp162Socks, p50Profile);
  assert.ok(spans.length >= 4, 'Preset caliper spans must expose X/Y/Z + VRM stature / seat spans');

  // 4. Headless-safe 3D ISO Dimension Cage, ISO 21542 Doorway Gate & 3D Laser Caliper Gizmo Groups
  const cageGroup = buildIsoDimensionCageGroup({
    boundsM: gp162BoundsM,
    unit: 'mm',
    showDimensionCage: true,
    showClearanceGate: true,
    clearanceGate: gp162Iso.clearanceGate,
    vrmProfile: p50Profile,
    showVrmDatumCallouts: true,
    vrmStandPos: [0.95, 0, 0],
  });
  assert.ok(cageGroup.children.length >= 2, 'ISO dimension cage + doorway gate must populate 3D sub-groups and sprites');

  const caliperGroup = buildCaliperGizmoGroup(spans[0].pointA, spans[0].pointB, 'mm', 1.0);
  assert.ok(caliperGroup.children.length >= 4, '3D laser caliper gizmo must populate reticles, beam, and badge sprite');

  gp162Gen.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('73. Artisan Pizza & Farm-to-Zaa Process Studio (food_artisan_pizza_v1) computes exact 1-tomato sauce yields, breed-specific cow-to-mozzarella chain, 6-stage pipeline, interactive slice pull, and passes 7-point Sanity Gate', () => {
  // 1. 1-Tomato Sauce Yield Calculator across cultivars & preparations
  const marzanoSimmer = computeTomatoSauceYield('san_marzano', 'simmered_marinara', 12);
  assert.equal(marzanoSimmer.cultivar.singleTomatoMassG, 95);
  assert.ok(
    Math.abs(marzanoSimmer.saucePerSingleTomatoG - 62.3) < 0.2,
    `Expected ~62.3g simmered sauce from 1 San Marzano, got ${marzanoSimmer.saucePerSingleTomatoG}`,
  );
  assert.ok(
    marzanoSimmer.pizzaFractionFromOneTomato > 0.65 && marzanoSimmer.pizzaFractionFromOneTomato < 0.74,
    '1 San Marzano DOP (95g) must cover ~69% of a 12" pizza',
  );
  assert.ok(
    marzanoSimmer.slicesCoveredByOneTomato >= 5.3 && marzanoSimmer.slicesCoveredByOneTomato <= 5.8,
    `Expected ~5.5 slices covered by 1 San Marzano, got ${marzanoSimmer.slicesCoveredByOneTomato}`,
  );
  assert.ok(
    marzanoSimmer.tomatoesNeededForOnePizza > 1.35 && marzanoSimmer.tomatoesNeededForOnePizza < 1.55,
    '12" pizza should take ~1.44 San Marzano tomatoes',
  );

  const marzanoRaw = computeTomatoSauceYield('san_marzano', 'raw_neapolitan', 12);
  assert.ok(
    marzanoRaw.saucePerSingleTomatoG > marzanoSimmer.saucePerSingleTomatoG,
    'Raw hand-crushed Neapolitan sauce retains more mass per tomato than simmered marinara',
  );

  const beefsteakSimmer = computeTomatoSauceYield('heirloom_beefsteak', 'simmered_marinara', 12);
  assert.ok(
    beefsteakSimmer.pizzaFractionFromOneTomato > 1.25,
    `1 Heirloom Beefsteak (245g) must make >1 full 12" pizza of sauce, got ${beefsteakSimmer.pizzaFractionFromOneTomato}`,
  );
  assert.ok(beefsteakSimmer.tomatoesNeededForOnePizza < 0.8);
  assert.ok(
    Math.abs(beefsteakSimmer.oneTomatoCoverageArcRad - Math.PI * 2) < 1e-3,
    '3D coverage sector clamps cleanly at full 2π circle',
  );

  const cherrySimmer = computeTomatoSauceYield('sweet_cherry', 'simmered_marinara', 12);
  assert.ok(
    cherrySimmer.slicesCoveredByOneTomato >= 0.8 && cherrySimmer.slicesCoveredByOneTomato <= 1.2,
    `1 Sweet Cherry tomato (18g) should cover ~1 slice, got ${cherrySimmer.slicesCoveredByOneTomato}`,
  );
  assert.ok(cherrySimmer.tomatoesNeededForOnePizza > 8.0);

  // 2. Cow-to-Cheese Dairy Chain tied directly to COW_BREEDS
  const holsteinCheese = computeCowToCheeseYield('holstein', 'fior_di_latte', 12);
  const jerseyCheese = computeCowToCheeseYield('jersey', 'fior_di_latte', 12);
  assert.ok(
    jerseyCheese.cheeseGramsPerLiterMilk > holsteinCheese.cheeseGramsPerLiterMilk,
    `Jersey (5.2% fat) must yield more mozzarella/L (${jerseyCheese.cheeseGramsPerLiterMilk}) than Holstein (${holsteinCheese.cheeseGramsPerLiterMilk})`,
  );
  assert.ok(
    jerseyCheese.milkLitersForOnePizza < holsteinCheese.milkLitersForOnePizza,
    'Jersey milk requires fewer liters per pizza than Holstein milk',
  );
  assert.ok(
    holsteinCheese.pizzasPerCowPerDay > jerseyCheese.pizzasPerCowPerDay,
    `High-volume Holstein (32 L/day -> ${holsteinCheese.pizzasPerCowPerDay} zaas) produces more daily pizzas than Jersey (22 L/day -> ${jerseyCheese.pizzasPerCowPerDay} zaas)`,
  );
  assert.ok(holsteinCheese.wheyByproductLitersPerPizza > 0.9, 'Rennet coagulation must track sweet whey byproduct');

  // 3. Dough formula, nutrition & slice pull/eat state machine
  const dough12 = computeDoughFormula(12, 65, 72);
  assert.equal(dough12.doughBallG, 265);
  assert.ok(dough12.tipo00FlourG > 150 && dough12.waterMl > 95);

  let sim = createInitialPizzaSimState({ stage: 'baked_zaa', pulledSliceIndex: -1 });
  assert.equal(PIZZA_PROCESS_STAGES.length, 6);
  assert.equal(nextPizzaStage('cow_to_cheese'), 'tomato_to_sauce');
  const pullRes = stepPullOrEatPizzaSlice(sim);
  assert.equal(pullRes.next.pulledSliceIndex, 0, 'First pull action lifts a hot slice with cheese stretch');
  assert.equal(pullRes.next.eatenSlices[0], false);
  const eatRes = stepPullOrEatPizzaSlice(pullRes.next);
  assert.equal(eatRes.next.pulledSliceIndex, -1, 'Second action eats the pulled slice');
  assert.equal(eatRes.next.eatenSlices[0], true);
  const nutFull = computePizzaNutritionAndBake(sim);
  const nutAfterEat = computePizzaNutritionAndBake(eatRes.next);
  assert.equal(nutAfterEat.slicesRemaining, 7);
  assert.ok(nutAfterEat.remainingKcal < nutFull.totalPieKcal);

  // 4. Catalog discovery, Quick-Jump search, relationships & 7-point Sanity Gate across all presets
  const catalog = buildProceduralCatalog();
  const zaaHits = searchQuickJumpEntries(catalog, 'pizza', 5);
  assert.ok(zaaHits.some((e) => e.defaultRecipe.customAssetId === PIZZA_MAIN_ASSET_ID));
  const rels = getAssetRelationships(PIZZA_MAIN_ASSET_ID);
  assert.ok(rels.some((r) => r.targetId === 'livestock_cow_v1'), 'Pizza must link directly to Dairy Pasture Cow');
  assert.ok(rels.some((r) => r.targetId === 'veg_tomato'), 'Pizza must link directly to Garden Tomato');
  assert.ok(rels.some((r) => r.targetId === 'heritage_oven_feast_v2'), 'Pizza must link to Heritage Oven');
  assert.ok(rels.some((r) => r.targetId === 'pizza_cow_cheese_vat'), 'Pizza must link to Cow Cheese Vat sub-part');
  assert.ok(rels.some((r) => r.targetId === 'pizza_tomato_sauce_mill'), 'Pizza must link to Tomato Sauce Mill sub-part');

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xd8a566, roughness: 0.72 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0xb92218, roughness: 0.48 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xf7efd8, roughness: 0.34 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.32 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xff5a18, emissive: 0xff5a18 }),
    maps: {} as never,
    dispose: () => {},
  };

  const allPizzaDefs = [ARTISAN_PIZZA_CUSTOM_ASSET, ...PIZZA_SUBPART_CUSTOM_ASSETS];
  assert.equal(PIZZA_SUBPART_ASSET_IDS.length, 2);
  for (const def of allPizzaDefs) {
    for (const preset of def.presets) {
      const gen = generateAssetForRecipe(preset.recipe, dummyMats, true);
      const wrap = new THREE.Group();
      wrap.add(gen.root);
      const off = groundAssetRootWithOffset(wrap, 0);
      const col = synthesizeColliders(wrap, preset.recipe);
      const anchors = offsetVrmAnchors(gen.vrmAnchors ?? preset.recipe.vrmAnchors, off);
      const audit = runSanityGateAudit(wrap, col, { recipe: preset.recipe, vrmAnchors: anchors });
      const summary = audit.checks.map((c) => `${c.id}=${c.status}(${c.detail})`).join(' | ');
      assert.equal(audit.overall, 'PASS', `${def.id}/${preset.id} failed Sanity Gate: ${summary}`);
      assert.ok(audit.drawCalls <= 32, `${def.id}/${preset.id} drawCalls=${audit.drawCalls} must stay <= 32`);
      assert.ok(anchors.length >= 2, `${def.id}/${preset.id} must expose VRM anchors`);
      assert.ok((gen.partSockets?.length ?? 0) >= 1, `${def.id}/${preset.id} must expose PartSockets`);
      gen.dispose();
    }
  }

  // 5. Interactive bridge end-to-end mutations (stage switch, 1-tomato cultivar + 3D coverage arc, cow breed, slice pull/eat)
  const defaultPizzaRec = getDefaultCustomAssetRecipe(PIZZA_MAIN_ASSET_ID);
  const liveGen = generateAssetForRecipe(defaultPizzaRec, dummyMats, true);
  assert.ok(liveGen.interactiveBridge, 'food_artisan_pizza_v1 must expose interactiveBridge');
  const bridge = liveGen.interactiveBridge!;
  let snap = bridge.getState();
  assert.equal(snap.kind, 'pizza_process');
  if (snap.kind === 'pizza_process') {
    assert.equal(snap.stageId, 'baked_zaa');
    assert.equal(snap.pulledSliceIndex, 0, 'Default baked_zaa preset displays 1 hot pulled slice with stretched cheese');
  }
  bridge.dispatchAction('set_tomato_cultivar', 'heirloom_beefsteak');
  bridge.dispatchAction('toggle_one_tomato_coverage');
  bridge.dispatchAction('set_cow_breed', 'jersey');
  bridge.dispatchAction('pull_or_eat_slice'); // eats slice #1
  snap = bridge.getState();
  if (snap.kind === 'pizza_process') {
    assert.equal(snap.tomatoCultivarId, 'heirloom_beefsteak');
    assert.equal(snap.showOneTomatoCoverage, true);
    assert.ok(snap.pizzaPctFromOneTomato > 125);
    assert.equal(snap.cowBreedId, 'jersey');
    assert.equal(snap.slicesRemaining, 7);
  }
  bridge.dispatchAction('set_stage', 'full_farm_to_zaa');
  const benchWrap = new THREE.Group();
  benchWrap.add(liveGen.root);
  groundAssetRootWithOffset(benchWrap, 0);
  const benchCol = synthesizeColliders(benchWrap, defaultPizzaRec);
  const benchAudit = runSanityGateAudit(benchWrap, benchCol, { recipe: defaultPizzaRec });
  assert.equal(benchAudit.overall, 'PASS', 'Live stage transition to full_farm_to_zaa must remain y=0 grounded and pass Sanity Gate');

  liveGen.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('74. Dynamic D3 Macronutrient & Sodium Breakdown (protein, carbohydrates, fats, sodium) tracks stacked pizza layers, farm-origin whey/tomato stoichiometry, 3D sub-part inspection, and D3 SVG layouts', () => {
  const baseSim = createInitialPizzaSimState({
    stage: 'baked_zaa',
    sizeInches: 12,
    toppingStyleId: 'margherita_dop',
    tomatoCultivarId: 'san_marzano',
    saucePrepId: 'simmered_marinara',
    cowBreedId: 'holstein',
    mozzarellaStyle: 'fior_di_latte',
  });

  // 1. Whole-pie vs per-slice vs remaining-pie invariants across Protein (g), Carbs (g), Fats (g), Sodium (mg)
  const whole = computePizzaMacronutrientBreakdown(baseSim, 'whole_pie', 'all');
  const slice = computePizzaMacronutrientBreakdown(baseSim, 'per_slice', 'all');
  assert.equal(whole.nutrients.length, 4);
  assert.deepEqual(
    whole.nutrients.map((n) => n.key),
    ['protein', 'carbs', 'fat', 'sodium'],
  );
  assert.equal(whole.nutrients[0].unit, 'g');
  assert.equal(whole.nutrients[1].unit, 'g');
  assert.equal(whole.nutrients[2].unit, 'g');
  assert.equal(whole.nutrients[3].unit, 'mg');
  assert.equal(whole.nutrients[3].dailyValueTarget, FDA_DAILY_VALUES.sodiumMg);

  // Sum of stacked pie layers equals total whole-pie nutrient amounts
  const layerProteinSum = Number(whole.pieLayers.reduce((a, r) => a + r.proteinG, 0).toFixed(1));
  const layerCarbsSum = Number(whole.pieLayers.reduce((a, r) => a + r.carbsG, 0).toFixed(1));
  const layerFatSum = Number(whole.pieLayers.reduce((a, r) => a + r.fatG, 0).toFixed(1));
  const layerSodiumSum = Math.round(whole.pieLayers.reduce((a, r) => a + r.sodiumMg, 0));
  assert.equal(whole.proteinG, layerProteinSum);
  assert.equal(whole.carbsG, layerCarbsSum);
  assert.equal(whole.fatG, layerFatSum);
  assert.equal(whole.sodiumMg, layerSodiumSum);
  assert.ok(whole.sodiumMg > 1800 && whole.sodiumMg < 3200, `Realistic 12" artisan pizza sodium expected, got ${whole.sodiumMg}mg`);

  // 12" pie has 8 slices -> per-slice calories and sodium are ~1/8 of whole pie
  assert.ok(Math.abs(slice.totalKcal * 8 - whole.totalKcal) <= 16);
  assert.ok(Math.abs(slice.sodiumMg * 8 - whole.sodiumMg) <= 16);

  // Caloric share percentages of Protein + Carbs + Fat sum to 100%, Sodium caloric share is 0%
  const calPctSum =
    whole.nutrients[0].caloricSharePct +
    whole.nutrients[1].caloricSharePct +
    whole.nutrients[2].caloricSharePct;
  assert.equal(calPctSum, 100);
  assert.equal(whole.nutrients[3].caloricSharePct, 0);

  // 2. Parametric manufacturing responsiveness (Pepperoni curing sodium/fat, Quattro Formaggi bianca 0g sauce, Jersey butterfat, Aged NY brine)
  const pepWhole = computePizzaMacronutrientBreakdown(
    { ...baseSim, toppingStyleId: 'cup_char_pepperoni' },
    'whole_pie',
    'all',
  );
  assert.ok(pepWhole.proteinG > whole.proteinG, 'Cup-and-char pepperoni must add cured meat protein');
  assert.ok(pepWhole.fatG > whole.fatG, 'Cup-and-char pepperoni must add lipid fat');
  assert.ok(pepWhole.sodiumMg > whole.sodiumMg + 700, 'Dry-cured pepperoni must increase pie sodium (mg)');

  const biancaWhole = computePizzaMacronutrientBreakdown(
    { ...baseSim, toppingStyleId: 'quattro_formaggi' },
    'whole_pie',
    'sauce',
  );
  assert.equal(biancaWhole.totalMassG, 0, 'Quattro Formaggi Bianca has 0g tomato sauce');
  assert.equal(biancaWhole.sodiumMg, 0);

  const jerseyCheeseOnly = computePizzaMacronutrientBreakdown(
    { ...baseSim, cowBreedId: 'jersey' },
    'whole_pie',
    'cheese',
  );
  const holsteinCheeseOnly = computePizzaMacronutrientBreakdown(baseSim, 'whole_pie', 'cheese');
  assert.ok(
    jerseyCheeseOnly.fatG > holsteinCheeseOnly.fatG,
    'Jersey (5.2% butterfat) mozzarella must carry higher dairy fat than Holstein (3.8%)',
  );

  const agedCheeseOnly = computePizzaMacronutrientBreakdown(
    { ...baseSim, mozzarellaStyle: 'low_moisture_aged' },
    'whole_pie',
    'cheese',
  );
  assert.ok(
    agedCheeseOnly.sodiumMg > holsteinCheeseOnly.sodiumMg,
    'Low-moisture aged NY mozzarella carries higher brine sodium per pie than fresh fior di latte',
  );

  // 3. Farm-origin standalone ingredient inspection (Raw Cow Milk vs Drained Mozzarella lactose drainage; 1 Beefsteak vs 1 Cherry)
  const rawMilkInspect = computePizzaMacronutrientBreakdown(baseSim, 'whole_pie', 'raw_milk');
  assert.ok(
    rawMilkInspect.carbsG > holsteinCheeseOnly.carbsG * 10,
    'Raw cow milk batch contains ~54g lactose before ~94% drains out in sweet whey during rennet coagulation',
  );
  const beefsteakOneTom = computePizzaMacronutrientBreakdown(
    { ...baseSim, tomatoCultivarId: 'heirloom_beefsteak' },
    'whole_pie',
    'single_tomato',
  );
  const cherryOneTom = computePizzaMacronutrientBreakdown(
    { ...baseSim, tomatoCultivarId: 'sweet_cherry' },
    'whole_pie',
    'single_tomato',
  );
  assert.ok(beefsteakOneTom.carbsG > cherryOneTom.carbsG * 5);
  assert.ok(beefsteakOneTom.sodiumMg > cherryOneTom.sodiumMg * 5);

  // 4. 3D Sub-Part partId -> Ingredient Focus mapping & D3 SVG arc/scale verification
  assert.equal(resolvePizzaIngredientFromPartId('dairy_cow_milk_can'), 'raw_milk');
  assert.equal(resolvePizzaIngredientFromPartId('copper_rennet_curd_kettle'), 'cheese');
  assert.equal(resolvePizzaIngredientFromPartId('single_tomato_yield_column'), 'single_tomato');
  assert.equal(resolvePizzaIngredientFromPartId('passaverdure_tomato_food_mill'), 'sauce');
  assert.equal(resolvePizzaIngredientFromPartId('tipo00_fermented_dough_ball'), 'dough');
  assert.equal(resolvePizzaIngredientFromPartId('pizza_cup_char_pepperoni'), 'toppings');

  const pieGen = d3.pie<number>().sort(null);
  const arcGen = d3.arc<d3.PieArcDatum<number>>().innerRadius(25).outerRadius(36);
  const arcs = pieGen([
    slice.nutrients[0].kcalContribution,
    slice.nutrients[1].kcalContribution,
    slice.nutrients[2].kcalContribution,
  ]);
  assert.equal(arcs.length, 3);
  for (const a of arcs) {
    const svgPath = arcGen(a);
    assert.ok(svgPath && svgPath.startsWith('M'), 'D3 arc generator must emit valid SVG path data');
  }
  const xScale = d3.scaleLinear().domain([0, 100]).range([0, 114]).clamp(true);
  assert.ok(xScale(slice.nutrients[3].dailyValuePct) > 0);

  // 5. Live interactiveBridge macro scope/focus actions & upstream 3D station click inspection
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xd8a566 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0xb92218 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xf7efd8 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xff5a18 }),
    maps: {} as never,
    dispose: () => {},
  };
  const rec = getDefaultCustomAssetRecipe(PIZZA_MAIN_ASSET_ID);
  const gen = generateAssetForRecipe(rec, dummyMats, true);
  const bridge = gen.interactiveBridge!;
  bridge.dispatchAction('set_stage', 'cow_to_cheese');
  let st = bridge.getState();
  assert.equal(st.kind, 'pizza_process');
  if (st.kind === 'pizza_process') {
    assert.equal(st.macroFocusId, 'cheese', 'Switching to Stage 1 (cow_to_cheese) auto-focuses cheese macros');
  }
  bridge.dispatchAction('set_macro_scope', 'whole_pie');
  bridge.dispatchAction('set_macro_focus', 'single_tomato');
  st = bridge.getState();
  if (st.kind === 'pizza_process') {
    assert.equal(st.macroScope, 'whole_pie');
    assert.equal(st.macroFocusId, 'single_tomato');
    assert.ok(st.sodiumMg > 1800);
  }

  // Clicking an upstream 3D ingredient mesh (e.g. dairy_cow_milk_can in full_farm_to_zaa) focuses raw_milk without eating a slice
  bridge.dispatchAction('set_stage', 'full_farm_to_zaa');
  let milkMesh: THREE.Object3D | undefined;
  gen.root.traverse((obj) => {
    if (obj.userData?.interactivePart?.partId === 'dairy_cow_milk_can') {
      milkMesh = obj;
    }
  });
  assert.ok(milkMesh, 'full_farm_to_zaa must contain dairy_cow_milk_can mesh');
  const slicesBefore = (bridge.getState() as Extract<typeof st, { kind: 'pizza_process' }>).slicesRemaining;
  bridge.handlePointerHit?.({
    object: milkMesh,
    distance: 0.4,
    point: new THREE.Vector3(0, 0.1, 0),
  });
  const afterClick = bridge.getState();
  if (afterClick.kind === 'pizza_process') {
    assert.equal(afterClick.macroFocusId, 'raw_milk');
    assert.equal(afterClick.slicesRemaining, slicesBefore, 'Inspecting 3D milk can must not eat a pizza slice');
  }

  gen.dispose();
  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('75. G2G Force workspace & Library section curates all 14 weapons + 2 modular attachment kits, Quick-Jump search, and G2G Superyacht armory links', () => {
  // 1. G2G Force Studio Workspace features 100% of the 14 main weapons
  const g2gProfile = getProfessionProfile('g2g_force');
  assert.equal(g2gProfile.id, 'g2g_force');
  assert.equal(g2gProfile.label, 'G2G Force');
  assert.equal(g2gProfile.shortLabel, 'G2G Force');
  assert.equal(g2gProfile.featuredAssets.length, WEAPON_SPECS.length, 'G2G Force bench must feature all 14 weapons');

  const benchIds = new Set(g2gProfile.featuredAssets.map((f) => f.assetId));
  for (const spec of WEAPON_SPECS) {
    assert.ok(benchIds.has(spec.id), `G2G Force bench missing weapon ${spec.id} (${spec.shortLabel})`);
  }

  // 2. G2G Force Library Department contains exclusively all 14 main weapons + 2 attachment kit sub-parts
  assert.equal(getDepartmentForProfession('g2g_force'), 'armory_tactical');
  const g2gDept = LIBRARY_DEPARTMENTS.find((d) => d.id === 'armory_tactical');
  assert.ok(g2gDept, 'Missing armory_tactical department');
  assert.equal(g2gDept.label, 'G2G Force');
  assert.equal(g2gDept.shortLabel, 'G2G Force');

  const catalog = buildProceduralCatalog([]);
  const grouped = groupMainEntriesByDepartment(catalog);
  const g2gSummary = grouped.find((g) => g.department.id === 'armory_tactical');
  assert.ok(g2gSummary, 'Missing G2G Force department summary');
  assert.equal(g2gSummary.count, WEAPON_SPECS.length, 'G2G Force Library section must hold all 14 main weapons');

  const libIds = new Set(g2gSummary.entries.map((e) => e.defaultRecipe.customAssetId));
  for (const spec of WEAPON_SPECS) {
    assert.ok(libIds.has(spec.id), `G2G Force Library section missing weapon ${spec.id}`);
  }

  const firearmKit = catalog.find((e) => e.defaultRecipe.customAssetId === 'wpn_firearm_attachment_kit');
  const sanctuaryKit = catalog.find((e) => e.defaultRecipe.customAssetId === 'wpn_sanctuary_attachment_kit');
  assert.ok(firearmKit && getDepartmentForEntry(firearmKit).id === 'armory_tactical');
  assert.ok(sanctuaryKit && getDepartmentForEntry(sanctuaryKit).id === 'armory_tactical');

  // 3. Typing "g2g force" in Quick-Jump Spotlight or Library Search surfaces all 14 weapons
  const g2gSearchHits = searchQuickJumpEntries(catalog, 'g2g force', 20);
  const hitWeaponIds = new Set(g2gSearchHits.map((e) => e.defaultRecipe.customAssetId));
  for (const spec of WEAPON_SPECS) {
    assert.ok(hitWeaponIds.has(spec.id), `Quick-Jump search for "g2g force" missed ${spec.id}`);
  }

  // 4. Gaming2Gamers Sanctuary Superyacht connects symmetrically with G2G Force weapons
  const yachtLinks = getAssetRelationships('boat_gaming2gamers_yacht_v1');
  assert.ok(yachtLinks.some((r) => r.targetId === 'wpn_scar_tactical'));
  assert.ok(yachtLinks.some((r) => r.targetId === 'wpn_fn_p90_sg1'));
});

test('76. Express Train & Locomotive (Steam Pacific, Shinkansen Bullet, SD70 Diesel) + Passenger Coach pass rail physics, Walschaerts kinematics, 7-point Sanity Gate & Cab HUD bridge', () => {
  assert.equal(TRAIN_STANDARD_GAUGE_M, 1.435, 'Must adhere to 1.435 m Stephenson standard gauge');

  // 1. Exact analytical Walschaerts slider-crank rod span conservation across 360 degrees
  for (let deg = 0; deg < 360; deg += 30) {
    const pose = computeWalschaertsLinkage((deg * Math.PI) / 180, 0.34, 2.35);
    assert.ok(
      Math.abs(pose.mainRodSpanM - 2.35) < 1e-6,
      `Walschaerts main rod drifted at ${deg}°: span=${pose.mainRodSpanM}`,
    );
  }

  // 2. Davis resistance equation: increases with speed, streamlined Bullet has lower drag at 200 km/h
  const dragBullet = computeDavisResistanceKn(200, 120, 2, true);
  const dragFreight = computeDavisResistanceKn(200, 120, 2, false);
  assert.ok(dragBullet < dragFreight, 'Streamlined Shinkansen must have lower aero drag than freight locomotive');
  assert.ok(computeDavisResistanceKn(160, 120, 2, true) > computeDavisResistanceKn(40, 120, 2, true));

  // 3. Westinghouse air brake & throttle acceleration state machine
  let sim = createInitialTrainState('steam_pacific');
  const startSpeed = sim.speedKmh;
  sim = dispatchTrainAction(sim, 'throttle_up').next;
  sim = dispatchTrainAction(sim, 'throttle_up').next;
  for (let i = 0; i < 40; i++) stepTrainSim(sim, 0.05, 1);
  assert.ok(sim.speedKmh > startSpeed, `Throttle notch up must accelerate train (${startSpeed} -> ${sim.speedKmh})`);
  const peakSpeed = sim.speedKmh;

  sim = dispatchTrainAction(sim, 'brake_emergency').next;
  for (let i = 0; i < 40; i++) stepTrainSim(sim, 0.05, 1);
  assert.ok(sim.brakePipePsi < 10, `Emergency brake must vent brake pipe toward 0 PSI (got ${sim.brakePipePsi})`);
  assert.ok(sim.speedKmh < peakSpeed, 'Emergency brake must decelerate locomotive');

  // Shinkansen pantograph lowers -> 0 kV AC traction cutoff
  let bulletSim = createInitialTrainState('bullet_shinkansen');
  assert.equal(bulletSim.catenaryKv, 25.0);
  bulletSim = dispatchTrainAction(bulletSim, 'toggle_pantograph').next;
  for (let i = 0; i < 30; i++) stepTrainSim(bulletSim, 0.05, 1);
  assert.equal(bulletSim.catenaryKv, 0);

  // 4. All 3 Express Train presets + Passenger Coach sub-part pass full 7-point Sanity Gate & Cab HUD actions
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x181d26 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x222730 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd4a348 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x1a2d3d }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xfde68a }),
    maps: {} as never,
    dispose: () => {},
  };

  const trainDef = getCustomParametricAsset('train_locomotive_express_v1');
  assert.equal(trainDef.presets.length, 3, 'Express Train must ship 3 distinct archetypes');

  for (const preset of trainDef.presets) {
    const gen = trainDef.generate(preset.recipe, dummyMats, false);
    const colliders = synthesizeColliders(gen.root, preset.recipe);
    const report = runSanityGateAudit(gen.root, colliders, {
      recipe: preset.recipe,
      vrmAnchors: gen.vrmAnchors,
      partSockets: gen.partSockets,
    });

    assert.equal(
      report.overall,
      'PASS',
      `Train preset ${preset.id} failed Sanity Gate: ${report.checks.map((c) => `${c.id}:${c.status}(${c.detail})`).join(' | ')}`,
    );
    assert.ok(report.drawCalls <= 48, `Train preset ${preset.id} exceeded 48 draw calls: ${report.drawCalls}`);

    // Verify interactive Cab HUD bridge
    const bridge = gen.interactiveBridge!;
    assert.ok(bridge, `${preset.id} must expose interactiveBridge`);
    const st0 = bridge.getState();
    assert.equal(st0.kind, 'train_ops');
    bridge.dispatchAction('blow_horn');
    bridge.dispatchAction('toggle_doors');
    bridge.dispatchAction('toggle_cutaway');
    gen.update(0.05, 0.5, 0, new THREE.Vector3());
    const st1 = bridge.getState();
    assert.equal(st1.kind, 'train_ops');
    if (st1.kind === 'train_ops') {
      assert.equal(st1.doorsOpen, true);
      assert.equal(st1.cutawayOpen, true);
      assert.equal(st1.trackGaugeMm, 1435);
    }

    // Verify standalone Three.js codegen
    const code = trainDef.generateThreeModuleBody(preset.recipe);
    assert.ok(code.includes('1.435'), 'Standalone Three.js codegen must preserve 1.435 m gauge');
    gen.dispose();
  }

  // 5. Modular Express Passenger Coach sub-part passes Sanity Gate & symmetric AAR coupler relationship
  const coachDef = getCustomParametricAsset('train_passenger_coach_v1');
  const coachRecipe = getDefaultCustomAssetRecipe('train_passenger_coach_v1');
  const coachGen = coachDef.generate(coachRecipe, dummyMats, false);
  const coachColliders = synthesizeColliders(coachGen.root, coachRecipe);
  const coachReport = runSanityGateAudit(coachGen.root, coachColliders, {
    recipe: coachRecipe,
    vrmAnchors: coachGen.vrmAnchors,
    partSockets: coachGen.partSockets,
  });
  assert.equal(
    coachReport.overall,
    'PASS',
    `Passenger Coach failed Sanity Gate: ${coachReport.checks.map((c) => `${c.id}:${c.status}(${c.detail})`).join(' | ')}`,
  );
  coachGen.dispose();

  const trainLinks = getAssetRelationships('train_locomotive_express_v1');
  assert.ok(
    trainLinks.some((r) => r.targetId === 'train_passenger_coach_v1' && r.socketId === 'aar_knuckle_coupler'),
    'Express Train must link symmetrically to Passenger Coach via aar_knuckle_coupler',
  );

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('77. Tiger I, Built in Britain ("DAUNTLESS") + 4 modular sub-parts pass progressive cutaway, track loop, 17-pdr ballistics, 7-point Sanity Gate & Commander HUD bridge', async () => {
  const {
    computeCutawayWeights,
    createInitialBritishTigerState,
    dispatchBritishTigerAction,
    sampleTrackLoopPoint,
    stepBritishTigerSim,
  } = await import('./customAssets/armor/britishTigerMath');

  // 1. Progressive 4-stage cutaway staging checks (0% -> 25% -> 50% -> 75% -> 100%)
  const w0 = computeCutawayWeights(0);
  const w50 = computeCutawayWeights(50);
  const w100 = computeCutawayWeights(100);
  assert.equal(w0.fenderPeel01, 0);
  assert.equal(w0.engineDeckPeel01, 0);
  assert.ok(w50.fenderPeel01 >= 0.99 && w50.turretPeel01 >= 0.5, 'At 50% cutaway, fender and turret wall must peel open');
  assert.equal(w100.engineDeckPeel01, 1, 'At 100% cutaway, rear Meteor V12 deck must be fully open');

  // 2. Closed 6-segment Christie track loop spline continuity & finite pitches
  for (let i = 0; i < 84; i++) {
    const pt = sampleTrackLoopPoint(i / 84);
    assert.ok(Number.isFinite(pt.y) && Number.isFinite(pt.z) && Number.isFinite(pt.pitchRad));
    assert.ok(pt.y >= 0.01 && pt.y <= 1.25, `Track link ${i} y out of range: ${pt.y}`);
  }

  // 3. Simulation state: turret traverse, QF 17-pdr firing recoil & Meteor V12 driving
  let sim = createInitialBritishTigerState('scc15_normandy', 0);
  sim = dispatchBritishTigerAction(sim, 'set_turret_deg', '-25').next;
  sim = dispatchBritishTigerAction(sim, 'set_gun_deg', '8').next;
  sim = dispatchBritishTigerAction(sim, 'set_cutaway_pct', '100').next;
  const fireRes = dispatchBritishTigerAction(sim, 'fire_17pdr');
  sim = fireRes.next;
  assert.equal(fireRes.triggerCannon, true);
  assert.equal(sim.shotsFired, 1);
  assert.equal(sim.roundsRemaining, 63);
  sim = dispatchBritishTigerAction(sim, 'toggle_drive').next;
  for (let i = 0; i < 40; i++) stepBritishTigerSim(sim, 0.05);
  assert.ok(sim.turretCurrentDeg < -20, 'Turret must damp smoothly toward -25°');
  assert.ok(sim.cutawayCurrentPct > 95, 'Cutaway must damp smoothly to 100%');
  assert.ok(sim.speedKmh > 15 && sim.meteorRpm > 1500, 'Meteor V12 drive must accelerate speed & RPM');
  assert.ok(sim.trackPhase01 > 0 && sim.wheelAngleRad > 0, 'Track links and Christie wheels must roll');

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x62684c }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x383e2f }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xe8c948 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x1a2d3d }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xffd27a }),
    maps: {} as never,
    dispose: () => {},
  };

  // 4. All 3 British Tiger I main presets pass 7-point Sanity Gate & expose Commander HUD bridge
  const tigerDef = getCustomParametricAsset('tank_tiger_british_v1');
  assert.equal(tigerDef.presets.length, 3);
  for (const preset of tigerDef.presets) {
    const gen = tigerDef.generate(preset.recipe, dummyMats, false);
    const colliders = synthesizeColliders(gen.root, preset.recipe);
    const report = runSanityGateAudit(gen.root, colliders, {
      recipe: preset.recipe,
      vrmAnchors: gen.vrmAnchors,
      partSockets: gen.partSockets,
    });
    assert.equal(
      report.overall,
      'PASS',
      `British Tiger preset ${preset.id} failed Sanity Gate: ${report.checks.map((c) => `${c.id}:${c.status}(${c.detail})`).join(' | ')}`,
    );
    assert.ok(report.drawCalls <= 48, `British Tiger preset ${preset.id} draw calls too high: ${report.drawCalls}`);

    const bridge = gen.interactiveBridge!;
    assert.ok(bridge, `${preset.id} must expose interactiveBridge`);
    const st0 = bridge.getState();
    assert.equal(st0.kind, 'british_tiger_tank');
    bridge.dispatchAction('set_cutaway_pct', '100');
    bridge.dispatchAction('fire_17pdr');
    bridge.dispatchAction('select_detail', 'meteor_v12');
    gen.update(0.05, 0.5, 0, new THREE.Vector3());
    const st1 = bridge.getState();
    assert.equal(st1.kind, 'british_tiger_tank');
    if (st1.kind === 'british_tiger_tank') {
      assert.equal(st1.cutawayPct, 100);
      assert.equal(st1.shotsFired, 1);
      assert.equal(st1.selectedDetailId, 'meteor_v12');
    }
    const code = tigerDef.generateThreeModuleBody(preset.recipe);
    assert.ok(code.includes('DAUNTLESS'), 'Standalone Three.js codegen must reference DAUNTLESS British Tiger');
    gen.dispose();
  }

  // 5. All 4 standalone modular sub-parts pass Sanity Gate & symmetric relationships
  const subpartIds = [
    'tank_qf17pdr_turret_v1',
    'tank_rr_meteor_v12_v1',
    'tank_christie_running_gear_v1',
    'tank_17pdr_ammo_rack_v1',
  ];
  const tigerLinks = getAssetRelationships('tank_tiger_british_v1');
  for (const subId of subpartIds) {
    const subDef = getCustomParametricAsset(subId);
    const subRecipe = getDefaultCustomAssetRecipe(subId);
    const subGen = subDef.generate(subRecipe, dummyMats, false);
    const subColliders = synthesizeColliders(subGen.root, subRecipe);
    const subReport = runSanityGateAudit(subGen.root, subColliders, {
      recipe: subRecipe,
      vrmAnchors: subGen.vrmAnchors,
      partSockets: subGen.partSockets,
    });
    assert.equal(
      subReport.overall,
      'PASS',
      `Sub-part ${subId} failed Sanity Gate: ${subReport.checks.map((c) => `${c.id}:${c.status}(${c.detail})`).join(' | ')}`,
    );
    assert.ok(
      tigerLinks.some((r) => r.targetId === subId),
      `tank_tiger_british_v1 must link symmetrically to ${subId}`,
    );
    subGen.dispose();
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('78. Construction & Home Depot section (28 mains + 5 house sub-parts, 12 sockets, builder profession & Sanity Gate PASS)', () => {
  // 1. Profession & Library department wiring
  const builderProf = getProfessionProfile('builder');
  assert.equal(builderProf.id, 'builder');
  assert.equal(builderProf.primaryLibraryCategory, 'Construction & Home Depot');
  const dept = LIBRARY_DEPARTMENTS.find((d) => d.id === 'construction_hardware');
  assert.ok(dept, 'Missing construction_hardware library department');
  assert.ok(dept.categories.includes('Construction & Home Depot'));

  // 2. Quick-Jump Spotlight search hits for Home Depot terms
  const catalog = buildProceduralCatalog([]);
  assert.ok(
    searchQuickJumpEntries(catalog, 'home depot', 30).some((e) => e.defaultRecipe.customAssetId === 'const_house_kit_v1'),
    'Searching "home depot" must surface Construction & Home Depot assets',
  );
  assert.ok(
    searchQuickJumpEntries(catalog, 'lumber', 10).some((e) => e.defaultRecipe.customAssetId === 'const_lumber_rack_v1'),
    'Searching "lumber" must find const_lumber_rack_v1',
  );
  assert.ok(
    searchQuickJumpEntries(catalog, 'house', 10).some((e) => e.defaultRecipe.customAssetId === 'const_house_kit_v1'),
    'Searching "house" must find const_house_kit_v1',
  );
  assert.ok(
    searchQuickJumpEntries(catalog, 'miter saw', 10).some((e) => e.defaultRecipe.customAssetId === 'const_miter_saw_v1'),
    'Searching "miter saw" must find const_miter_saw_v1',
  );
  assert.ok(
    searchQuickJumpEntries(catalog, 'kitchen', 15).some((e) => e.defaultRecipe.customAssetId === 'const_kitchen_cabinet_v1'),
    'Searching "kitchen" must find const_kitchen_cabinet_v1',
  );
  assert.ok(
    searchQuickJumpEntries(catalog, 'compressor', 10).some((e) => e.defaultRecipe.customAssetId === 'const_air_compressor_v1'),
    'Searching "compressor" must find const_air_compressor_v1',
  );
  assert.ok(
    searchQuickJumpEntries(catalog, 'water heater', 10).some((e) => e.defaultRecipe.customAssetId === 'const_water_heater_v1'),
    'Searching "water heater" must find const_water_heater_v1',
  );
  assert.ok(
    searchQuickJumpEntries(catalog, 'tile saw', 10).some((e) => e.defaultRecipe.customAssetId === 'const_drywall_tile_station_v1'),
    'Searching "tile saw" must find const_drywall_tile_station_v1',
  );
  assert.ok(
    searchQuickJumpEntries(catalog, 'fence', 10).some((e) => e.defaultRecipe.customAssetId === 'const_fence_landscape_v1'),
    'Searching "fence" must find const_fence_landscape_v1',
  );
  assert.ok(
    searchQuickJumpEntries(catalog, 'refrigerator', 10).some((e) => e.defaultRecipe.customAssetId === 'const_kitchen_appliances_v1'),
    'Searching "refrigerator" must find const_kitchen_appliances_v1',
  );
  assert.ok(
    searchQuickJumpEntries(catalog, 'ceiling fan', 10).some((e) => e.defaultRecipe.customAssetId === 'const_lighting_ceiling_fan_v1'),
    'Searching "ceiling fan" must find const_lighting_ceiling_fan_v1',
  );
  assert.ok(
    searchQuickJumpEntries(catalog, 'garage rack', 10).some((e) => e.defaultRecipe.customAssetId === 'const_garage_rack_shelving_v1'),
    'Searching "garage rack" must find const_garage_rack_shelving_v1',
  );
  assert.ok(
    searchQuickJumpEntries(catalog, 'pressure washer', 10).some((e) => e.defaultRecipe.customAssetId === 'const_lawn_pressure_washer_v1'),
    'Searching "pressure washer" must find const_lawn_pressure_washer_v1',
  );
  assert.ok(
    searchQuickJumpEntries(catalog, 'fireplace', 10).some((e) => e.defaultRecipe.customAssetId === 'const_house_fireplace_v1'),
    'Searching "fireplace" must find const_house_fireplace_v1',
  );

  // 3. Deterministic Home Depot Bill of Materials (BOM) & Cost Estimator across Stages 1..5
  const bom1 = computeHouseBillOfMaterials(1, 0);
  const bom3 = computeHouseBillOfMaterials(3, 0);
  const bom5 = computeHouseBillOfMaterials(5, 0);
  assert.equal(bom1.floorAreaSqFt, 358);
  assert.equal(bom1.activeSocketsCount, 2);
  assert.equal(bom3.activeSocketsCount, 8);
  assert.equal(bom5.activeSocketsCount, 12);
  assert.ok(bom1.totalEstimatedUsd < bom3.totalEstimatedUsd && bom3.totalEstimatedUsd < bom5.totalEstimatedUsd);
  assert.equal(bom5.studCount2x4, 124);
  assert.ok(bom5.items.length >= 8);

  // 4. House kit nests 11 sub-parts, exposes 13 complementary PartSockets & live house_builder interactiveBridge
  const houseDef = getCustomParametricAsset('const_house_kit_v1');
  assert.equal(getSubPartsForMainAsset('const_house_kit_v1').length, 11);
  const houseLinks = getAssetRelationships('const_house_kit_v1');
  assert.ok(houseLinks.length >= 40, `Expected >=40 symmetric house links, got ${houseLinks.length}`);

  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xf97316, roughness: 0.45 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x3a3f47, roughness: 0.55 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd1aa76, roughness: 0.65 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xd8eef8, transparent: true, opacity: 0.36 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xfff4d6 }),
    maps: {} as never,
    dispose: () => {},
  };

  // 5. Audit EVERY Construction asset & preset (72 total: 61 main + 11 sub-parts) against the 7-check Sanity Gate!
  const constAssets = getMainCustomAssets()
    .filter((a) => a.id.startsWith('const_'))
    .concat(getSubPartsForMainAsset('const_house_kit_v1'));
  assert.equal(constAssets.length, 72, `Expected 72 const_* assets (61 main + 11 sub-parts), got ${constAssets.length}`);

  const houseGen = houseDef.generate(houseDef.presets[0].recipe, dummyMats, false);
  assert.equal(houseGen.partSockets?.length, 13, 'Modular House Kit must emit 13 complementary PartSockets');
  assert.ok(houseGen.interactiveBridge, 'Modular House Kit must expose live interactiveBridge');
  const initHud = houseGen.interactiveBridge!.getState();
  assert.equal(initHud.kind, 'house_builder');
  if (initHud.kind === 'house_builder') {
    assert.equal(initHud.activeStage, 5);
    assert.equal(initHud.frontDoorOpen, false);
    assert.equal(initHud.cutawayPct, 0);
    assert.equal(initHud.quakeMagnitude, 0);
    assert.equal(initHud.stormCategory, 0);
    assert.equal(initHud.seismicStormRetrofit, false);
    assert.equal(initHud.structuralStatus, 'NOMINAL');
  }
  houseGen.interactiveBridge!.dispatchAction('house_toggle_door');
  houseGen.interactiveBridge!.dispatchAction('house_set_cutaway', '65');
  houseGen.interactiveBridge!.dispatchAction('house_set_stage', '2');
  houseGen.interactiveBridge!.dispatchAction('house_set_quake', '7.9');
  houseGen.interactiveBridge!.dispatchAction('house_set_storm', '3');
  houseGen.update(0.1, 0.2, 0, new THREE.Vector3());
  const stressedHud = houseGen.interactiveBridge!.getState();
  assert.equal(stressedHud.kind, 'house_builder');
  if (stressedHud.kind === 'house_builder') {
    assert.equal(stressedHud.frontDoorOpen, true);
    assert.equal(stressedHud.cutawayPct, 65);
    assert.equal(stressedHud.activeStage, 2);
    assert.equal(stressedHud.quakeMagnitude, 7.9);
    assert.equal(stressedHud.stormCategory, 3);
    assert.equal(stressedHud.structuralStatus, 'CRITICAL_OVERSTRESS');
    assert.equal(stressedHud.gridOnline, false);
    assert.equal(stressedHud.powerStatusLabel, 'GRID OUTAGE (NO BACKUP GEN)');
  }
  houseGen.interactiveBridge!.dispatchAction('house_set_stage', '5');
  houseGen.interactiveBridge!.dispatchAction('house_toggle_retrofit');
  houseGen.update(0.1, 0.4, 0, new THREE.Vector3());
  const retroHud = houseGen.interactiveBridge!.getState();
  assert.equal(retroHud.kind, 'house_builder');
  if (retroHud.kind === 'house_builder') {
    assert.equal(retroHud.seismicStormRetrofit, true);
    assert.equal(retroHud.powerStatusLabel, '24kW STANDBY GEN + ATS ACTIVE');
    assert.ok(
      retroHud.safetyUtilizationPct < (stressedHud.kind === 'house_builder' ? stressedHud.safetyUtilizationPct : 999),
      'Stage 5 ZIP sheathing + Simpson HD3B/H2.5AZ retrofit must sharply reduce structural utilization',
    );
  }
  houseGen.dispose();

  for (const def of constAssets) {
    assert.equal(def.category, 'Construction & Home Depot');
    assert.ok(getAssetRelationships(def.id).length >= 1, `Missing relationship link on ${def.id}`);
    const codeBody = def.generateThreeModuleBody(def.presets[0].recipe);
    assert.ok(codeBody.includes('plinth') && codeBody.includes('hardware'), `Expected multi-part Three.js codegen on ${def.id}`);
    assert.ok(!codeBody.includes('Math.random'), `Three.js codegen on ${def.id} must never use Math.random()`);
    for (const preset of def.presets) {
      const gen = def.generate(preset.recipe, dummyMats, false);
      gen.update(0.016, 0.5, 0, new THREE.Vector3());
      const colliders = synthesizeColliders(gen.root, preset.recipe);
      const report = runSanityGateAudit(gen.root, colliders, {
        recipe: preset.recipe,
        vrmAnchors: gen.vrmAnchors,
        partSockets: gen.partSockets,
      });
      assert.equal(
        report.overall,
        'PASS',
        `Construction preset ${def.id}/${preset.id} failed Sanity Gate: ${report.checks.map((c) => `${c.id}:${c.status}(${c.detail})`).join(' | ')}`,
      );
      assert.ok(report.drawCalls <= 18, `Expected low draw calls on ${def.id}/${preset.id}, got ${report.drawCalls}`);
      gen.dispose();
    }
  }

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('79. Earthquake & Cat-5 Hurricane physics + 35,100-SKU Home Depot 26-Aisle inventory synthesize valid Sanity-Gate 3D assets', () => {
  // 1. Seismic & Hurricane Structural Physics + 24kW ATS Failover + Retrofit BOM
  const bareFrameQuake = evaluateHouseDisasterTelemetry(2, 7.9, 0, false, true);
  assert.equal(bareFrameQuake.structuralStatus, 'CRITICAL_OVERSTRESS');
  assert.ok(bareFrameQuake.interStoryDriftPct > 2.0, 'Unbraced Stage 2 studs in M 7.9 must exceed 2.0% IRC drift limit');
  assert.equal(bareFrameQuake.gridOnline, false);
  assert.equal(bareFrameQuake.powerStatusLabel, 'GRID OUTAGE (NO BACKUP GEN)');
  assert.equal(bareFrameQuake.effectiveLightsPowered, false);

  const retroStage5Quake = evaluateHouseDisasterTelemetry(5, 7.9, 0, true, true);
  assert.ok(
    retroStage5Quake.interStoryDriftPct < bareFrameQuake.interStoryDriftPct * 0.4,
    'ZIP shear walls + Simpson HD3B hold-downs must cut inter-story drift by >60%',
  );
  assert.equal(retroStage5Quake.powerStatusLabel, '24kW STANDBY GEN + ATS ACTIVE');
  assert.equal(retroStage5Quake.effectiveLightsPowered, true);

  const cat5Unretrofitted = evaluateHouseDisasterTelemetry(5, 0, 5, false, true);
  assert.equal(cat5Unretrofitted.windSpeedMph, 170);
  assert.ok(cat5Unretrofitted.roofUpliftLbs > cat5Unretrofitted.trussTieCapacityLbs);
  assert.equal(cat5Unretrofitted.structuralStatus, 'CRITICAL_OVERSTRESS');

  const cat5Retrofitted = evaluateHouseDisasterTelemetry(5, 0, 5, true, true);
  assert.equal(cat5Retrofitted.trussTieCapacityLbs, 16800);
  assert.ok(cat5Retrofitted.roofUpliftLbs < cat5Retrofitted.trussTieCapacityLbs);
  assert.notEqual(cat5Retrofitted.structuralStatus, 'CRITICAL_OVERSTRESS');

  const kin = sampleDisasterKinematics(cat5Retrofitted, 1.35);
  const quakeKin = sampleDisasterKinematics(retroStage5Quake, 1.35);
  assert.ok(Math.abs(quakeKin.groundDx) > 0 || Math.abs(quakeKin.groundDz) > 0);
  assert.ok(kin.rainFallSpeedMps > 12 && kin.rainWindSlopeX > 0.8);

  const bomBase = computeHouseBillOfMaterials(5, 0, false);
  const bomRetro = computeHouseBillOfMaterials(5, 0, true);
  assert.equal(bomRetro.totalEstimatedUsd - bomBase.totalEstimatedUsd, 5480);

  // 2. 35,100-SKU Home Depot 26-Aisle Inventory & 3D Recipe Synthesis
  assert.equal(TOTAL_HOME_DEPOT_SKU_COUNT, 35100);
  assert.equal(HOME_DEPOT_AISLES.length, 26);

  const sampleIndices = [0, 1349, 1350, 18225, 30510, 35099];
  const seenSkuNums = new Set<string>();
  const dummyMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xf97316, roughness: 0.45 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x3a3f47, roughness: 0.55 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd1aa76, roughness: 0.65 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xd8eef8, transparent: true, opacity: 0.36 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xfff4d6 }),
    maps: {} as never,
    dispose: () => {},
  };

  for (const idx of sampleIndices) {
    const sku = getHomeDepotSkuByIndex(idx);
    assert.ok(!seenSkuNums.has(sku.skuNumber), `Duplicate SKU number ${sku.skuNumber}`);
    seenSkuNums.add(sku.skuNumber);
    const recipe = synthesizeRecipeForHomeDepotSku(sku);
    const def = getCustomParametricAsset(recipe.customAssetId);
    assert.equal(def.id, sku.targetAssetId, `SKU ${sku.skuNumber} targeted unregistered asset ${sku.targetAssetId}`);
    const gen = def.generate(recipe, dummyMats, false);
    const colliders = synthesizeColliders(gen.root, recipe);
    const report = runSanityGateAudit(gen.root, colliders, {
      recipe,
      vrmAnchors: gen.vrmAnchors,
      partSockets: gen.partSockets,
    });
    assert.equal(
      report.overall,
      'PASS',
      `Synthesized SKU ${sku.skuNumber} (${def.id}) failed Sanity Gate: ${report.checks.map((c) => `${c.id}:${c.status}(${c.detail})`).join(' | ')}`,
    );
    gen.dispose();
  }

  const searchStrap = searchHomeDepotSkus({ query: 'H2.5AZ', limit: 10 });
  assert.ok(searchStrap.totalMatches >= 9, `Expected >=9 H2.5AZ hurricane strap SKUs, got ${searchStrap.totalMatches}`);
  const searchGen = searchHomeDepotSkus({ query: '24kW', limit: 10 });
  assert.ok(searchGen.totalMatches >= 9, `Expected >=9 24kW standby generator SKUs, got ${searchGen.totalMatches}`);
  const searchSolar = searchHomeDepotSkus({ query: '420W', aisleNumber: 15, limit: 10 });
  assert.ok(searchSolar.totalMatches >= 9, `Expected >=9 420W solar SKUs in Aisle 15, got ${searchSolar.totalMatches}`);

  dummyMats.primary.dispose();
  dummyMats.secondary.dispose();
  dummyMats.accent.dispose();
  dummyMats.glass.dispose();
  dummyMats.emissive.dispose();
});

test('80. 35,100-SKU 3D dimensional scaling, Project Cart BOM, live House procedural locks/vinyl windows/fire/flood/overload detachment/solar circuits, walkableZones & lot_grid manifest', () => {
  const sharedMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xf97316, roughness: 0.45 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x3a3f47, roughness: 0.55 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd1aa76, roughness: 0.65 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xd8eef8, transparent: true, opacity: 0.36 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xfff4d6 }),
    maps: {} as never,
    dispose: () => {},
  };

  // 1. True 3D Dimensional Scaling across 35,100 SKUs (8 ft vs 16 ft lumber & 1-Quart vs 5-Gallon paint)
  const lumber8 = searchHomeDepotSkus({ aisleNumber: 1, query: '8 ft', limit: 5 }).items[0];
  const lumber16 = searchHomeDepotSkus({ aisleNumber: 1, query: '16 ft', limit: 5 }).items[0];
  assert.ok(lumber8 && lumber16, 'Expected 8 ft and 16 ft lumber SKUs in Aisle 01');
  assert.ok(lumber8.realDimsLabel.length > 0 && lumber16.realDimsLabel.length > 0);

  const rec8 = synthesizeRecipeForHomeDepotSku(lumber8);
  const rec16 = synthesizeRecipeForHomeDepotSku(lumber16);
  const gen8 = generateAssetForRecipe(rec8, sharedMats, false);
  const gen16 = generateAssetForRecipe(rec16, sharedMats, false);

  const box8 = computeSolidAssetBox(gen8.root);
  const box16 = computeSolidAssetBox(gen16.root);
  const size8 = box8.getSize(new THREE.Vector3());
  const size16 = box16.getSize(new THREE.Vector3());
  const maxHoriz8 = Math.max(size8.x, size8.z);
  const maxHoriz16 = Math.max(size16.x, size16.z);
  assert.ok(
    maxHoriz16 > maxHoriz8 * 1.45,
    `Expected 16 ft SKU 3D span (${maxHoriz16.toFixed(2)}m) > 1.45x 8 ft SKU span (${maxHoriz8.toFixed(2)}m)`,
  );
  assert.ok(Math.abs(box8.min.y) < 0.015 && Math.abs(box16.min.y) < 0.015, 'Scaled SKUs must re-ground cleanly at y=0');

  for (const [label, rec, gen] of [
    ['8ft Lumber', rec8, gen8],
    ['16ft Lumber', rec16, gen16],
  ] as const) {
    const cols = synthesizeColliders(gen.root, rec);
    const audit = runSanityGateAudit(gen.root, cols, {
      recipe: rec,
      vrmAnchors: gen.vrmAnchors,
      partSockets: gen.partSockets,
    });
    assert.equal(
      audit.overall,
      'PASS',
      `Scaled SKU ${label} failed Sanity Gate: ${audit.checks.map((c) => `${c.id}:${c.status}`).join(',')}`,
    );
    gen.dispose();
  }

  // 2. Project Cart, Contractor Pick-List & CSV Receipt Engine
  let cart = addSkuToCart([], lumber8, 4);
  cart = addSkuToCart(cart, lumber16, 2);
  cart = updateCartItemQty(cart, `sku:${lumber8.skuNumber}`, 6);
  const houseBomBase = computeHouseBillOfMaterials(5, 0, false, {
    windowStyle: 2,
    lockStyle: 2,
    doorStyle: 1,
    solarBatteryInstalled: true,
  });
  cart = importHouseBomToCart(cart, houseBomBase.items);
  const totals = computeProjectCartTotals(cart);
  assert.ok(totals.distinctLines >= 12, `Expected >=12 distinct cart lines, got ${totals.distinctLines}`);
  assert.ok(totals.grandTotalUsd > totals.subtotalUsd, 'Grand total must include estimated tax');
  assert.ok(totals.totalMassLbs > 500, 'Expected realistic contractor load weight in lbs');
  assert.ok(
    totals.aisleGroups.every((g, i, arr) => i === 0 || arr[i - 1]!.aisleNumber <= g.aisleNumber),
    'Aisle pick-list groups must be sorted sequentially by aisle number',
  );
  const csv = formatProjectCartCsv(cart);
  assert.ok(csv.includes('SKU_Number') && csv.includes('GRAND_TOTAL'), 'CSV receipt must contain header and GRAND_TOTAL');

  // 3. Live Procedural House Hardware (Vinyl Windows, Entry Doors, Smart Locks/2K Doorbell), Fire/Flood/Overload & WalkableZones
  const houseRecipe = getDefaultCustomAssetRecipe('const_house_kit_v1');
  assert.ok(houseRecipe, 'Expected default recipe for const_house_kit_v1');
  const houseGen = generateAssetForRecipe(houseRecipe, sharedMats, false);
  const bridge = houseGen.interactiveBridge;
  assert.ok(bridge, 'Expected interactive bridge on const_house_kit_v1');
  const camOrigin = new THREE.Vector3();

  const snap0 = bridge.getState();
  assert.equal(snap0.kind, 'house_builder');
  if (snap0.kind === 'house_builder') {
    const baseUsd = snap0.totalEstimatedUsd;

    // Live architectural hardware swaps
    bridge.dispatchAction('house_set_window_style', '1'); // Casement Crank
    bridge.dispatchAction('house_set_door_style', '2'); // Modern Flush Steel
    bridge.dispatchAction('house_set_lock_style', '2'); // 2K HDR Video Doorbell + Grade-1 Smart Lock
    const snapHw = bridge.getState();
    assert.equal(snapHw.kind, 'house_builder');
    if (snapHw.kind === 'house_builder') {
      assert.equal(snapHw.windowStyle, 1);
      assert.ok(snapHw.windowStyleLabel.includes('Casement'));
      assert.equal(snapHw.doorStyle, 2);
      assert.equal(snapHw.lockStyle, 2);
      assert.ok(snapHw.lockStyleLabel.includes('2K'));
      assert.ok(snapHw.totalEstimatedUsd > baseUsd, 'Upgraded windows + 2K smart lock must update House BOM total');
    }

    // Overload disaster: Cat 5 Hurricane + Wildfire + 1.5m Flood Surge
    bridge.dispatchAction('house_set_storm', '5');
    bridge.dispatchAction('house_set_fire', 'wildfire');
    bridge.dispatchAction('house_set_flood', '1.5');
    for (let step = 0; step < 25; step++) {
      houseGen.update(0.08, (step + 1) * 0.08, 0, camOrigin);
    }
    const snapOverload = bridge.getState();
    assert.equal(snapOverload.kind, 'house_builder');
    if (snapOverload.kind === 'house_builder') {
      assert.ok(
        snapOverload.safetyUtilizationPct >= 100,
        `Expected Cat-5 overload >=100%, got ${snapOverload.safetyUtilizationPct}%`,
      );
      assert.ok(
        snapOverload.roofDetached01 > 0.25,
        `Expected detachable upper roof deck to lift under overload, got ${snapOverload.roofDetached01}`,
      );
      assert.ok(
        snapOverload.waterMainStatus.toUpperCase().includes('SHUTOFF') ||
          snapOverload.waterMainStatus.toUpperCase().includes('CLOSED'),
        `Expected auto-shutoff water main valve during flood/quake, got ${snapOverload.waterMainStatus}`,
      );
      assert.notEqual(snapOverload.fireAlarmStatus, 'Nominal');
    }

    // Retrofit + Rooftop Solar/13.5kWh Battery Microgrid snaps roof back flush & restores off-grid power!
    bridge.dispatchAction('house_toggle_retrofit');
    bridge.dispatchAction('house_toggle_solar');
    bridge.dispatchAction('house_set_fire', 'none');
    bridge.dispatchAction('house_set_flood', '0');
    for (let step = 0; step < 45; step++) {
      houseGen.update(0.08, (step + 26) * 0.08, 0, camOrigin);
    }
    const snapRetro = bridge.getState();
    assert.equal(snapRetro.kind, 'house_builder');
    if (snapRetro.kind === 'house_builder') {
      assert.equal(snapRetro.seismicStormRetrofit, true);
      assert.equal(snapRetro.solarBatteryInstalled, true);
      assert.ok(
        snapRetro.safetyUtilizationPct < 100,
        `Simpson H2.5AZ retrofit must reduce Cat-5 utilization <100%, got ${snapRetro.safetyUtilizationPct}%`,
      );
      assert.ok(
        snapRetro.roofDetached01 <= 0.05,
        `Roof deck must re-seat flush after Simpson retrofit, got ${snapRetro.roofDetached01}`,
      );
    }

    // First-person / keyboard 'E' door toggle
    const doorBefore = snapRetro.kind === 'house_builder' ? snapRetro.frontDoorOpen : false;
    bridge.handleKeyDown?.('e');
    const snapDoor = bridge.getState();
    if (snapDoor.kind === 'house_builder') {
      assert.equal(snapDoor.frontDoorOpen, !doorBefore, "Pressing 'E' must toggle front entry door");
    }
  }

  // Grounded WalkableZones for First-Person & 1.70m VRM Porch-to-Interior Locomotion
  const zones = (houseGen.root.userData.walkableZones ?? []) as WalkableZone[];
  const zoneIds = zones.map((z) => z.id);
  assert.ok(
    zoneIds.includes('house_porch_step') &&
      zoneIds.includes('house_porch_deck') &&
      zoneIds.includes('house_interior_floor'),
    `Expected porch step, porch deck & interior walkable zones, got ${zoneIds.join(',')}`,
  );

  // 4. Multi-Item Lot-Grid & Socket Manifest (`MERAKI_ROBOT_ASSEMBLY_v1.0`)
  const lotAttachment: AttachedAssemblyChild = {
    attachmentId: 'lot_att_1',
    childAssetId: lumber16.targetAssetId,
    childLabel: lumber16.title,
    hostSocketId: 'lot_grid_0_5m',
    hostSocketName: '0.50m Lot Floor Grid',
    childSocketId: 'ground_footprint',
    childSocketName: 'Grounded Base Footprint',
    socketTypeId: 'lot_floor_grid',
    protocol: '0.50m Lot Snap Grid',
    summary: 'Lot floor placement at (4.5m, 2.0m)',
    seed: 1616,
    positionM: [4.5, 0, 2.0],
    quaternion: [0, 0, 0, 1],
    axis: [0, 1, 0],
    distanceErrorM: 0,
    compatible: true,
    placementMode: 'lot_grid',
    lotPositionM: [4.5, 0, 2.0],
    lotYawDeg: 90,
    skuNumber: lumber16.skuNumber,
    priceUsd: lumber16.priceUsd,
    customRecipe: rec16,
  };
  const houseSim = getAssetSimulationProfile(houseRecipe);
  const manifest = buildMachineAssemblyManifest(
    houseRecipe,
    houseGen.partSockets ?? [],
    houseGen.vrmAnchors ?? [],
    [lotAttachment],
    houseSim,
    getAssetPatentReference(houseRecipe, houseSim),
  );
  assert.equal(manifest.attachments.length, 1);
  assert.equal(manifest.attachments[0]?.placementMode, 'lot_grid');
  assert.equal(manifest.attachments[0]?.skuNumber, lumber16.skuNumber);

  houseGen.dispose();
  sharedMats.primary.dispose();
  sharedMats.secondary.dispose();
  sharedMats.accent.dispose();
  sharedMats.glass.dispose();
  sharedMats.emissive.dispose();
});

test('81. Authentic 4x8 Multi-Ply Plywood Sheet, 3D Tongue & Groove Subfloor, ZIP-System OSB & Aisle 02 Semantic SKUs', () => {
  const sharedMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xd8aa72, roughness: 0.75 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x9c6c3e, roughness: 0.8 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xf97316, roughness: 0.5 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xd8eef8, transparent: true, opacity: 0.36 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xfff4d6 }),
    maps: {} as never,
    dispose: () => {},
  };

  const plyDef = getCustomParametricAsset('const_plywood_sheet_v1');
  assert.ok(plyDef.presets.length >= 6, 'Expected >= 6 presets on const_plywood_sheet_v1');

  for (const preset of plyDef.presets) {
    const gen = generateAssetForRecipe(preset.recipe, sharedMats, false);
    const box = computeSolidAssetBox(gen.root);
    const size = box.getSize(new THREE.Vector3());
    assert.ok(Math.abs(box.min.y) < 0.0002, `Preset ${preset.id} must sit grounded at y=0`);
    const cols = synthesizeColliders(gen.root, preset.recipe);
    const audit = runSanityGateAudit(gen.root, cols, {
      recipe: preset.recipe,
      vrmAnchors: gen.vrmAnchors,
      partSockets: gen.partSockets,
    });
    assert.equal(
      audit.overall,
      'PASS',
      `Plywood preset ${preset.id} failed Sanity Gate: ${audit.checks.map((c) => `${c.id}:${c.status}(${c.detail})`).join(' | ')}`,
    );
    if (preset.id === 'sheet_cdx') {
      assert.ok(size.y > 0.017 && size.y < 0.022, `Single 3/4" CDX sheet must be ~19mm thick, got ${size.y.toFixed(4)}m`);
      assert.ok(Math.abs(size.x - 1.219) < 0.02 && Math.abs(size.z - 2.438) < 0.02, 'Single CDX sheet must be 4ft x 8ft');
    }
    if (preset.id === 'sheet_tg_subfloor') {
      // Tongue protrudes ~8mm along -X so total width exceeds square 1.219m sheet
      assert.ok(size.x > 1.224, `3D Tongue & Groove subfloor sheet must include protruding tongue width, got ${size.x.toFixed(4)}m`);
    }
    gen.dispose();
  }

  // Verify Aisle 02 Bays (ZIP OSB, T&G Subfloor, Birch Cabinet, Type-X Drywall, 4x12 Sheet) ALL map to const_plywood_sheet_v1
  const zipSkus = searchHomeDepotSkus({ aisleNumber: 2, query: 'ZIP Shear-Wall OSB', limit: 3 }).items;
  const tgSkus = searchHomeDepotSkus({ aisleNumber: 2, query: 'Tongue-and-Groove Subfloor', limit: 3 }).items;
  const birchSkus = searchHomeDepotSkus({ aisleNumber: 2, query: 'Sanded Birch', limit: 3 }).items;
  const tallDrywall = searchHomeDepotSkus({ aisleNumber: 2, query: 'Ceiling Span Gypsum', limit: 3 }).items;
  assert.ok(zipSkus.length > 0 && tgSkus.length > 0 && birchSkus.length > 0 && tallDrywall.length > 0);

  for (const sku of [zipSkus[0]!, tgSkus[0]!, birchSkus[0]!, tallDrywall[0]!]) {
    assert.equal(sku.targetAssetId, 'const_plywood_sheet_v1', `Aisle 02 sheet SKU ${sku.title} must use const_plywood_sheet_v1`);
    const rec = synthesizeRecipeForHomeDepotSku(sku);
    const gen = generateAssetForRecipe(rec, sharedMats, false);
    const cols = synthesizeColliders(gen.root, rec);
    const audit = runSanityGateAudit(gen.root, cols, {
      recipe: rec,
      vrmAnchors: gen.vrmAnchors,
      partSockets: gen.partSockets,
    });
    assert.equal(audit.overall, 'PASS', `Aisle 02 SKU ${sku.skuNumber} (${sku.title}) failed Sanity Gate`);
    if (sku === tallDrywall[0]) {
      const sz = computeSolidAssetBox(gen.root).getSize(new THREE.Vector3());
      assert.ok(sz.z > 3.55, `4x12 drywall sheet must be 12 ft (~3.66m) long, got ${sz.z.toFixed(2)}m`);
    }
    gen.dispose();
  }

  sharedMats.primary.dispose();
  sharedMats.secondary.dispose();
  sharedMats.accent.dispose();
  sharedMats.glass.dispose();
  sharedMats.emissive.dispose();
});

test('82. Multi-Floor (1–3 Story) Architectural Planning, Modular East/Rear Wings, Floor-Cutaway Isolation & Procedural Room Generation', () => {
  // 1. Pure room schedule, deterministic hash01 room generator & multi-story BOM scaling
  const bom1f = computeHouseBillOfMaterials(5, 0, false, { storyCount: 1, wingMode: 0 });
  assert.equal(bom1f.floorAreaSqFt, 358, 'Default 1F Ranch must remain exact 358 sq ft baseline');
  assert.equal(bom1f.studCount2x4, 124, 'Default 1F Ranch must remain exact 124 2x4 studs baseline');
  assert.equal(bom1f.concreteBags80Lb, 378, 'Default 1F Ranch must remain exact 378 concrete bags baseline');
  assert.equal(bom1f.roomCount, 3);

  const bom2fCol = computeHouseBillOfMaterials(5, 0, false, { storyCount: 2, wingMode: 2 });
  assert.equal(bom2fCol.floorAreaSqFt, 960, `2F Colonial (+Rear Wing) must equal 960 sq ft, got ${bom2fCol.floorAreaSqFt}`);
  assert.ok(bom2fCol.roomCount >= 9, `Expected >=9 room zones in 2F Colonial, got ${bom2fCol.roomCount}`);
  assert.ok(bom2fCol.studCount2x4 > bom1f.studCount2x4 * 2.1, '2F + Rear Wing must scale 2x4 stud takeoff');

  const bom3fEst = computeHouseBillOfMaterials(5, 0, false, { storyCount: 3, wingMode: 3 });
  assert.equal(bom3fEst.floorAreaSqFt, 1475, `3F Grand Estate must equal 1,475 sq ft, got ${bom3fEst.floorAreaSqFt}`);
  assert.ok(bom3fEst.roomCount >= 14, `Expected >=14 room zones in 3F Estate, got ${bom3fEst.roomCount}`);

  // Deterministic procedural room generation via stateless hash01
  const genA = generateProceduralRoomOverrides(3, 3, 99101);
  const genB = generateProceduralRoomOverrides(3, 3, 99101);
  const genC = generateProceduralRoomOverrides(3, 3, 99207);
  assert.deepEqual(genA, genB, 'Procedural room generation must be 100% deterministic for identical seeds');
  assert.notDeepEqual(genA, genC, 'Distinct seeds must synthesize distinct room configurations');

  const schedA = buildHouseRoomSchedule(3, 3, genA);
  assert.ok(schedA.some((s) => s.roomType === 'kitchen'), 'Generated house must include a kitchen');
  assert.ok(schedA.some((s) => s.roomType === 'bath'), 'Generated house must include at least one bath');
  assert.equal(cycleRoomTypeForSlot('f1_east_wing', 'garage'), 'sunroom');

  // Multi-story seismic demand scaling
  const quake1F = evaluateHouseDisasterTelemetry(5, 6.8, 0, false, true, { storyCount: 1, wingMode: 0 });
  const quake3F = evaluateHouseDisasterTelemetry(5, 6.8, 0, false, true, { storyCount: 3, wingMode: 3 });
  assert.ok(quake3F.baseShearKn > quake1F.baseShearKn * 2.0, '3-story massing must amplify seismic base shear');
  assert.ok(quake3F.interStoryDriftPct > quake1F.interStoryDriftPct, '3-story frame must experience higher inter-story drift');

  // 2. Live 3D Interactive Bridge: Plan Presets, Floor-Cutaway Isolation, Room Cycling & Sloped Stair WalkableZones
  const sharedMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xe5e0d5, roughness: 0.76 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x3a3f47, roughness: 0.55 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd1aa76, roughness: 0.65 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xd8eef8, transparent: true, opacity: 0.36 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xfff4d6 }),
    maps: {} as never,
    dispose: () => {},
  };

  const baseRecipe = getDefaultCustomAssetRecipe('const_house_kit_v1');
  assert.ok(baseRecipe);
  const houseGen = generateAssetForRecipe(baseRecipe, sharedMats, false);
  const bridge = houseGen.interactiveBridge;
  assert.ok(bridge);

  const size1F = computeSolidAssetBox(houseGen.root).getSize(new THREE.Vector3());

  // Apply 3-Story Grand Estate preset ('townhome_3f')
  bridge.dispatchAction('house_apply_plan_preset', 'townhome_3f');
  const snap3F = bridge.getState();
  assert.equal(snap3F.kind, 'house_builder');
  if (snap3F.kind === 'house_builder') {
    assert.equal(snap3F.storyCount, 3);
    assert.equal(snap3F.wingMode, 3);
    assert.equal(snap3F.activeFloorView, 'all');
    assert.equal(snap3F.floorAreaSqFt, 1475);
  }

  const size3FAll = computeSolidAssetBox(houseGen.root).getSize(new THREE.Vector3());
  assert.ok(
    size3FAll.y > size1F.y + 4.8,
    `3-story house 3D height (${size3FAll.y.toFixed(2)}m) must exceed 1-story height (${size1F.y.toFixed(2)}m) by ~2 story pitches`,
  );
  assert.ok(size3FAll.x > size1F.x + 2.6, `East Wing must widen 3D X span (${size3FAll.x.toFixed(2)}m vs ${size1F.x.toFixed(2)}m)`);
  assert.ok(size3FAll.z > size1F.z + 2.0, `Rear Wing must deepen 3D Z span (${size3FAll.z.toFixed(2)}m vs ${size1F.z.toFixed(2)}m)`);

  // Verify draw-call budget remains <= 18 even on full 3-story Grand Estate with 14 furnished rooms!
  let meshCount3F = 0;
  houseGen.root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o.visible) meshCount3F++;
  });
  assert.ok(meshCount3F <= 18, `Expected <= 18 draw calls on 3-story Grand Estate, got ${meshCount3F}`);

  // Verify multi-story & sloped-stair WalkableZones
  const zones3F = (houseGen.root.userData.walkableZones ?? []) as WalkableZone[];
  const zIds = zones3F.map((z) => z.id);
  for (const expectedId of [
    'house_stair_f1_f2',
    'house_floor_2',
    'house_stair_f2_f3',
    'house_floor_3',
    'house_terrace_f2',
  ]) {
    assert.ok(zIds.includes(expectedId), `Missing expected multi-story walkableZone ${expectedId} in [${zIds.join(',')}]`);
  }
  const stair12 = zones3F.find((z) => z.id === 'house_stair_f1_f2');
  assert.ok(
    stair12 && typeof stair12.floorYAtMinZ === 'number' && typeof stair12.floorYAtMaxZ === 'number' && stair12.floorYAtMinZ > stair12.floorYAtMaxZ + 2.4,
    'Stair flight F1->F2 must expose sloped floorYAtMinZ > floorYAtMaxZ + 2.4m',
  );

  // Per-floor cutaway isolation ('2' and '1') peels upper floors and roof cleanly!
  bridge.dispatchAction('house_set_floor_view', '2');
  const size3FF2 = computeSolidAssetBox(houseGen.root).getSize(new THREE.Vector3());
  bridge.dispatchAction('house_set_floor_view', '1');
  const size3FF1 = computeSolidAssetBox(houseGen.root).getSize(new THREE.Vector3());
  assert.ok(
    size3FF1.y < size3FF2.y - 2.0 && size3FF2.y < size3FAll.y - 2.0,
    `Floor cutaway must progressively peel stories: F1=${size3FF1.y.toFixed(2)}m < F2=${size3FF2.y.toFixed(2)}m < All=${size3FAll.y.toFixed(2)}m`,
  );

  // Interactive room slot cycling & procedural room layout randomize
  bridge.dispatchAction('house_set_floor_view', 'all');
  bridge.dispatchAction('house_cycle_room', 'f1_east_wing');
  const snapCycled = bridge.getState();
  if (snapCycled.kind === 'house_builder') {
    const eastSlot = snapCycled.roomSchedule.find((s) => s.slotId === 'f1_east_wing');
    assert.equal(eastSlot?.roomType, 'sunroom', 'Cycling f1_east_wing from garage must switch to panoramic sunroom');
  }
  bridge.dispatchAction('house_randomize_rooms');
  const snapRand = bridge.getState();
  if (snapRand.kind === 'house_builder') {
    assert.equal(snapRand.activePlanPreset, 'custom');
    assert.ok(snapRand.lastEvent.includes('bespoke room layout'));
  }

  houseGen.dispose();
  sharedMats.primary.dispose();
  sharedMats.secondary.dispose();
  sharedMats.accent.dispose();
  sharedMats.glass.dispose();
  sharedMats.emissive.dispose();
});

test('83. One-Click Modular Room Preset Templates (Master Bedroom, Kitchen Island, Full Bath, Laundry Suite) & Smart Bay Stamping', () => {
  // 1. Verify all 12 curated one-click room templates exist with calibrated costs & lookup helpers
  assert.equal(HOUSE_ROOM_TEMPLATES.length, 12);
  const tplIds = HOUSE_ROOM_TEMPLATES.map((t) => t.id);
  for (const requiredId of [
    'master_bedroom',
    'kitchen_island',
    'full_bath',
    'great_room',
    'home_office',
    'formal_dining',
    'laundry_suite',
    'sunroom_lounge',
    'home_theater',
    'home_gym',
    'kids_bunk',
    'mudroom_pantry',
  ] as const) {
    assert.ok(tplIds.includes(requiredId), `Missing modular room template ${requiredId}`);
    const spec = getHouseRoomTemplate(requiredId);
    assert.ok(spec && spec.costUsd >= 900, `Invalid spec for template ${requiredId}`);
  }

  // 2. Verify smart canonical bay resolution across 1–3 floors & modular wings + explicit @slotId override
  assert.equal(resolveSmartSlotForRoomTemplate('master_bedroom', 1, 1, 0), 'f1_west_front');
  assert.equal(resolveSmartSlotForRoomTemplate('kitchen_island', 1, 1, 0), 'f1_east_rear');
  assert.equal(resolveSmartSlotForRoomTemplate('kitchen_island', 2, 2, 2), 'f2_east_front');
  assert.equal(resolveSmartSlotForRoomTemplate('full_bath', 2, 2, 2), 'f2_west_rear');
  assert.equal(resolveSmartSlotForRoomTemplate('formal_dining', 1, 2, 2), 'f1_rear_wing');
  assert.equal(resolveSmartSlotForRoomTemplate('sunroom_lounge', 1, 1, 1), 'f1_east_wing');
  assert.equal(resolveSmartSlotForRoomTemplate('laundry_suite', 2, 2, 2), 'f2_east_rear');
  assert.equal(
    resolveSmartSlotForRoomTemplate('master_bedroom', 2, 2, 2, 'f2_rear_wing'),
    'f2_rear_wing',
    'Explicit valid slotId must override default smart zone',
  );

  // 3. Verify BOM finish cost & electrical kW load deltas when upgrading Kitchen -> Kitchen Island
  const baseBom = computeHouseBillOfMaterials(5, 0, false, { storyCount: 1, wingMode: 0 });
  const islandBom = computeHouseBillOfMaterials(5, 0, false, {
    storyCount: 1,
    wingMode: 0,
    roomOverrides: { f1_east_rear: 'kitchen_island' },
  });
  assert.equal(
    islandBom.totalEstimatedUsd - baseBom.totalEstimatedUsd,
    2450 - 1680,
    'Kitchen Island preset must add exact $770 waterfall quartz island & barstool delta to BOM',
  );
  const baseTel = evaluateHouseDisasterTelemetry(5, 0, 0, false, true, { storyCount: 1, wingMode: 0 });
  const islandTel = evaluateHouseDisasterTelemetry(5, 0, 0, false, true, {
    storyCount: 1,
    wingMode: 0,
    roomOverrides: { f1_east_rear: 'kitchen_island' },
  });
  assert.ok(
    islandTel.houseLoadKw > baseTel.houseLoadKw + 0.1,
    'Kitchen Island induction cooktop & pendant lighting must increase live electrical load kW',
  );

  // 4. Verify live 3D interactive stamping (Kitchen Island on F1 + Master Bedroom & Laundry Suite on F2)
  const sharedMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xe5e0d5, roughness: 0.76 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x3a3f47, roughness: 0.55 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd1aa76, roughness: 0.65 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xd8eef8, transparent: true, opacity: 0.36 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xfff4d6 }),
    maps: {} as never,
    dispose: () => {},
  };

  const countVertices = (root: THREE.Object3D): number => {
    let total = 0;
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.visible && m.geometry?.attributes?.position) {
        total += m.geometry.attributes.position.count;
      }
    });
    return total;
  };

  const rec = getDefaultCustomAssetRecipe('const_house_kit_v1');
  const gen = generateAssetForRecipe(rec, sharedMats, false);
  const bridge = gen.interactiveBridge;
  assert.ok(bridge);

  const vertsBeforeIsland = countVertices(gen.root);
  bridge.dispatchAction('house_apply_room_template', 'kitchen_island@auto:1');
  const vertsAfterIsland = countVertices(gen.root);
  assert.ok(
    vertsAfterIsland > vertsBeforeIsland + 120,
    `Stamping Kitchen Island on F1 must synthesize 3D waterfall quartz island, stools & pendants (${vertsBeforeIsland} -> ${vertsAfterIsland} verts)`,
  );

  const st1 = bridge.getState();
  assert.equal(st1.kind, 'house_builder');
  if (st1.kind === 'house_builder') {
    assert.equal(st1.activeRoomTemplate, 'kitchen_island');
    assert.equal(st1.lastStampedSlotId, 'f1_east_rear');
    const slot = st1.roomSchedule.find((s) => s.slotId === 'f1_east_rear');
    assert.equal(slot?.roomType, 'kitchen_island');
    assert.equal(slot?.shortLabel, 'Kitchen Island');
  }

  // Upgrade to 2F Colonial and stamp Laundry Suite explicitly onto f2_east_rear + Full Bath onto f2_east_front
  bridge.dispatchAction('house_apply_plan_preset', 'colonial_2f');
  bridge.dispatchAction('house_apply_room_template', 'laundry_suite@f2_east_rear');
  bridge.dispatchAction('house_apply_room_template', 'master_bedroom@auto:2');
  bridge.dispatchAction('house_apply_room_template', 'full_bath@f2_east_front');

  const st2 = bridge.getState();
  if (st2.kind === 'house_builder') {
    assert.equal(st2.roomSchedule.find((s) => s.slotId === 'f2_east_rear')?.roomType, 'laundry');
    assert.equal(st2.roomSchedule.find((s) => s.slotId === 'f2_west_front')?.roomType, 'primary_bed');
    assert.equal(st2.roomSchedule.find((s) => s.slotId === 'f2_east_front')?.roomType, 'bath');
    assert.equal(st2.lastStampedSlotId, 'f2_east_front');
  }

  let visibleMeshes = 0;
  gen.root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o.visible) visibleMeshes++;
  });
  assert.ok(visibleMeshes <= 18, `Expected <= 18 draw calls with modular room kits, got ${visibleMeshes}`);

  const cols = synthesizeColliders(gen.root, rec);
  const audit = runSanityGateAudit(gen.root, cols, {
    recipe: rec,
    vrmAnchors: gen.vrmAnchors,
    partSockets: gen.partSockets,
  });
  assert.equal(
    audit.overall,
    'PASS',
    `House with modular room preset templates must pass Sanity Gate: ${audit.checks.map((c) => `${c.id}:${c.status}(${c.detail})`).join(' | ')}`,
  );

  gen.dispose();
  sharedMats.primary.dispose();
  sharedMats.secondary.dispose();
  sharedMats.accent.dispose();
  sharedMats.glass.dispose();
  sharedMats.emissive.dispose();
});

test('84. Pure TypeScript PDF 1.4 engineering & BOM report generates valid multi-page binary with xref offsets for both House Builder and generic assemblies', () => {
  const houseRec = getDefaultCustomAssetRecipe('const_house_kit_v1');
  const sharedMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: '#cccccc' }),
    secondary: new THREE.MeshPhysicalMaterial({ color: '#999999' }),
    accent: new THREE.MeshPhysicalMaterial({ color: '#f97316' }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#88ccee', transparent: true, opacity: 0.35 }),
    emissive: new THREE.MeshPhysicalMaterial({ color: '#ffcc66', emissive: '#ffaa33' }),
    maps: {} as never,
    dispose: () => {},
  };
  const houseGen = getCustomParametricAsset('const_house_kit_v1').generate(houseRec, sharedMats, false);
  const houseCols = synthesizeColliders(houseGen.root, houseRec);
  const houseAudit = runSanityGateAudit(houseGen.root, houseCols, {
    recipe: houseRec,
    vrmAnchors: houseGen.vrmAnchors,
    partSockets: houseGen.partSockets,
  });
  const houseSnap = houseGen.interactiveBridge?.getState();
  assert.equal(houseSnap?.kind, 'house_builder');

  const pdfHouse = buildEngineeringPdfReport({
    recipe: houseRec,
    colliders: houseCols,
    sanityGate: houseAudit,
    vrmAnchors: houseGen.vrmAnchors,
    partSockets: houseGen.partSockets,
    houseSnapshot: houseSnap?.kind === 'house_builder' ? houseSnap : null,
    exportedAtIso: '2026-12-24T12:00:00Z',
  });
  const textHouse = new TextDecoder('latin1').decode(pdfHouse.bytes);
  assert.ok(textHouse.startsWith('%PDF-1.4\n'), 'PDF must start with %PDF-1.4 header');
  assert.ok(textHouse.trimEnd().endsWith('%%EOF'), 'PDF must terminate with %%EOF');
  assert.ok(textHouse.includes('xref\n'), 'PDF must include xref offset table');
  assert.ok(pdfHouse.pageCount >= 2, `House Builder PDF should span >= 2 pages, got ${pdfHouse.pageCount}`);
  assert.ok(pdfHouse.byteLength > 4000, 'House Builder PDF must have rich vector content');
  assert.ok(textHouse.includes('Room Schedule') || textHouse.includes('Bill of Materials'), 'PDF must include BOM/Schedule sections');

  // Verify deterministic generation for identical timestamp
  const pdfHouseRepeat = buildEngineeringPdfReport({
    recipe: houseRec,
    colliders: houseCols,
    sanityGate: houseAudit,
    vrmAnchors: houseGen.vrmAnchors,
    partSockets: houseGen.partSockets,
    houseSnapshot: houseSnap?.kind === 'house_builder' ? houseSnap : null,
    exportedAtIso: '2026-12-24T12:00:00Z',
  });
  assert.equal(pdfHouse.byteLength, pdfHouseRepeat.byteLength);

  // Also test generic non-house asset (Horse!)
  const horseRec = getDefaultCustomAssetRecipe('livestock_horse_v1');
  const horseGen = LIVESTOCK_HORSE_CUSTOM_ASSET.generate(horseRec, sharedMats, false);
  const horseCols = synthesizeColliders(horseGen.root, horseRec);
  const horseAudit = runSanityGateAudit(horseGen.root, horseCols, {
    recipe: horseRec,
    vrmAnchors: horseGen.vrmAnchors,
    partSockets: horseGen.partSockets,
  });
  const pdfHorse = buildEngineeringPdfReport({
    recipe: horseRec,
    colliders: horseCols,
    sanityGate: horseAudit,
    vrmAnchors: horseGen.vrmAnchors,
    partSockets: horseGen.partSockets,
    exportedAtIso: '2026-12-24T12:00:00Z',
  });
  const textHorse = new TextDecoder('latin1').decode(pdfHorse.bytes);
  assert.ok(textHorse.startsWith('%PDF-1.4\n'));
  assert.ok(textHorse.trimEnd().endsWith('%%EOF'));
  assert.ok(pdfHorse.pageCount >= 1);

  houseGen.dispose();
  horseGen.dispose();
  sharedMats.primary.dispose();
  sharedMats.secondary.dispose();
  sharedMats.accent.dispose();
  sharedMats.glass.dispose();
  sharedMats.emissive.dispose();
});

test('85. Studio lighting Kelvin color ramp and preset lighting override defaults cover all presets cleanly', () => {
  const warmHex = kelvinToHexColor(3000);
  const coolHex = kelvinToHexColor(7800);
  const warmR = (warmHex >> 16) & 0xff;
  const warmB = warmHex & 0xff;
  const coolR = (coolHex >> 16) & 0xff;
  const coolB = coolHex & 0xff;
  assert.ok(warmR > warmB, `3000K warm light must be red-dominant (r=${warmR}, b=${warmB})`);
  assert.ok(coolB >= coolR, `7800K cool light must be blue/neutral-dominant (r=${coolR}, b=${coolB})`);

  for (const preset of STUDIO_LIGHTING_PRESETS) {
    const d = getPresetLightingDefaults(preset.id);
    assert.ok(d.keyElevationDeg >= 10 && d.keyElevationDeg <= 85, `Preset ${preset.id} elevation out of range`);
    assert.ok(d.shadowSoftness >= 0.5 && d.shadowSoftness <= 12, `Preset ${preset.id} shadowSoftness out of range`);
    assert.ok(d.shadowIntensity > 0 && d.shadowIntensity <= 1.25, `Preset ${preset.id} shadowIntensity out of range`);
    assert.ok([1024, 2048, 4096].includes(d.shadowMapSize));
  }
});

test('86. Procedural Articulated Horse (livestock_horse_v1) ships 5 breeds, 2-bone IK solver, 6 gaits, tack toggle, VRM rider sockets, <= 18 draw calls, and passes Sanity Gate', () => {
  assert.equal(LIVESTOCK_HORSE_CUSTOM_ASSET.id, 'livestock_horse_v1');
  assert.equal(LIVESTOCK_HORSE_CUSTOM_ASSET.presets.length, 5);
  assert.equal(HORSE_BREED_ORDER.length, 5);
  assert.equal(HORSE_GAIT_ORDER.length, 6);
  assert.equal(classifyUsageCategory(getDefaultCustomAssetRecipe('livestock_horse_v1'), 'Livestock & Ranch'), 'vehicle_or_mount');

  // Verify analytical 2-bone IK law-of-cosines reach & NaN safety
  const ik = solveHorseLegIk(-0.92, 0.05, 0.49, 0.48, -1);
  assert.ok(Number.isFinite(ik.upperPitchRad) && Number.isFinite(ik.lowerPitchRad));
  const seg1Len = Math.hypot(ik.jointY, ik.jointZ);
  const seg2Len = Math.hypot(ik.ankleY - ik.jointY, ik.ankleZ - ik.jointZ);
  assert.ok(Math.abs(seg1Len - 0.49) < 0.005, `Upper segment length drift: ${seg1Len}`);
  assert.ok(Math.abs(seg2Len - 0.48) < 0.005, `Lower segment length drift: ${seg2Len}`);

  // Verify all 6 gait modes produce finite poses and rear pitches chest upward (< 0)
  for (const g of HORSE_GAIT_ORDER) {
    const p = sampleHorseGaitPose(g, 0.35);
    assert.equal(p.legTargets.length, 4);
    assert.ok(Number.isFinite(p.bodyBobY) && Number.isFinite(p.bodyPitchRad));
    if (g === 'rear') {
      assert.ok(p.bodyPitchRad < -0.2, `Rear gait must lift chest skyward (pitch=${p.bodyPitchRad})`);
    }
  }

  const sharedMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: '#cccccc' }),
    secondary: new THREE.MeshPhysicalMaterial({ color: '#999999' }),
    accent: new THREE.MeshPhysicalMaterial({ color: '#e59a38' }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#88ccee', transparent: true, opacity: 0.35 }),
    emissive: new THREE.MeshPhysicalMaterial({ color: '#ffcc66', emissive: '#ffaa33' }),
    maps: {} as never,
    dispose: () => {},
  };

  for (const preset of LIVESTOCK_HORSE_CUSTOM_ASSET.presets) {
    const gen = LIVESTOCK_HORSE_CUSTOM_ASSET.generate(preset.recipe, sharedMats, false);
    const cols = synthesizeColliders(gen.root, preset.recipe);
    const audit = runSanityGateAudit(gen.root, cols, {
      recipe: preset.recipe,
      vrmAnchors: gen.vrmAnchors,
      partSockets: gen.partSockets,
    });
    assert.equal(
      audit.overall,
      'PASS',
      `livestock_horse_v1/${preset.id} failed Sanity Gate: ${audit.checks.map((c) => `${c.id}:${c.status}(${c.detail})`).join(' | ')}`,
    );
    assert.ok(audit.drawCalls <= 18, `livestock_horse_v1/${preset.id} drawCalls=${audit.drawCalls} must stay <= 18`);
    const roles = new Set((gen.vrmAnchors ?? []).map((a) => a.role));
    for (const r of ['sit_bone', 'hand_grip_l', 'hand_grip_r', 'foot_rest_l', 'foot_rest_r', 'look_target']) {
      assert.ok(roles.has(r as never), `Missing VRM rider socket role ${r}`);
    }
    gen.dispose();
  }

  // Test interactive bridge actions + live Western horn toggle + head-locked forelock
  const rec = getDefaultCustomAssetRecipe('livestock_horse_v1');
  const gen = LIVESTOCK_HORSE_CUSTOM_ASSET.generate(rec, sharedMats, false);
  const bridge = gen.interactiveBridge!;
  const saddleLeather = gen.root.getObjectByName('HorseSaddleLeatherMesh') as THREE.Mesh;
  assert.ok(saddleLeather && saddleLeather.isMesh, 'HorseSaddleLeatherMesh must exist');
  saddleLeather.geometry.computeBoundingBox();
  const baySaddleMaxY = saddleLeather.geometry.boundingBox!.max.y;
  bridge.dispatchAction('horse_set_breed', 'palomino_quarter');
  saddleLeather.geometry.computeBoundingBox();
  const westernSaddleMaxY = saddleLeather.geometry.boundingBox!.max.y;
  assert.ok(
    westernSaddleMaxY > baySaddleMaxY + 0.04,
    `Switching to palomino_quarter must raise Western saddle horn (${baySaddleMaxY} -> ${westernSaddleMaxY})`,
  );

  const maneMesh = gen.root.getObjectByName('HorseManeMesh') as THREE.Mesh;
  assert.ok(maneMesh && maneMesh.isMesh, 'HorseManeMesh must exist');
  const manePos = maneMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
  const tipIdx = manePos.count - 1;
  const forelockTipX0 = manePos.getX(tipIdx);
  bridge.dispatchAction('horse_set_neck_bend', '0.75');
  const zeroWind = new THREE.Vector3();
  for (let s = 0; s < 20; s++) {
    gen.update(1 / 60, (s + 1) / 60, 0, zeroWind);
  }
  const forelockTipX1 = manePos.getX(tipIdx);
  assert.ok(
    Math.abs(forelockTipX1 - forelockTipX0) > 0.04,
    `Forelock tip must track headPivot yaw rigidly (${forelockTipX0} -> ${forelockTipX1})`,
  );

  bridge.dispatchAction('horse_set_breed', 'chestnut_clydesdale');
  bridge.dispatchAction('horse_set_gait', 'gallop');
  bridge.dispatchAction('horse_toggle_saddle');
  bridge.dispatchAction('horse_pet');
  bridge.dispatchAction('horse_feed_apple');
  const st = bridge.getState();
  assert.equal(st.kind, 'livestock_horse');
  if (st.kind === 'livestock_horse') {
    assert.equal(st.breedId, 'chestnut_clydesdale');
    assert.equal(st.gaitId, 'gallop');
    assert.equal(st.saddleMounted, false);
    assert.equal(st.petsGiven, 1);
    assert.equal(st.treatsFed, 1);
  }

  gen.dispose();
  sharedMats.primary.dispose();
  sharedMats.secondary.dispose();
  sharedMats.accent.dispose();
  sharedMats.glass.dispose();
  sharedMats.emissive.dispose();
});

test('87. Horse neck & jaw chamfering, Taubin subdivision smoothing, seam-welded normals, and live spine muscle bulge / skin tension physics', () => {
  // 1. Verify Taubin ring-grid smoothing preserves cylinder volume while smoothing axial kinks & keeping periodic seam watertight
  const nRings = 10;
  const radialSegs = 16;
  const stride = radialSegs + 1;
  const pos = new Float32Array(nRings * stride * 3);
  for (let i = 0; i < nRings; i++) {
    const r = i === 5 ? 0.24 : 0.18; // Deliberate sharp ridge at ring 5
    for (let j = 0; j <= radialSegs; j++) {
      const th = (j / radialSegs) * Math.PI * 2;
      const o = (i * stride + j) * 3;
      pos[o] = Math.cos(th) * r;
      pos[o + 1] = i * 0.1;
      pos[o + 2] = Math.sin(th) * r;
    }
  }
  const ridgeBefore = Math.hypot(pos[(5 * stride) * 3], pos[(5 * stride) * 3 + 2]);
  applyTaubinRingGridSmoothing(pos, nRings, radialSegs, 4, 0.36, -0.38, 1);
  const ridgeAfter = Math.hypot(pos[(5 * stride) * 3], pos[(5 * stride) * 3 + 2]);
  assert.ok(ridgeAfter < ridgeBefore - 0.008 && ridgeAfter > 0.175, `Expected chamfered Taubin smoothing without collapse: ${ridgeBefore} -> ${ridgeAfter}`);
  for (let i = 0; i < nRings; i++) {
    const a = (i * stride) * 3;
    const b = (i * stride + radialSegs) * 3;
    assert.equal(pos[a], pos[b], `Seam X mismatch on ring ${i}`);
    assert.equal(pos[a + 1], pos[b + 1], `Seam Y mismatch on ring ${i}`);
    assert.equal(pos[a + 2], pos[b + 2], `Seam Z mismatch on ring ${i}`);
  }

  // 2. Verify pure cervical spine muscle bulge & asymmetric lateral skin tension biomechanics
  const physCollected = createNeckPhysicsState(0.85, 0);
  physCollected.exertion = 0.85;
  physCollected.skinTension01 = 0.82;
  const physExtended = createNeckPhysicsState(-0.75, 0);
  physExtended.exertion = 0.85;
  physExtended.skinTension01 = 0.82;

  const dorsalCollected = evaluateNeckMuscleDeformation(0.5, Math.PI * 0.5, physCollected, 1.0);
  const dorsalExtended = evaluateNeckMuscleDeformation(0.5, Math.PI * 0.5, physExtended, 1.0);
  assert.ok(
    dorsalCollected.deltaRy > dorsalExtended.deltaRy + 0.008,
    `Collected arch must bulge dorsal splenius crest more than extended gallop (${dorsalCollected.deltaRy} vs ${dorsalExtended.deltaRy})`,
  );

  const physBendRight = createNeckPhysicsState(0.1, 0.8);
  physBendRight.exertion = 0.5;
  const concaveRightFlank = evaluateNeckMuscleDeformation(0.45, Math.PI, physBendRight, 1.0); // cos=-1 (-X right concave)
  const convexLeftFlank = evaluateNeckMuscleDeformation(0.45, 0, physBendRight, 1.0); // cos=+1 (+X left convex)
  assert.ok(
    concaveRightFlank.deltaRx > convexLeftFlank.deltaRx + 0.015,
    `Concave bend side must bulge while convex side pulls taut (${concaveRightFlank.deltaRx} vs ${convexLeftFlank.deltaRx})`,
  );

  // Verify spring-damper converges smoothly toward gallop target without NaN
  const dynPhys = createNeckPhysicsState(0, 0);
  const gallopPose = sampleHorseGaitPose('gallop', 0.2);
  const gallopTarget = computeNeckPoseTargets('gallop', gallopPose, 0.2, 0, 0, 1.0, 0, 0);
  for (let step = 0; step < 60; step++) {
    stepNeckPhysics(dynPhys, gallopTarget, 1 / 60);
  }
  assert.ok(Number.isFinite(dynPhys.flexion) && dynPhys.flexion < -0.1, `Gallop spring should extend neck forward (flexion=${dynPhys.flexion})`);
  assert.ok(dynPhys.skinTension01 > 0.45, `Gallop should raise skin tension (${dynPhys.skinTension01})`);
  const tipGallop = evaluateNeckSpineFrame(1.0, dynPhys);
  assert.ok(tipGallop.dz > 0.01, `Gallop extension should push poll forward (+Z), got dz=${tipGallop.dz}`);

  // 3. Verify live HorseNeckMesh vertex deformation & periodic seam-welded normals under pose + gait shifts
  const sharedMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: '#cccccc' }),
    secondary: new THREE.MeshPhysicalMaterial({ color: '#999999' }),
    accent: new THREE.MeshPhysicalMaterial({ color: '#e59a38' }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#88ccee', transparent: true, opacity: 0.35 }),
    emissive: new THREE.MeshPhysicalMaterial({ color: '#ffcc66', emissive: '#ffaa33' }),
    maps: {} as never,
    dispose: () => {},
  };
  const rec = getDefaultCustomAssetRecipe('livestock_horse_v1');
  const gen = LIVESTOCK_HORSE_CUSTOM_ASSET.generate(rec, sharedMats, false);
  const neckMesh = gen.root.getObjectByName('HorseNeckMesh') as THREE.Mesh;
  assert.ok(neckMesh && neckMesh.isMesh, 'HorseNeckMesh must exist');
  const nGeo = neckMesh.geometry;
  const nRingsNeck = nGeo.userData.nRings as number;
  const radialSegsNeck = nGeo.userData.radialSegs as number;
  assert.ok(nRingsNeck >= 25 && radialSegsNeck >= 32, `Neck must be high-res chamfered & subdivided (${nRingsNeck}x${radialSegsNeck})`);

  const posAttr = nGeo.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = nGeo.getAttribute('normal') as THREE.BufferAttribute;
  const restCopy = new Float32Array(posAttr.array as Float32Array);

  // Dispatch pose adjustment & rear gait and step update loop
  gen.interactiveBridge!.dispatchAction('horse_set_neck_flexion', '0.85');
  gen.interactiveBridge!.dispatchAction('horse_set_neck_bend', '0.65');
  gen.interactiveBridge!.dispatchAction('horse_set_gait', 'rear');
  const zeroWind = new THREE.Vector3();
  for (let k = 0; k < 35; k++) {
    gen.update(1 / 60, k / 60, 0, zeroWind);
  }

  let maxDelta = 0;
  for (let i = 0; i < posAttr.count; i++) {
    const o = i * 3;
    const d = Math.hypot(
      posAttr.array[o] - restCopy[o],
      posAttr.array[o + 1] - restCopy[o + 1],
      posAttr.array[o + 2] - restCopy[o + 2],
    );
    assert.ok(Number.isFinite(d), 'Deformed neck vertex must be finite');
    if (d > maxDelta) maxDelta = d;
  }
  assert.ok(maxDelta > 0.04, `Expected visible neck spine + muscle deformation (>4cm), got ${(maxDelta * 100).toFixed(2)}cm`);

  // Verify periodic UV seam normals remain perfectly welded after live deformation
  const neckStride = radialSegsNeck + 1;
  for (let i = 0; i < nRingsNeck; i++) {
    const a = i * neckStride;
    const b = i * neckStride + radialSegsNeck;
    const dot =
      normAttr.getX(a) * normAttr.getX(b) +
      normAttr.getY(a) * normAttr.getY(b) +
      normAttr.getZ(a) * normAttr.getZ(b);
    assert.ok(dot > 0.9999, `Neck seam normal split at ring ${i}: dot=${dot}`);
  }

  const st = gen.interactiveBridge!.getState();
  assert.equal(st.kind, 'livestock_horse');
  if (st.kind === 'livestock_horse') {
    assert.equal(st.neckFlexion, 0.85);
    assert.equal(st.neckBend, 0.65);
    assert.ok(st.neckMuscleBulge01 > 0.5, `Expected high muscle bulge during collected rear (${st.neckMuscleBulge01})`);
    assert.ok(st.neckSkinTension01 > 0.5, `Expected high skin tension during collected rear (${st.neckSkinTension01})`);
  }

  gen.dispose();
  sharedMats.primary.dispose();
  sharedMats.secondary.dispose();
  sharedMats.accent.dispose();
  sharedMats.glass.dispose();
  sharedMats.emissive.dispose();
});

test('88. Home Construction Expansion: 10 new structural & architectural home parts (30 presets) pass Sanity Gate, mate with House Kit & map Home Depot SKUs', () => {
  const newSubpartIds = [
    'const_house_floor_joist_v1',
    'const_house_gable_dormer_v1',
    'const_house_exterior_siding_v1',
  ] as const;
  const newMainIds = [
    'const_lvl_steel_beam_v1',
    'const_sliding_patio_door_v1',
    'const_gutter_soffit_v1',
    'const_attic_vent_cupola_v1',
    'const_crawlspace_sump_v1',
    'const_trim_millwork_pack_v1',
    'const_chimney_chase_cap_v1',
  ] as const;

  for (const subId of newSubpartIds) {
    assert.equal(getParentMainAssetId(subId), 'const_house_kit_v1', `${subId} must nest under const_house_kit_v1`);
  }

  const sharedMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xf97316, roughness: 0.45 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x3a3f47, roughness: 0.55 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd1aa76, roughness: 0.65 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xd8eef8, transparent: true, opacity: 0.36 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xfff4d6 }),
    maps: {} as never,
    dispose: () => {},
  };

  const zeroWind = new THREE.Vector3();
  const allNewIds = [...newSubpartIds, ...newMainIds];
  assert.equal(allNewIds.length, 10);

  for (const id of allNewIds) {
    const def = getCustomParametricAsset(id);
    assert.equal(def.category, 'Construction & Home Depot');
    assert.equal(def.presets.length, 3, `${id} must expose 3 distinct architectural/structural presets`);
    assert.ok(getAssetRelationships(id).length >= 1, `${id} must register cross-object relationships`);

    // Verify complementary PartSocket mating with Modular House Kit (`const_house_kit_v1`)
    const hostRec = def.presets[0]!.recipe;
    const hostSocks = resolvePartSockets(hostRec);
    const mates = findCompatibleMatesForAsset(hostRec, hostSocks);
    assert.ok(
      mates.some((m) => m.targetId === 'const_house_kit_v1' && m.exactSocketMatch),
      `${id} must mate mechanically with const_house_kit_v1 via an exact complementary PartSocket`,
    );

    for (const preset of def.presets) {
      const gen = def.generate(preset.recipe, sharedMats, false);
      gen.update(0.05, 0.8, 0, zeroWind);
      const colliders = synthesizeColliders(gen.root, preset.recipe);
      const report = runSanityGateAudit(gen.root, colliders, {
        recipe: preset.recipe,
        vrmAnchors: gen.vrmAnchors,
        partSockets: gen.partSockets,
      });
      assert.equal(
        report.overall,
        'PASS',
        `New home construction preset ${id}/${preset.id} failed Sanity Gate: ${report.checks.map((c) => `${c.id}:${c.status}(${c.detail})`).join(' | ')}`,
      );
      assert.ok(report.drawCalls <= 8, `Expected <= 8 batched draw calls on ${id}/${preset.id}, got ${report.drawCalls}`);

      // Verify whirlybird turbine preset spins continuously
      if (preset.id === 'vent_whirlybird_turbine') {
        assert.equal(gen.needsContinuousLoop, true, 'Whirlybird turbine must enable continuous animation loop');
        const rotor = gen.root.getObjectByName('attic_whirlybird_rotor');
        assert.ok(rotor, 'Whirlybird turbine must expose attic_whirlybird_rotor group');
        const y0 = rotor!.rotation.y;
        gen.update(0.25, 1.05, 0, zeroWind);
        assert.ok(rotor!.rotation.y > y0 + 0.5, 'Whirlybird rotor must spin smoothly on update(dt)');
      }
      gen.dispose();
    }
  }

  // Verify Home Depot SKU bay routing to the newly added dedicated 3D parts
  const gutterSkus = searchHomeDepotSkus({ aisleNumber: 8, query: 'K-Style Aluminum Eaves Gutter', limit: 2 }).items;
  const sumpSkus = searchHomeDepotSkus({ aisleNumber: 10, query: 'Submersible Storm Sump Pump', limit: 2 }).items;
  const skylightSkus = searchHomeDepotSkus({ aisleNumber: 7, query: 'Roof Deck Curbed Skylight', limit: 2 }).items;
  const frenchSkus = searchHomeDepotSkus({ aisleNumber: 6, query: 'Patio French Door', limit: 2 }).items;
  assert.equal(gutterSkus[0]?.targetAssetId, 'const_gutter_soffit_v1');
  assert.equal(sumpSkus[0]?.targetAssetId, 'const_crawlspace_sump_v1');
  assert.equal(skylightSkus[0]?.targetAssetId, 'const_house_gable_dormer_v1');
  assert.equal(frenchSkus[0]?.targetAssetId, 'const_sliding_patio_door_v1');

  sharedMats.primary.dispose();
  sharedMats.secondary.dispose();
  sharedMats.accent.dispose();
  sharedMats.glass.dispose();
  sharedMats.emissive.dispose();
});

test('89. Real-time load-bearing stud stress concentration glow & color grading + Modular CMU masonry walls with steel rebar sockets', () => {
  // 1. Pure Tributary Gravity Transfer, King/Jack Stress Concentration Factor (Kt = 1.32) & Color-Grading Ramp
  assert.equal(HOUSE_HEAVY_LOAD_CATALOG.length, 5);
  for (const item of HOUSE_HEAVY_LOAD_CATALOG) {
    assert.ok(getHouseHeavyLoadSpec(item.id)?.massKg === item.massKg);
  }

  const colRest = sampleStudStressColorRgb(0.0);
  const colAmber = sampleStudStressColorRgb(0.5);
  const colCrimson = sampleStudStressColorRgb(0.96);
  assert.ok(colAmber[0] > colRest[0] && colCrimson[0] >= colAmber[0], 'Red channel must ramp up from SPF pine toward critical crimson');
  assert.ok(colCrimson[2] < colRest[2] * 0.35, 'Critical stud color must grade from warm wood to saturated crimson');

  const testStuds = [
    { id: 0, floor: 1 as const, x: -1.55, z: 1.25, yCenter: 1.38, height: 2.32, role: 'stud' as const },
    { id: 1, floor: 1 as const, x: -1.55, z: 1.25, yCenter: 1.38, height: 2.32, role: 'king_jack' as const },
    { id: 2, floor: 1 as const, x: 2.95, z: -2.25, yCenter: 1.38, height: 2.32, role: 'stud' as const },
    { id: 3, floor: 2 as const, x: -1.55, z: 1.25, yCenter: 4.08, height: 2.32, role: 'stud' as const },
    { id: 4, floor: 3 as const, x: -1.55, z: 1.25, yCenter: 6.78, height: 2.32, role: 'stud' as const },
  ];

  const evalF2Skid = evaluateLoadBearingStudStress(
    testStuds,
    [
      {
        uid: 'heavy_1',
        itemId: 'cmu_pallet_skid',
        label: 'CMU Block Skid',
        floor: 2,
        slotId: 'f2_west_front',
        zoneLabel: 'F2 Front-West',
        x: -1.55,
        z: 1.25,
        massKg: 780,
      },
    ],
    {
      storyCount: 3,
      wingMode: 0,
    },
  );
  const sF1Regular = evalF2Skid.perStud[0]!;
  const sF1Trimmer = evalF2Skid.perStud[1]!;
  const sF1Far = evalF2Skid.perStud[2]!;
  const sF2Above = evalF2Skid.perStud[3]!;
  const sF3Top = evalF2Skid.perStud[4]!;

  assert.ok(sF1Regular.stress01 > sF1Far.stress01 + 0.2, 'F1 stud directly beneath F2 CMU skid must receive concentrated tributary stress');
  assert.ok(sF1Regular.glow01 > 0.05 && sF1Far.glow01 === 0, 'Directly loaded stud must emit hotspot glow while distant stud emits zero glow');
  assert.ok(sF1Trimmer.stressPsi > sF1Regular.stressPsi * 1.2, 'Rough-opening king/jack trimmer stud must amplify stress concentration (Kt = 1.32)');
  assert.ok(sF1Regular.stressPsi > sF2Above.stressPsi + 120, 'F2 floor load must transfer downward into F1 studs, not F2 wall studs above F2 deck');
  assert.equal(sF3Top.glow01, 0, 'F3 studs must remain unstressed by an F2 floor load');

  // 2. Live 3D House Kit: Upper-floor heavy item placement, auto-story upgrade, Stress X-Ray, vertex color grading & additive glow mesh
  const sharedMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0xf97316, roughness: 0.45 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x3a3f47, roughness: 0.55 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd1aa76, roughness: 0.65 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xd8eef8, transparent: true, opacity: 0.36 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xfff4d6 }),
    maps: {} as never,
    dispose: () => {},
  };
  const zeroWind = new THREE.Vector3();

  const houseRec = getDefaultCustomAssetRecipe('const_house_kit_v1');
  const houseGen = generateAssetForRecipe(houseRec, sharedMats, false);
  const bridge = houseGen.interactiveBridge!;

  const glowBefore = houseGen.root.getObjectByName('house_stud_stress_glow') as THREE.Mesh | undefined;
  assert.ok(glowBefore && glowBefore.isMesh, 'house_stud_stress_glow mesh must be mounted in frameGroup');
  assert.equal(glowBefore!.visible, false, 'Additive stud stress glow mesh must stay hidden at rest when unstressed');

  let defaultVisibleMeshes = 0;
  houseGen.root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o.visible) defaultVisibleMeshes++;
  });
  assert.ok(defaultVisibleMeshes <= 18, `Default Modular House visible mesh budget must remain <= 18, got ${defaultVisibleMeshes}`);

  // Place CMU Block Skid on F2 and Cast-Iron Tub on F3
  bridge.dispatchAction('house_place_heavy_item', 'cmu_pallet_skid@2');
  bridge.dispatchAction('house_place_heavy_item', 'cast_iron_tub@3');
  houseGen.update(0.05, 0.4, 0, zeroWind);

  const snapLoaded = bridge.getState();
  assert.equal(snapLoaded.kind, 'house_builder');
  if (snapLoaded.kind === 'house_builder') {
    assert.equal(snapLoaded.storyCount, 3, 'Placing F3 heavy load must auto-upgrade house to 3 stories');
    assert.equal(snapLoaded.stressXrayEnabled, true, 'Placing heavy load must auto-engage Framing Stress X-Ray view');
    assert.equal(snapLoaded.upperFloorHeavyItems.length, 2);
    assert.ok(snapLoaded.stressedStudCount >= 4, `Expected >=4 glowing stressed load-bearing studs, got ${snapLoaded.stressedStudCount}`);
    assert.ok(snapLoaded.peakStudStressPsi > 320, `Expected elevated peak compressive stud stress PSI, got ${snapLoaded.peakStudStressPsi}`);
    assert.ok(snapLoaded.upperHeavyLbs > 2500, `Expected >2,500 lb upper heavy load total, got ${snapLoaded.upperHeavyLbs}`);
  }

  const studsAfter = houseGen.root.getObjectByName('house_load_bearing_studs') as THREE.Mesh;
  const glowAfter = houseGen.root.getObjectByName('house_stud_stress_glow') as THREE.Mesh;
  const heavyGroup = houseGen.root.getObjectByName('house_upper_heavy_loads') as THREE.Group;
  assert.ok(studsAfter && glowAfter && heavyGroup);
  assert.equal(glowAfter.visible, true, 'Additive stud hotspot glow mesh must turn visible under upper-floor heavy loads');
  assert.ok(heavyGroup.children.length > 0, 'Composite 3D heavy load meshes must render on upper floors');

  const studColors = studsAfter.geometry.getAttribute('color') as THREE.BufferAttribute;
  const glowColors = glowAfter.geometry.getAttribute('color') as THREE.BufferAttribute;
  let maxGlowR = 0;
  let minStudBlue = 1;
  for (let i = 0; i < glowColors.count; i++) {
    maxGlowR = Math.max(maxGlowR, glowColors.getX(i));
    minStudBlue = Math.min(minStudBlue, studColors.getZ(i));
  }
  assert.ok(maxGlowR > 0.25, `Expected bright red/amber additive hotspot glow on stressed studs, got maxGlowR=${maxGlowR}`);
  assert.ok(minStudBlue < 0.14, `Expected stressed stud vertex color to grade away from pale pine toward amber/orange/crimson (minB=${minStudBlue})`);

  // Clear placed HUD heavy loads -> glow hides cleanly
  bridge.dispatchAction('house_clear_heavy_items');
  houseGen.update(0.05, 0.6, 0, zeroWind);
  const glowCleared = houseGen.root.getObjectByName('house_stud_stress_glow') as THREE.Mesh;
  assert.equal(glowCleared.visible, false, 'Clearing upper-floor heavy items must turn off stud stress glow');

  // Verify external sibling 3D asset detection inside shared `assetRoot` at upper-floor elevation
  const mockAssetRoot = new THREE.Group();
  mockAssetRoot.add(houseGen.root);
  const externalSafe = new THREE.Group();
  externalSafe.position.set(-1.5, 3.05, 1.2);
  externalSafe.userData.massKg = 720;
  const safeBox = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.9, 0.8), sharedMats.secondary);
  safeBox.position.set(0, 0.45, 0);
  externalSafe.add(safeBox);
  mockAssetRoot.add(externalSafe);
  mockAssetRoot.updateMatrixWorld(true);

  houseGen.update(0.05, 0.85, 0, zeroWind);
  const snapExt = bridge.getState();
  if (snapExt.kind === 'house_builder') {
    assert.ok(snapExt.stressedStudCount > 0, 'External heavy 3D asset placed at F2 elevation in assetRoot must trigger live stud stress');
  }
  assert.equal((houseGen.root.getObjectByName('house_stud_stress_glow') as THREE.Mesh).visible, true);
  safeBox.geometry.dispose();
  houseGen.dispose();

  // 3. Modular Masonry Framing & Cinder Block (CMU) Wall Assemblies + Steel Rebar Socket Snapping
  const masonryIds = [
    'const_house_cmu_wall_v1',
    'const_cmu_pilaster_corner_v1',
    'const_masonry_arch_frame_v1',
  ] as const;

  assert.equal(getParentMainAssetId('const_house_cmu_wall_v1'), 'const_house_kit_v1');

  for (const id of masonryIds) {
    const def = getCustomParametricAsset(id);
    assert.equal(def.presets.length, 3);
    assert.ok(getAssetRelationships(id).length >= 2, `${id} must expose >= 2 relationship links`);
    for (const preset of def.presets) {
      const gen = def.generate(preset.recipe, sharedMats, false);
      const socks = gen.partSockets ?? [];
      assert.ok(
        socks.some((s) => s.socketId === 'rebar_dowel_splice' && s.role === 'plug') &&
          socks.some((s) => s.socketId === 'rebar_dowel_splice' && s.role === 'receptacle'),
        `${id}/${preset.id} must emit complementary plug & receptacle steel rebar sockets (rebar_dowel_splice)`,
      );
      assert.ok(
        socks.some((s) => s.socketId === 'cmu_course_bed_joint' && s.role === 'flange'),
        `${id}/${preset.id} must emit cmu_course_bed_joint flange socket`,
      );

      const cols = synthesizeColliders(gen.root, preset.recipe);
      const audit = runSanityGateAudit(gen.root, cols, {
        recipe: preset.recipe,
        vrmAnchors: gen.vrmAnchors,
        partSockets: gen.partSockets,
      });
      assert.equal(
        audit.overall,
        'PASS',
        `${id}/${preset.id} failed Sanity Gate: ${audit.checks.map((c) => `${c.id}:${c.status}(${c.detail})`).join(' | ')}`,
      );
      assert.ok(audit.drawCalls <= 6, `Expected <= 6 draw calls on ${id}/${preset.id}, got ${audit.drawCalls}`);

      // Verify explodeM lifts internal steel rebar cage cleanly for anatomical inspection
      gen.update(0.016, 0.5, 0.25, zeroWind);
      let rebarLifted = false;
      gen.root.traverse((o) => {
        if (o.name.includes('rebar') || o.name.includes('steel')) {
          if (o.position.y > 0.1) rebarLifted = true;
        }
      });
      assert.ok(rebarLifted, `${id}/${preset.id} must lift steel rebar cage during explodeM inspection`);
      gen.dispose();
    }
  }

  // Verify exact steel rebar PartSocket snapping: CMU Cinder Block Wall (`plug`) -> Rebar Starter Mat (`receptacle`)
  const rebarMatGen = getCustomParametricAsset('const_rebar_form_v1').generate(
    getDefaultCustomAssetRecipe('const_rebar_form_v1'),
    sharedMats,
    false,
  );
  const cmuWallGen = getCustomParametricAsset('const_house_cmu_wall_v1').generate(
    getDefaultCustomAssetRecipe('const_house_cmu_wall_v1'),
    sharedMats,
    false,
  );
  const hostRebarRec = rebarMatGen.partSockets!.find((s) => s.socketId === 'rebar_dowel_splice' && s.role === 'receptacle');
  const guestCmuPlug = cmuWallGen.partSockets!.find((s) => s.socketId === 'rebar_dowel_splice' && s.role === 'plug');
  assert.ok(hostRebarRec && guestCmuPlug, 'Expected complementary rebar_dowel_splice pair on rebar mat & CMU wall');
  assert.equal(checkPartSocketCompatibility(hostRebarRec!, guestCmuPlug!).compatible, true);

  const snapXform = computePartSocketSnapTransform(
    hostRebarRec!,
    guestCmuPlug!,
  );
  assert.ok(snapXform.distanceErrorM < 1e-4, `Expected sub-0.1mm rebar dowel splice snap error, got ${snapXform.distanceErrorM}`);
  rebarMatGen.dispose();
  cmuWallGen.dispose();

  // Verify Home Depot Aisle 03 & Aisle 04 SKU routing to CMU & Rebar Masonry assemblies
  const cmuSku = searchHomeDepotSkus({ aisleNumber: 3, query: 'Hollow CMU Block', limit: 3 }).items[0];
  const bondSku = searchHomeDepotSkus({ aisleNumber: 3, query: 'Bond-Beam Seismic Grout Block', limit: 2 }).items[0];
  const cornerBarSku = searchHomeDepotSkus({ aisleNumber: 4, query: '90-Degree Pre-Bent Footing Corner Bar', limit: 2 }).items[0];
  const epoxyRodSku = searchHomeDepotSkus({ aisleNumber: 4, query: 'Epoxy Threaded Seismic Foundation Anchor Rod', limit: 2 }).items[0];
  assert.ok(cmuSku && bondSku && cornerBarSku && epoxyRodSku);
  assert.ok(['const_house_cmu_wall_v1', 'const_cmu_pilaster_corner_v1'].includes(cmuSku!.targetAssetId));
  assert.equal(bondSku!.targetAssetId, 'const_cmu_pilaster_corner_v1');
  assert.equal(cornerBarSku!.targetAssetId, 'const_cmu_pilaster_corner_v1');
  assert.equal(epoxyRodSku!.targetAssetId, 'const_masonry_arch_frame_v1');

  sharedMats.primary.dispose();
  sharedMats.secondary.dispose();
  sharedMats.accent.dispose();
  sharedMats.glass.dispose();
  sharedMats.emissive.dispose();
});

test('90. Enhanced House Architectural Logic, Fink Truss Framing, 12 Room Suites, Exterior/Attic Upgrades & 4 Standalone House Suites', () => {
  const sharedMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x8a9199, roughness: 0.72 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x383d47, roughness: 0.55 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xc9a15b, roughness: 0.38 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xd8eef8, transparent: true, opacity: 0.36 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xfff4d6 }),
    maps: {} as never,
    dispose: () => {},
  };
  const zeroWind = new THREE.Vector3();

  // 1. Verify standalone Fink Roof Truss sub-part grounds at y=0 without overhanging rafter tails below bottom chord
  const trussDef = getCustomParametricAsset('const_house_roof_truss_v1');
  const trussGen = trussDef.generate(trussDef.presets[0]!.recipe, sharedMats, false);
  const trussBox = computeSolidAssetBox(trussGen.root);
  assert.ok(Math.abs(trussBox.min.y) < 1e-3, `Fink roof truss must ground flush at y=0, got ${trussBox.min.y}`);
  // Height from bottom of 0.11m bottom chord to ridge gusset apex (1.38m rise + apex gusset) must stay tightly bounded (~1.38..1.45m, zero overhanging tails)
  const trussH = trussBox.max.y - trussBox.min.y;
  assert.ok(trussH >= 1.35 && trussH <= 1.50, `Fink roof truss height must stay cleanly bounded without protruding struts, got ${trussH}`);
  trussGen.dispose();

  // 2. Verify Modular House Kit supports all 12 room templates, upper-floor Home Gym stud stress, and 3 exterior/attic upgrades
  const houseDef = getCustomParametricAsset('const_house_kit_v1');
  const houseGen = houseDef.generate(houseDef.presets[1]!.recipe, sharedMats, false); // Cutaway Framing & MEP preset
  const bridge = houseGen.interactiveBridge!;
  const initState = bridge.getState();
  assert.equal(initState.kind, 'house_builder');
  const baseUsd = initState.kind === 'house_builder' ? initState.totalEstimatedUsd : 0;

  // Toggle Backyard Pergola & BBQ (+$4,250), Fold-Down Attic Ladder (+$680), and Yard & Fence (+$2,890)
  bridge.dispatchAction('house_toggle_patio_pergola');
  bridge.dispatchAction('house_toggle_attic_ladder');
  bridge.dispatchAction('house_toggle_yard_landscape');
  const upgradedState = bridge.getState();
  assert.equal(upgradedState.kind, 'house_builder');
  if (upgradedState.kind === 'house_builder') {
    assert.equal(upgradedState.patioPergolaInstalled, true);
    assert.equal(upgradedState.atticLadderOpen, true);
    assert.equal(upgradedState.yardLandscapeInstalled, true);
    assert.equal(
      upgradedState.totalEstimatedUsd - baseUsd,
      4250 + 680 + 2890,
      'Exterior pergola, attic ladder & yard landscape upgrades must add exact $7,820 BOM delta',
    );
  }

  // Upgrade to 2 stories and stamp the 4 new room templates (`home_theater`, `home_gym`, `kids_bunk`, `mudroom_pantry`)
  bridge.dispatchAction('house_set_stories', '2');
  bridge.dispatchAction('house_apply_room_template', 'home_theater@f1_west_front');
  bridge.dispatchAction('house_apply_room_template', 'mudroom_pantry@f1_west_rear');
  bridge.dispatchAction('house_apply_room_template', 'home_gym@f2_west_front');
  bridge.dispatchAction('house_apply_room_template', 'kids_bunk@f2_east_rear');
  houseGen.update(0.016, 0.4, 0, zeroWind);

  const customRoomsState = bridge.getState();
  assert.equal(customRoomsState.kind, 'house_builder');
  if (customRoomsState.kind === 'house_builder') {
    const types = customRoomsState.roomSchedule.map((r) => r.roomType);
    assert.ok(types.includes('theater'), 'Expected Home Theater in room schedule');
    assert.ok(types.includes('pantry'), 'Expected Butler Pantry in room schedule');
    assert.ok(types.includes('gym'), 'Expected Home Gym in room schedule');
    assert.ok(types.includes('bunk_room'), 'Expected Kids Bunk Room in room schedule');
    assert.ok(
      customRoomsState.upperHeavyLbs >= 600 && customRoomsState.stressedStudCount > 0,
      'Upper-floor Home Gym power rack & plate stack must activate load-bearing stud stress concentration',
    );
  }

  // Audit full upgraded cutaway house against Sanity Gate & draw-call budget
  const houseCols = synthesizeColliders(houseGen.root, houseDef.presets[1]!.recipe);
  const houseAudit = runSanityGateAudit(houseGen.root, houseCols, {
    recipe: houseDef.presets[1]!.recipe,
    vrmAnchors: houseGen.vrmAnchors,
    partSockets: houseGen.partSockets,
  });
  assert.equal(
    houseAudit.overall,
    'PASS',
    `Upgraded cutaway house failed Sanity Gate: ${houseAudit.checks.map((c) => `${c.id}:${c.status}(${c.detail})`).join(' | ')}`,
  );
  assert.ok(houseAudit.drawCalls <= 18, `Expected <= 18 draw calls on upgraded house, got ${houseAudit.drawCalls}`);

  // Reset restores clean baseline flags
  bridge.dispatchAction('house_reset');
  const resetState = bridge.getState();
  if (resetState.kind === 'house_builder') {
    assert.equal(resetState.patioPergolaInstalled, false);
    assert.equal(resetState.atticLadderOpen, false);
    assert.equal(resetState.yardLandscapeInstalled, false);
  }
  houseGen.dispose();

  // 3. Audit all 4 new standalone procedural house suites (12 presets total), VRM 1.0 anchors, explodeM & PartSockets
  const suiteIds = [
    'const_house_appliance_suite_v1',
    'const_house_bath_shower_suite_v1',
    'const_house_media_hearth_set_v1',
    'const_house_patio_pergola_v1',
  ] as const;

  for (const id of suiteIds) {
    const def = getCustomParametricAsset(id);
    assert.equal(def.presets.length, 3, `${id} must expose 3 distinct presets`);
    for (const preset of def.presets) {
      const gen = def.generate(preset.recipe, sharedMats, false);
      const cols = synthesizeColliders(gen.root, preset.recipe);
      const audit = runSanityGateAudit(gen.root, cols, {
        recipe: preset.recipe,
        vrmAnchors: gen.vrmAnchors,
        partSockets: gen.partSockets,
      });
      assert.equal(
        audit.overall,
        'PASS',
        `${id}/${preset.id} failed Sanity Gate: ${audit.checks.map((c) => `${c.id}:${c.status}(${c.detail})`).join(' | ')}`,
      );
      assert.ok(audit.drawCalls <= 6, `Expected <= 6 draw calls on ${id}/${preset.id}, got ${audit.drawCalls}`);

      if (id === 'const_house_media_hearth_set_v1' || id === 'const_house_patio_pergola_v1') {
        const sit = gen.vrmAnchors?.find((a) => a.id === 'sit_bone');
        assert.ok(
          sit && sit.position[1] >= 0.42 && sit.position[1] <= 0.54,
          `${id}/${preset.id} must expose ergonomic VRM 1.0 sit_bone in [0.42, 0.54]m, got ${sit?.position[1]}`,
        );
      } else {
        const interact = gen.vrmAnchors?.find((a) => a.id === 'interact_point');
        assert.ok(interact, `${id}/${preset.id} must expose VRM 1.0 interact_point`);
      }

      // Verify multi-tier explodeM separates upper hardware/canopy tier
      gen.update(0.016, 0.5, 0.30, zeroWind);
      let tierSeparated = false;
      gen.root.traverse((o) => {
        if (o.name.includes('tier') && o.position.y > 0.1) {
          tierSeparated = true;
        }
      });
      assert.ok(tierSeparated, `${id}/${preset.id} must separate upper construction tier during explodeM inspection`);
      gen.dispose();
    }
  }

  // 4. Verify Home Depot SKU routing in Aisles 11, 18, 19, 20 & 26 to the 4 new standalone house suites
  const tubSku = searchHomeDepotSkus({ aisleNumber: 11, query: 'Freestanding Sculpted Soaking Tub', limit: 2 }).items[0];
  const chandelierSku = searchHomeDepotSkus({ aisleNumber: 18, query: 'Brushed-Brass & Frosted-Glass Chandelier', limit: 2 }).items[0];
  const islandSku = searchHomeDepotSkus({ aisleNumber: 19, query: 'Butcher-Block Island', limit: 2 }).items[0];
  const hoodSku = searchHomeDepotSkus({ aisleNumber: 20, query: 'Range Hood', limit: 2 }).items[0];
  const pergolaSku = searchHomeDepotSkus({ aisleNumber: 26, query: 'Patio Pergola Kit', limit: 2 }).items[0];
  assert.equal(tubSku?.targetAssetId, 'const_house_bath_shower_suite_v1');
  assert.equal(chandelierSku?.targetAssetId, 'const_house_media_hearth_set_v1');
  assert.equal(islandSku?.targetAssetId, 'const_house_appliance_suite_v1');
  assert.equal(hoodSku?.targetAssetId, 'const_house_appliance_suite_v1');
  assert.equal(pergolaSku?.targetAssetId, 'const_house_patio_pergola_v1');

  // Synthesize & audit one of the new SKUs end-to-end with skuScaleXYZ
  const pergolaRecipe = synthesizeRecipeForHomeDepotSku(pergolaSku!);
  const pergolaDef = getCustomParametricAsset(pergolaSku!.targetAssetId);
  const pergolaGen = pergolaDef.generate(pergolaRecipe, sharedMats, false);
  const pergolaCols = synthesizeColliders(pergolaGen.root, pergolaRecipe);
  const pergolaAudit = runSanityGateAudit(pergolaGen.root, pergolaCols, {
    recipe: pergolaRecipe,
    vrmAnchors: pergolaGen.vrmAnchors,
    partSockets: pergolaGen.partSockets,
  });
  assert.equal(pergolaAudit.overall, 'PASS');
  pergolaGen.dispose();

  sharedMats.primary.dispose();
  sharedMats.secondary.dispose();
  sharedMats.accent.dispose();
  sharedMats.glass.dispose();
  sharedMats.emissive.dispose();
});

test('91. Hyper-Realism Quality Pass: MeshPhysicalMaterial Suite, Meter-Scale Triplanar UVs, Micro-AO & Architectural Micro-Craft', () => {
  // 1. Verify MeshPhysicalMaterial calibration & WebGPU Stage-06 safe physical parameters
  const mats = createConstructionMaterials(7901);
  assert.ok(mats.wood instanceof THREE.MeshPhysicalMaterial, 'wood must be MeshPhysicalMaterial');
  assert.ok(mats.metal instanceof THREE.MeshPhysicalMaterial, 'metal must be MeshPhysicalMaterial');
  assert.ok(mats.masonry instanceof THREE.MeshPhysicalMaterial, 'masonry must be MeshPhysicalMaterial');
  assert.ok(mats.matte instanceof THREE.MeshPhysicalMaterial, 'matte must be MeshPhysicalMaterial');
  assert.ok(mats.glass instanceof THREE.MeshPhysicalMaterial, 'glass must be MeshPhysicalMaterial');
  assert.ok(mats.emissive instanceof THREE.MeshStandardMaterial, 'emissive must be MeshStandardMaterial');

  assert.ok((mats.metal as THREE.MeshPhysicalMaterial).anisotropy >= 0.65, 'metal must have brushed anisotropy >= 0.65');
  assert.ok((mats.wood as THREE.MeshPhysicalMaterial).clearcoat > 0.1, 'wood must have satin lacquer clearcoat');
  assert.ok((mats.matte as THREE.MeshPhysicalMaterial).sheen > 0.15, 'matte must have micro-sheen');
  assert.equal((mats.glass as THREE.MeshPhysicalMaterial).transmission, 0, 'glass must avoid transmission > 0 for WebGPU Stage-06 budget');
  assert.equal(mats.glass.vertexColors, true, 'glass must respect per-vertex optical tinting');
  assert.equal(mats.emissive.vertexColors, true, 'emissive must preserve blue/cyan/warm per-vertex hues');

  // 2. Verify real-world meter-scale triplanar UV projection (eliminating stretched [0..1] box UVs) & micro-AO vertex colors
  const batch = new ConstructionBatcher();
  batch.addBox('wood', '#b58856', 4.0, 0.2, 0.8, 0, 1.0, 0);
  batch.addBox('masonry', '#9ca3af', 0.4, 0.2, 0.4, 5.0, 0.1, 0);
  const testGroup = new THREE.Group();
  const dGeo: THREE.BufferGeometry[] = [];
  batch.flush(testGroup, mats, dGeo, 'triplanar_uv_probe');

  const woodMesh = testGroup.children.find((c) => c.name === 'triplanar_uv_probe_wood') as THREE.Mesh | undefined;
  const masonryMesh = testGroup.children.find((c) => c.name === 'triplanar_uv_probe_masonry') as THREE.Mesh | undefined;
  assert.ok(woodMesh && masonryMesh, 'Expected flushed wood and masonry meshes');

  const measureTopFaceUvSpan = (geo: THREE.BufferGeometry): number => {
    const uv = geo.getAttribute('uv');
    const norm = geo.getAttribute('normal');
    assert.ok(uv && norm && uv.count > 0, 'Expected non-empty uv and normal attributes');
    let minU = Infinity;
    let maxU = -Infinity;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i);
      assert.ok(Number.isFinite(u) && Number.isFinite(uv.getY(i)), 'UVs must be finite');
      if (norm.getY(i) > 0.9) {
        if (u < minU) minU = u;
        if (u > maxU) maxU = u;
      }
    }
    return maxU - minU;
  };

  const woodUSpan = measureTopFaceUvSpan(woodMesh!.geometry);
  const masonryUSpan = measureTopFaceUvSpan(masonryMesh!.geometry);
  assert.ok(
    Math.abs(woodUSpan - 4.0 * CONSTRUCTION_UV_PER_METER) < 1e-3,
    `Expected 4.0m beam U-span ~ ${4.0 * CONSTRUCTION_UV_PER_METER}, got ${woodUSpan}`,
  );
  assert.ok(
    Math.abs(masonryUSpan - 0.4 * CONSTRUCTION_UV_PER_METER) < 1e-3,
    `Expected 0.4m block U-span ~ ${0.4 * CONSTRUCTION_UV_PER_METER}, got ${masonryUSpan}`,
  );

  // Verify directional sky vs underside micro-AO shading produces subtle depth without NaNs
  const woodColors = woodMesh!.geometry.getAttribute('color');
  const woodNormals = woodMesh!.geometry.getAttribute('normal');
  let topAvgR = 0;
  let topN = 0;
  let botAvgR = 0;
  let botN = 0;
  for (let i = 0; i < woodColors.count; i++) {
    const r = woodColors.getX(i);
    assert.ok(Number.isFinite(r) && r > 0, 'Vertex color must be finite positive');
    if (woodNormals.getY(i) > 0.9) {
      topAvgR += r;
      topN++;
    } else if (woodNormals.getY(i) < -0.9) {
      botAvgR += r;
      botN++;
    }
  }
  assert.ok(topN > 0 && botN > 0 && topAvgR / topN > botAvgR / botN, 'Top sky-facing vertices must be brighter than underside vertices');

  dGeo.forEach((g) => g.dispose());
  mats.dispose();

  // 3. Audit closed 360-degree exterior house (preset 0) + 2-story cutaway house (preset 1) after hyper-realism pass
  const sharedMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x8a9199, roughness: 0.72 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x4b5563, roughness: 0.55 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd97706, roughness: 0.35 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xdbeafe, roughness: 0.08, transparent: true, opacity: 0.36 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd580, emissiveIntensity: 0.8 }),
    maps: {} as never,
    dispose: () => {},
  };
  const houseDef = getCustomParametricAsset('const_house_kit_v1');
  for (const preset of houseDef.presets) {
    const gen = houseDef.generate(preset.recipe, sharedMats, false);
    const cols = synthesizeColliders(gen.root, preset.recipe);
    const audit = runSanityGateAudit(gen.root, cols, {
      recipe: preset.recipe,
      vrmAnchors: gen.vrmAnchors,
      partSockets: gen.partSockets,
    });
    assert.equal(
      audit.overall,
      'PASS',
      `const_house_kit_v1/${preset.id} failed Sanity Gate: ${audit.checks.map((c) => `${c.id}:${c.status}(${c.detail})`).join(' | ')}`,
    );
    assert.ok(audit.drawCalls <= 18, `Expected <= 18 draw calls on const_house_kit_v1/${preset.id}, got ${audit.drawCalls}`);
    gen.dispose();
  }

  sharedMats.primary.dispose();
  sharedMats.secondary.dispose();
  sharedMats.accent.dispose();
  sharedMats.glass.dispose();
  sharedMats.emissive.dispose();
});

test('92. Library-Wide Mechanical Connectivity Logic & Universal Hyper-Realism PBR Enhancer (Prusa MK4S T-Bar/Spool/Blower, Medical, Maritime, Controls & Headless PBR Forge)', () => {
  // 1. Headless buildMaterialBundle synthesis (DataTexture fallback without DOM canvas)
  const prusaRec = getDefaultCustomAssetRecipe('maker_prusa_mk4s_v1');
  const matBundle = buildMaterialBundle(prusaRec.materialParams, prusaRec.seed, true);
  assert.ok(matBundle.primary.normalMap, 'Headless buildMaterialBundle primary must bind normalMap');
  assert.ok(matBundle.primary.roughnessMap, 'Headless buildMaterialBundle primary must bind roughnessMap');
  assert.ok(matBundle.primary.aoMap, 'Headless buildMaterialBundle primary must bind aoMap');
  assert.ok(matBundle.accent.normalMap, 'Headless buildMaterialBundle accent must bind normalMap');
  assert.ok(matBundle.accent.anisotropy > 0.5, 'Machined accent hardware must enable anisotropic speculars');

  // 2. Prusa MK4S T-bar spool clearance, zero-hover spindle continuity, flange-free filament path & coaxial blower
  const mk4sGen = generateAssetForRecipe(prusaRec, matBundle, true);
  mk4sGen.root.updateMatrixWorld(true);

  const zArchTier = mk4sGen.root.getObjectByName('ZGantryAndSpoolArch');
  assert.ok(zArchTier, 'Prusa MK4S must include ZGantryAndSpoolArch');
  const leftSpool = zArchTier!.getObjectByName('PrusamentSpoolAssembly');
  assert.ok(leftSpool, 'Prusa MK4S must include mounted left PrusamentSpoolAssembly');

  const spoolBox = new THREE.Box3().setFromObject(leftSpool!, true);
  assert.ok(
    spoolBox.min.y >= 0.418,
    `Mounted Prusament spool bottom (${spoolBox.min.y.toFixed(4)}m) must clear Z-arch top rail (0.398m) by >=20mm`,
  );

  // Verify Nextruder 360° front blower rotor is tilted upward coaxially (-0.34 rad)
  const nextruderHead = mk4sGen.root.getObjectByName('MK4S_Nextruder360_Toolhead');
  assert.ok(nextruderHead, 'Prusa MK4S must include MK4S_Nextruder360_Toolhead');
  const blowerRotorGrp = nextruderHead!.children.find((c) => c.type === 'Group');
  assert.ok(blowerRotorGrp, 'Nextruder must contain spinning radial blowerRotor group');
  assert.ok(
    Math.abs(blowerRotorGrp!.rotation.x - -0.34) < 1e-4,
    `Nextruder blowerRotor must tilt upward at -0.34 rad (got ${blowerRotorGrp!.rotation.x})`,
  );

  // Verify filament strand never pierces the right spool flange (x in [-0.066, -0.058] must stay outside R=0.100m!)
  const nextruderTier = mk4sGen.root.getObjectByName('XCarriageAndNextruder360')!;
  const filMesh = nextruderTier.children.find(
    (c) => (c as THREE.Mesh).isMesh && ((c as THREE.Mesh).geometry as THREE.TubeGeometry).parameters?.path,
  ) as THREE.Mesh | undefined;
  assert.ok(filMesh, 'Nextruder tier must include live filament TubeGeometry mesh');
  const filCurve = (filMesh!.geometry as THREE.TubeGeometry).parameters.path as THREE.Curve<THREE.Vector3>;
  for (let s = 0; s <= 40; s++) {
    const pt = filCurve.getPoint(s / 40);
    if (pt.x >= -0.066 && pt.x <= -0.058) {
      const rYz = Math.hypot(pt.y - 0.524, pt.z - -0.056);
      assert.ok(
        rYz >= 0.101,
        `Filament curve at x=${pt.x.toFixed(4)}m must clear Ø200mm spool flange outer rim (rYz=${rYz.toFixed(4)}m)`,
      );
    }
  }
  mk4sGen.dispose();

  // 3. Cross-department universal PBR enrichment + mechanical Sanity Gate + 3-arg headless update() safety
  const crossLibraryIds = [
    'maker_prusa_mk4s_v1',
    'med_dentist_chair_v1',
    'med_hospital_bed_v1',
    'med_wheelchair_v1',
    'med_iv_drip_v1',
    'fish_reel_unit_v1',
    'ctrl_shifter_sequential',
    'ctrl_knob_4wd_transfer',
    'const_house_patio_pergola_v1',
    'flower_planter_v2',
    'planter_botanical_bouquet',
    'livestock_horse_v1',
  ];

  for (const assetId of crossLibraryIds) {
    const rec = getDefaultCustomAssetRecipe(assetId);
    const gen = generateAssetForRecipe(rec, matBundle, true);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const cols = synthesizeColliders(wrap, rec);
    const socks = offsetPartSockets(resolvePartSockets(rec, gen.partSockets, wrap), off);
    const anchors = offsetVrmAnchors(gen.vrmAnchors ?? rec.vrmAnchors, off);
    const audit = runSanityGateAudit(wrap, cols, {
      recipe: rec,
      vrmAnchors: anchors,
      partSockets: socks,
    });
    assert.equal(
      audit.overall,
      'PASS',
      `${assetId} must pass 7-point Sanity Gate: ${JSON.stringify(audit.checks.filter((c) => c.status !== 'PASS'))}`,
    );

    let enrichedPbrCount = 0;
    gen.root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh || !m.material || m.userData?.isHitProxy || m.userData?.isDialProxy) return;
      const list = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of list) {
        const recMat = mat as unknown as Record<string, unknown>;
        if ('map' in recMat) {
          assert.notEqual(recMat.map, undefined, `${assetId} material.map must never be undefined`);
        }
        if ('emissiveMap' in recMat) {
          assert.notEqual(recMat.emissiveMap, undefined, `${assetId} material.emissiveMap must never be undefined`);
        }
        if (
          mat instanceof THREE.MeshStandardMaterial &&
          !mat.wireframe &&
          !(mat.emissive.r + mat.emissive.g + mat.emissive.b > 0.15 && mat.emissiveIntensity >= 0.85 && !mat.map) &&
          !(mat.transparent && mat.opacity < 0.88) &&
          !(mat instanceof THREE.MeshPhysicalMaterial && mat.transmission > 0.15)
        ) {
          assert.ok(
            Boolean(mat.normalMap || mat.bumpMap),
            `${assetId} opaque PBR material must carry micro-normal/bump detail`,
          );
          enrichedPbrCount++;
        }
      }
    });
    assert.ok(enrichedPbrCount > 0, `${assetId} must expose enriched hyper-real PBR surfaces`);

    // Verify 3-arg headless update (without optional wind Vector3) never throws
    (gen.update as (dt: number, elapsed: number, explodeM: number) => void)(0.016, 0.4, 0);
    gen.dispose();
  }

  matBundle.dispose();
});

test('93. Standalone House Items & Appliances Library Coverage + 45-Deg Chamfering, CNC Millwork Routing & Physical MEP Hookup Routing', () => {
  const standaloneIds = [
    'const_appliance_fridge_v1',
    'const_appliance_range_oven_v1',
    'const_appliance_dishwasher_v1',
    'const_appliance_microwave_v1',
    'const_appliance_wine_cooler_v1',
    'const_house_bed_suite_v1',
    'const_house_dresser_wardrobe_v1',
    'const_house_vanity_sink_v1',
    'const_house_toilet_bidet_v1',
    'const_house_office_bookcase_v1',
    'const_house_gym_equipment_v1',
    'const_house_laundry_station_v1',
  ] as const;

  // 1. Verify all 12 standalone house items & appliances are 1st-class main catalog assets and Quick-Jump searchable
  const mainIds = new Set(getMainCustomAssets().map((a) => a.id));
  const catalog = buildProceduralCatalog();
  for (const id of standaloneIds) {
    assert.ok(mainIds.has(id), `${id} must be registered as a 1st-class main Library asset`);
    assert.equal(getParentMainAssetId(id), id, `${id} must be a standalone top-level asset, not hidden as a sub-part`);
    const entry = catalog.find((c) => c.defaultRecipe.customAssetId === id);
    assert.ok(entry && !entry.isSubPart, `${id} must appear in buildProceduralCatalog() as a main browsable entry`);
  }

  const quickJumpQueries: Array<[string, string]> = [
    ['french-door fridge', 'const_appliance_fridge_v1'],
    ['pro range', 'const_appliance_range_oven_v1'],
    ['dishwasher', 'const_appliance_dishwasher_v1'],
    ['microwave', 'const_appliance_microwave_v1'],
    ['wine cooler', 'const_appliance_wine_cooler_v1'],
    ['bunk bed', 'const_house_bed_suite_v1'],
    ['wardrobe', 'const_house_dresser_wardrobe_v1'],
    ['ogee quartz bath vanity', 'const_house_vanity_sink_v1'],
    ['smart bidet', 'const_house_toilet_bidet_v1'],
    ['architect desk', 'const_house_office_bookcase_v1'],
    ['power rack', 'const_house_gym_equipment_v1'],
    ['laundry sink', 'const_house_laundry_station_v1'],
  ];
  for (const [q, expectedId] of quickJumpQueries) {
    const hits = searchQuickJumpEntries(catalog, q, 18);
    assert.ok(
      hits.some((h) => h.defaultRecipe.customAssetId === expectedId),
      `Quick-Jump query "${q}" must discover standalone asset ${expectedId}`,
    );
  }

  assert.equal(classifyUsageCategory(getDefaultCustomAssetRecipe('const_appliance_fridge_v1')), 'appliance');
  assert.equal(classifyUsageCategory(getDefaultCustomAssetRecipe('const_house_bed_suite_v1')), 'seating');
  assert.equal(classifyUsageCategory(getDefaultCustomAssetRecipe('const_house_toilet_bidet_v1')), 'seating');
  assert.equal(classifyUsageCategory(getDefaultCustomAssetRecipe('const_house_office_bookcase_v1')), 'table_surface');

  // 2. Unit-test the 5 new chamfering, CNC millwork routing & MEP hookup routing primitives directly
  const mats = createConstructionMaterials(9301);
  const b = new ConstructionBatcher();
  b.addChamferBox('metal', '#cfd6de', 0.42, 0.30, 0.24, 0.012, -0.6, 0.15, 0);
  b.addRoutedShakerDoor('wood', '#68432b', '#4d311d', 0.48, 0.64, 0.028, 0.056, 0, 0.34, 0, 0, 0, 0, true);
  b.addRoutedOgeeSlab('masonry', '#f2efe9', 0.90, 0.044, 0.56, 0.012, 0.8, 0.022, 0, 0, [
    { cx: 0, cz: 0, w: 0.36, d: 0.26 },
  ]);
  b.addRoutedCrownMolding('wood', '#f8fafc', 0.96, 0.072, 0.048, 0, 0.72, 0.02);
  b.addRoutedCrownMolding('wood', '#f8fafc', 0.96, 0.11, 0.024, 0, 0.055, 0.02, 0, true);
  b.addRoutedHookupLine('metal', '#eab308', '#c9a15b', [[0.8, 0.05, -0.25], [0.84, 0.22, -0.20], [0.78, 0.42, -0.24]], 0.011, 14);
  const probeGrp = new THREE.Group();
  const dGeo: THREE.BufferGeometry[] = [];
  b.flush(probeGrp, mats, dGeo, 'chamfer_routing_probe');
  assert.equal(probeGrp.children.length, 3, '5 chamfer/routing primitives across wood/metal/masonry must merge into exactly 3 draw calls');
  for (const child of probeGrp.children) {
    const mesh = child as THREE.Mesh;
    const norm = mesh.geometry.getAttribute('normal');
    const uv = mesh.geometry.getAttribute('uv');
    assert.ok(norm && uv && norm.count > 0, `${mesh.name} must emit valid normals and UVs`);
    for (let i = 0; i < norm.count; i++) {
      const len = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
      assert.ok(Number.isFinite(len) && len > 0.9, `${mesh.name} vertex normal ${i} must be unit-length`);
      assert.ok(Number.isFinite(uv.getX(i)) && Number.isFinite(uv.getY(i)), `${mesh.name} UV ${i} must be finite`);
    }
  }
  dGeo.forEach((g) => g.dispose());
  mats.dispose();

  // 3. Audit ALL 36 presets of the 12 standalone house items & appliances against the 7-point Sanity Gate
  const sharedMats = {
    primary: new THREE.MeshPhysicalMaterial({ color: 0x8a9199, roughness: 0.72 }),
    secondary: new THREE.MeshPhysicalMaterial({ color: 0x4b5563, roughness: 0.55 }),
    accent: new THREE.MeshPhysicalMaterial({ color: 0xd97706, roughness: 0.35 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xdbeafe, roughness: 0.08, transparent: true, opacity: 0.36 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffd580, emissiveIntensity: 0.8 }),
    maps: {} as never,
    dispose: () => {},
  };
  const zeroWind = new THREE.Vector3();

  for (const id of standaloneIds) {
    const def = getCustomParametricAsset(id);
    assert.equal(def.presets.length, 3, `${id} must expose 3 distinct presets`);
    for (const preset of def.presets) {
      const gen = def.generate(preset.recipe, sharedMats, false);
      const cols = synthesizeColliders(gen.root, preset.recipe);
      const audit = runSanityGateAudit(gen.root, cols, {
        recipe: preset.recipe,
        vrmAnchors: gen.vrmAnchors,
        partSockets: gen.partSockets,
      });
      assert.equal(
        audit.overall,
        'PASS',
        `${id}/${preset.id} failed Sanity Gate: ${audit.checks.map((c) => `${c.id}:${c.status}(${c.detail})`).join(' | ')}`,
      );
      assert.ok(audit.drawCalls <= 6, `Expected <= 6 draw calls on ${id}/${preset.id}, got ${audit.drawCalls}`);
      assert.ok((gen.partSockets?.length ?? 0) >= 2, `${id}/${preset.id} must emit >= 2 PartSockets mating with const_house_kit_v1`);

      if (id === 'const_house_bed_suite_v1' || id === 'const_house_toilet_bidet_v1') {
        const sit = gen.vrmAnchors?.find((a) => a.id === 'sit_bone');
        assert.ok(
          sit && sit.position[1] >= 0.42 && sit.position[1] <= 0.54,
          `${id}/${preset.id} must emit ergonomic VRM 1.0 sit_bone in [0.42, 0.54]m, got ${sit?.position[1]}`,
        );
      }

      // Verify multi-tier explodeM animation separates hardware/doors cleanly
      gen.update(0.016, 0.5, 0.30, zeroWind);
      let separated = false;
      gen.root.traverse((o) => {
        if (o.name.includes('tier') && (Math.abs(o.position.y) > 0.05 || Math.abs(o.position.z) > 0.05)) {
          separated = true;
        }
      });
      assert.ok(separated, `${id}/${preset.id} must separate its upper/front tier during explodeM inspection`);
      gen.dispose();
    }
  }

  // 4. Verify upgraded routed/chamfered existing house kits & suites continue to pass Sanity Gate cleanly
  const upgradedIds = [
    'const_kitchen_cabinet_v1',
    'const_trim_millwork_pack_v1',
    'const_house_appliance_suite_v1',
    'const_house_bath_shower_suite_v1',
    'const_house_media_hearth_set_v1',
    'const_house_patio_pergola_v1',
    'const_house_kit_v1',
  ] as const;
  for (const id of upgradedIds) {
    const def = getCustomParametricAsset(id);
    for (const preset of def.presets) {
      const gen = def.generate(preset.recipe, sharedMats, false);
      const cols = synthesizeColliders(gen.root, preset.recipe);
      const audit = runSanityGateAudit(gen.root, cols, {
        recipe: preset.recipe,
        vrmAnchors: gen.vrmAnchors,
        partSockets: gen.partSockets,
      });
      assert.equal(
        audit.overall,
        'PASS',
        `Upgraded ${id}/${preset.id} failed Sanity Gate: ${audit.checks.map((c) => `${c.id}:${c.status}(${c.detail})`).join(' | ')}`,
      );
      gen.dispose();
    }
  }

  sharedMats.primary.dispose();
  sharedMats.secondary.dispose();
  sharedMats.accent.dispose();
  sharedMats.glass.dispose();
  sharedMats.emissive.dispose();
});

test('94. Library-Wide Procedural CAD Chamfering & Round-Over Edge Bevel Engine Across Mechanical & Home Appliance Assets', () => {
  // 1. Verify exact 1:1 outer bounds, unit-length outward normals & finite UVs on all 4 CAD bevel primitives
  const cBox = createChamferedBoxGeometry(0.42, 0.28, 0.34, 0.012, 1);
  const rBox = createRoundOverBoxGeometry(0.42, 0.28, 0.34, 0.014, 2);
  const cCyl = createChamferedCylinderGeometry(0.09, 0.11, 0.32, 20, 0.008);
  const rCyl = createRoundOverCylinderGeometry(0.09, 0.11, 0.32, 20, 0.01);

  for (const [label, g, expSize] of [
    ['chamferBox', cBox, [0.42, 0.28, 0.34]],
    ['roundOverBox', rBox, [0.42, 0.28, 0.34]],
    ['chamferCyl', cCyl, [0.22, 0.32, 0.22]],
    ['roundOverCyl', rCyl, [0.22, 0.32, 0.22]],
  ] as const) {
    g.computeBoundingBox();
    const s = new THREE.Vector3();
    g.boundingBox!.getSize(s);
    assert.ok(Math.abs(s.x - expSize[0]) < 0.002, `${label} X size drift: ${s.x} vs ${expSize[0]}`);
    assert.ok(Math.abs(s.y - expSize[1]) < 0.002, `${label} Y size drift: ${s.y} vs ${expSize[1]}`);
    assert.ok(Math.abs(s.z - expSize[2]) < 0.002, `${label} Z size drift: ${s.z} vs ${expSize[2]}`);
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    assert.ok(norm && uv && norm.count > 48, `${label} must emit beveled vertex count > 48`);
    for (let i = 0; i < norm.count; i++) {
      const len = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
      assert.ok(Number.isFinite(len) && len > 0.92 && len < 1.08, `${label} normal[${i}] must be unit length`);
      assert.ok(Number.isFinite(uv.getX(i)) && Number.isFinite(uv.getY(i)), `${label} uv[${i}] must be finite`);
    }
    g.dispose();
  }

  // 2. Verify exact baked rigid-transform recovery on rotated + translated BoxGeometry & CylinderGeometry
  const rotBox = new THREE.BoxGeometry(0.36, 0.18, 0.24);
  rotBox.rotateX(0.42);
  rotBox.rotateY(-0.65);
  rotBox.translate(0.15, 0.48, -0.22);
  rotBox.computeBoundingBox();
  const bevRotBox = bevelRawPrimitiveGeometry(rotBox, 'roundover', { boxSegments: 2 });
  assert.ok(bevRotBox, 'Rotated+translated BoxGeometry must upgrade cleanly to round-over CAD bevel');
  bevRotBox!.computeBoundingBox();
  assert.ok(
    rotBox.boundingBox!.min.distanceTo(bevRotBox!.boundingBox!.min) < 0.015 &&
      rotBox.boundingBox!.max.distanceTo(bevRotBox!.boundingBox!.max) < 0.015,
    'Beveled rotated BoxGeometry must preserve exact world position & orientation envelope',
  );
  rotBox.dispose();
  bevRotBox!.dispose();

  const rotCyl = new THREE.CylinderGeometry(0.06, 0.08, 0.26, 20);
  rotCyl.rotateZ(Math.PI * 0.35);
  rotCyl.translate(-0.12, 0.31, 0.18);
  rotCyl.computeBoundingBox();
  const bevRotCyl = bevelRawPrimitiveGeometry(rotCyl, 'chamfer');
  assert.ok(bevRotCyl, 'Rotated+translated CylinderGeometry must upgrade cleanly to chamfered CAD cylinder');
  bevRotCyl!.computeBoundingBox();
  assert.ok(
    rotCyl.boundingBox!.min.distanceTo(bevRotCyl!.boundingBox!.min) < 0.012 &&
      rotCyl.boundingBox!.max.distanceTo(bevRotCyl!.boundingBox!.max) < 0.012,
    'Beveled rotated CylinderGeometry must preserve exact world position & orientation envelope',
  );
  rotCyl.dispose();
  bevRotCyl!.dispose();

  // Verify skip guards protect hex nuts (6 segs), cones, ultra-thin decals, and tapered wedges
  const hexNut = new THREE.CylinderGeometry(0.02, 0.02, 0.012, 6);
  const cone = new THREE.CylinderGeometry(0, 0.05, 0.12, 16);
  const thinDecal = new THREE.BoxGeometry(0.2, 0.1, 0.001);
  const taperedWedge = new THREE.BoxGeometry(0.3, 0.2, 0.2);
  const twPos = taperedWedge.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < twPos.count; i++) {
    if (twPos.getY(i) > 0) twPos.setX(i, twPos.getX(i) * 0.5);
  }
  assert.equal(bevelRawPrimitiveGeometry(hexNut, 'chamfer'), null, 'Hex nuts (<=8 segs) must stay hexagonal');
  assert.equal(bevelRawPrimitiveGeometry(cone, 'chamfer'), null, 'Cones must remain untouched');
  assert.equal(bevelRawPrimitiveGeometry(thinDecal, 'roundover'), null, 'Ultra-thin decals must remain flat');
  assert.equal(bevelRawPrimitiveGeometry(taperedWedge, 'chamfer'), null, 'Tapered/sheared wedges must remain untouched');
  hexNut.dispose();
  cone.dispose();
  thinDecal.dispose();
  taperedWedge.dispose();

  // 3. Verify asset profile classifier cleanly separates appliances, mechanical assets & organic/structural exclusions
  assert.equal(classifyCadBevelProfile(getDefaultCustomAssetRecipe('appliance_toaster_v1')), 'appliance_roundover');
  assert.equal(classifyCadBevelProfile(getDefaultCustomAssetRecipe('appliance_espresso_machine_v1')), 'appliance_roundover');
  assert.equal(classifyCadBevelProfile(getDefaultCustomAssetRecipe('const_appliance_fridge_v1')), 'appliance_roundover');
  assert.equal(classifyCadBevelProfile(getDefaultCustomAssetRecipe('hk_vacuum_cleaner_v1')), 'appliance_roundover');
  assert.equal(classifyCadBevelProfile(getDefaultCustomAssetRecipe('hk_washer_dryer_v1')), 'appliance_roundover');
  assert.equal(classifyCadBevelProfile(getDefaultCustomAssetRecipe('eng_v8_crossplane')), 'mechanical_chamfer');
  assert.equal(classifyCadBevelProfile(getDefaultCustomAssetRecipe('tool_cordless_drill_v1')), 'mechanical_chamfer');
  assert.equal(classifyCadBevelProfile(getDefaultCustomAssetRecipe('maker_prusa_mk4s_v1')), 'mechanical_chamfer');
  assert.equal(classifyCadBevelProfile(getDefaultCustomAssetRecipe('const_miter_saw_v1')), 'mechanical_chamfer');
  assert.equal(classifyCadBevelProfile(getDefaultCustomAssetRecipe('trex_creature_v2')), 'none');
  assert.equal(classifyCadBevelProfile(getDefaultCustomAssetRecipe('const_house_kit_v1')), 'none');
  assert.equal(classifyCadBevelProfile(getDefaultCustomAssetRecipe('livestock_horse_v1')), 'none');

  // Verify hit/dial proxies and textured displays are NEVER modified by applyUniversalCadBevelsToAsset
  const proxyScene = new THREE.Group();
  const housingMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.24, 0.26),
    new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.35, metalness: 0.1 }),
  );
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.08, 0.08),
    new THREE.MeshStandardMaterial({ transparent: true, opacity: 0 }),
  );
  hitProxy.userData.isHitProxy = true;
  const lcdScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.06, 0.01),
    new THREE.MeshStandardMaterial({ map: new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1) }),
  );
  proxyScene.add(housingMesh, hitProxy, lcdScreen);
  const created = applyUniversalCadBevelsToAsset(
    proxyScene,
    getDefaultCustomAssetRecipe('appliance_toaster_v1'),
  );
  assert.equal(housingMesh.geometry.type, 'RoundedBoxGeometry', 'Appliance housing must upgrade to RoundedBoxGeometry');
  assert.equal(hitProxy.geometry.type, 'BoxGeometry', 'Hit proxy must stay unmodified BoxGeometry');
  assert.equal(lcdScreen.geometry.type, 'BoxGeometry', 'Textured LCD screen must stay unmodified BoxGeometry');
  created.forEach((g) => g.dispose());
  hitProxy.geometry.dispose();
  lcdScreen.geometry.dispose();
  (housingMesh.material as THREE.Material).dispose();
  (hitProxy.material as THREE.Material).dispose();
  ((lcdScreen.material as THREE.MeshStandardMaterial).map as THREE.Texture).dispose();
  (lcdScreen.material as THREE.Material).dispose();

  // 4. End-to-end Sanity Gate PASS sweep across 19 diverse mechanical & home appliance library assets
  const sweepAssetIds = [
    'appliance_toaster_v1',
    'appliance_bbq_grill_v1',
    'appliance_espresso_machine_v1',
    'hk_washer_dryer_v1',
    'tool_cordless_drill_v1',
    'const_appliance_fridge_v1',
    'const_appliance_range_oven_v1',
    'const_appliance_microwave_v1',
    'const_kitchen_appliances_v1',
    'const_miter_saw_v1',
    'const_air_compressor_v1',
    'hk_vacuum_cleaner_v1',
    'elec_service_panel_200a_v1',
    'elec_circuit_breaker_v1',
    'maker_prusa_mk4s_v1',
    'pc_desktop_tower_v1',
    'eng_v8_crossplane',
    'eng_high_bypass_turbofan',
    'robo_golden_gp162_chassis_v1',
  ] as const;

  const matBundle = buildMaterialBundle(
    getDefaultCustomAssetRecipe('appliance_toaster_v1').materialParams,
    9401,
    false,
  );

  for (const id of sweepAssetIds) {
    const recipe = getDefaultCustomAssetRecipe(id);
    const gen = generateAssetForRecipe(recipe, matBundle, false);
    const wrap = new THREE.Group();
    wrap.add(gen.root);
    const off = groundAssetRootWithOffset(wrap, 0);
    const cols = synthesizeColliders(wrap, recipe);
    const audit = runSanityGateAudit(wrap, cols, {
      recipe,
      vrmAnchors: offsetVrmAnchors(gen.vrmAnchors ?? [], off),
      partSockets: gen.partSockets ? offsetPartSockets(gen.partSockets, off) : undefined,
    });
    assert.equal(
      audit.overall,
      'PASS',
      `CAD-beveled ${id} failed Sanity Gate: ${audit.checks.map((c) => `${c.id}:${c.status}(${c.detail})`).join(' | ')}`,
    );
    assert.ok(
      audit.triangles <= 65000,
      `CAD-beveled ${id} exceeded 65k Sanity Gate triangle budget: ${audit.triangles}`,
    );
    gen.dispose();
  }

  matBundle.dispose();
});



