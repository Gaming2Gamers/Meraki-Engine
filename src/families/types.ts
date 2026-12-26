import * as THREE from 'three';
import type { PcbScratchLayout } from '../customAssets/electronics/pcbScratch';
import { MaterialBundle } from '../materials/pbrForge';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../types/recipe';
import { TerrainHeightConfig } from '../utils/geometryMath';

export interface InteractiveDialHandle {
  hitCollider: THREE.Mesh;
  visualGroup: THREE.Object3D;
  getAngleDeg: () => number;
  setAngleDeg: (deg: number) => void;
}

export interface KeypadOverlaySnapshot {
  kind: 'keypad_lock';
  status: 'LOCKED' | 'UNLOCKED' | 'LOCKOUT' | 'PROGRAMMING';
  enteredDisplay: string;
  targetPin: string;
  maxPinLen: number;
  attemptsRemaining: number;
  maxAttempts: number;
  lockoutRemainingSec: number;
  autoRelockRemainingSec: number;
  message: string;
  boltExtended01: number;
}

export interface AppleTreeOverlaySnapshot {
  kind: 'apple_tree';
  attachedCount: number;
  fallingCount: number;
  groundedCount: number;
  collectedCount: number;
  eatenCount: number;
  totalKcal: number;
  hungerMeter01: number;
  varietyLabel: string;
  lastEvent: string;
}

export interface VegetableGrowthOverlaySnapshot {
  kind: 'vegetable_growth';
  vegName: string;
  habitatLabel: string;
  stageName: string;
  growthStage01: number;
  estimatedDay: number;
  daysToHarvest: number;
  isUnderground: boolean;
  isFungi: boolean;
  soilCutaway: number;
  readyCount: number;
  maxReadyCount: number;
  gatheredCount: number;
  eatenCount: number;
  totalKcal: number;
  kcalPerUnit: number;
  hungerMeter01: number;
  isHarvested: boolean;
  canHarvest: boolean;
  lastEvent: string;
}

export interface SeatingPoseOverlaySnapshot {
  kind: 'seating_pose';
  seatName: string;
  seatCount: number;
  articulation: 'static' | 'recliner' | 'office_ergo' | 'futon' | 'rocker' | 'swivel_stool';
  recline01: number;
  height01: number;
  swivelDeg: number;
  bedMode01: number;
  rockDeg: number;
  poseSummary: string;
}

export interface TableRigOverlaySnapshot {
  kind: 'table_rig';
  tableName: string;
  environment: 'Indoor' | 'Outdoor';
  articulation: 'static' | 'standing_desk' | 'patio_umbrella' | 'extend_leaf' | 'nesting_spread' | 'folding_legs';
  topHeightCm: number;
  widthCm: number;
  depthCm: number;
  seatCount: number;
  action01: number;
  poseSummary: string;
}

export interface VehicleControlActionSpec {
  id: string;
  label: string;
  active?: boolean;
  accent?: 'amber' | 'emerald' | 'rose' | 'sky' | 'neutral';
}

export interface VehicleControlOverlaySnapshot {
  kind: 'vehicle_control';
  panelTitle?: string;
  controlName: string;
  controlCategory: 'Shifter' | 'Switch' | 'Knob' | 'Button' | string;
  activeReadout: string;
  statusLine: string;
  ledActive: boolean;
  ledColorHex: string;
  actions: VehicleControlActionSpec[];
}

export interface PhotoFrameOverlaySnapshot {
  kind: 'photo_frame';
  frameName: string;
  styleTag: string;
  slotCount: number;
  activeSlot: number;
  hasUploadedPhoto: boolean;
  fileName: string | null;
  sampleName: string;
  photoDimensionsLabel: string;
  printSizeLabel: string;
  orientation: 'Portrait' | 'Landscape' | 'Square';
  fitMode: 'auto_frame' | 'cover' | 'border_fit';
  paperLook: 'home_print' | 'original' | 'vintage_film' | 'heirloom_bw';
  rotationDeg: number;
}

export interface WeaponArmoryOverlaySnapshot {
  kind: 'weapon_armory';
  weaponName: string;
  domain: 'firearm' | 'sanctuary';
  classTag: string;
  caliber: string;
  rpm: number;
  ammo: number;
  maxAmmo: number;
  activeMode: string;
  modes: string[];
  damage: number;
  armorPen: number;
  recoil: number;
  zoomX: number;
  cloakSafe: boolean;
  hasAltFireEmp: boolean;
  supportsFirearmAttachments: boolean;
  opticId: string;
  muzzleId: string;
  underbarrelId: string;
  munitionId: string;
  sanctuaryEquipped: string[];
  featureToggleLabel?: string;
  magInserted?: boolean;
  magNoun?: string;
  safetyOn?: boolean;
  chambered?: boolean;
  muzzleVelocityMs?: number;
  muzzleVelocityFps?: number;
  muzzleEnergyJ?: number;
  effectiveRangeM?: number;
  barrelTwist?: string;
  actionSystem?: string;
  isCasedFirearm?: boolean;
  highlightedTier?: string | null;
  fieldStripParts?: Array<{ tierName: string; label: string; engineeringNote: string }>;
  skinId?: string;
  skinWear?: number;
  skinSeed?: number;
  skinConditionCode?: 'FN' | 'MW' | 'FT' | 'WW' | 'BS';
  skinConditionLabel?: string;
  skinCoatingNote?: string;
  modSummary: string;
  lastEvent: string;
}

export interface EngineCutawayOverlaySnapshot {
  kind: 'engine_cutaway';
  engineName: string;
  classTag: string;
  architecture: 'piston' | 'rotary' | 'turbine';
  ignitionOn: boolean;
  throttle01: number;
  slowMoScale: 0.08 | 0.25 | 1.0;
  cutawayOpen: boolean;
  rpm: number;
  redlineRpm: number;
  redlineRatio: number;
  horsepower: number;
  kilowatts: number;
  torqueNm: number;
  torqueLbFt: number;
  pistonSpeedMs: number;
  firingOrder: string;
  firingHz: number;
  valvetrainLabel: string;
  compressionRatio: string;
  displacementL: number;
  thrustKn: number;
  egtC: number;
  n2Rpm: number;
  bypassRatio?: number;
  fuelFlowLh: number;
  primaryCycleLabel: string;
  highlightedTier: string | null;
  parts: Array<{ tierName: string; label: string; engineeringNote: string }>;
  cyl1Phase?: 'INTAKE' | 'COMPRESSION' | 'POWER' | 'EXHAUST';
}

export interface AircraftOpsOverlaySnapshot {
  kind: 'aircraft_ops';
  aircraftName: string;
  variantLabel: string;
  liveryLabel: string;
  registration: string;
  gearDown: boolean;
  gearDeploy01: number;
  flapsDeg: number;
  spoilersDeployed: boolean;
  reversersDeployed: boolean;
  throttlePct: number;
  doorL1Open: boolean;
  doorL2Open: boolean;
  doorUpperOpen: boolean;
  cargoOpen: boolean;
  cabinLightsOn: boolean;
  navLightsOn: boolean;
  shellMode: 'solid' | 'xray' | 'cutaway';
  isCargo: boolean;
  n1Pct: number;
  egtC: number;
  thrustKn: number;
  cruiseMach: number;
  seatCount: number;
  maxRangeKm: number;
  activeView: string;
  lastEvent: string;
}

export interface EmergencyKitStepSpec {
  id: string;
  label: string;
  detail: string;
  completed: boolean;
}

export interface EmergencyKitOverlaySnapshot {
  kind: 'emergency_kit';
  toolKind: 'aed' | 'extinguisher' | 'trauma' | 'escape';
  title: string;
  subtitle: string;
  readoutPrimary: string;
  readoutSecondary: string;
  statusLabel: string;
  currentStepIndex: number;
  steps: EmergencyKitStepSpec[];
  actions: VehicleControlActionSpec[];
  trainingDisclaimer: string;
  aedPadsDeployed?: boolean;
  lastEvent: string;
}

export interface ToasterApplianceOverlaySnapshot {
  kind: 'toaster_appliance';
  toasterName: string;
  slotCount: 2 | 4;
  shadeLevel: number;
  bagelMode: boolean;
  defrostMode: boolean;
  isToasting: boolean;
  highLiftActive: boolean;
  crumbTrayOut: boolean;
  cutawayOpen: boolean;
  showBreadGuide: boolean;
  loadedBreadMode: 'empty' | 'pullman_white' | 'country_sourdough' | 'bagel_half';
  loadedBreadToast01: number;
  toastProgress01: number;
  powerWatts: number;
  realWorldDurationSec: number;
  completedCycles: number;
  foodSocketIds: string[];
  slotClearanceLabel: string;
  lastEvent: string;
}

export interface FoodBakeryOverlaySnapshot {
  kind: 'food_bakery';
  foodKind: 'bread_slice' | 'artisan_loaf' | 'artisan_bagel' | 'culinary_dish';
  itemName: string;
  styleLabel: string;
  toasterCompatLabel: string;
  fitsToasterSlot: boolean;
  toastLevel01: number;
  maillardStage: string;
  spreadLabel: string;
  spreadId: 'none' | 'butter' | 'strawberry_jam' | 'cream_cheese';
  butterMelt01: number;
  bitesTaken: number;
  maxBites: number;
  slicesCut: number;
  maxSlices: number;
  bagelHalved: boolean;
  platedFlat: boolean;
  remainingKcal: number;
  totalKcal: number;
  macroLine: string;
  ingredientsSummary?: string;
  dishPrimaryActionLabel?: string;
  dishSecondaryActionLabel?: string;
  dishGarnishActive?: boolean;
  lastEvent: string;
}

export interface LivestockCowOverlaySnapshot {
  kind: 'livestock_cow';
  cowName: string;
  breedId: 'holstein' | 'hereford' | 'highland' | 'jersey';
  breedNote: string;
  weightKg: number;
  dailyYieldLiters: number;
  butterfatPct: number;
  saddleMounted: boolean;
  primalChartVisible: boolean;
  milkingStationVisible: boolean;
  udderFullness01: number;
  milkPailLiters: number;
  pailCapacityLiters: number;
  totalLitersMilked: number;
  milkingActive: boolean;
  milkSocketIds: string[];
  selectedCutId: 'chuck' | 'rib' | 'short_loin' | 'sirloin' | 'round' | 'brisket' | 'plate_flank' | 'shank';
  activeCut: {
    id: string;
    label: string;
    shortLabel: string;
    colorHex: string;
    anatomicalRegion: string;
    retailCuts: string;
    tenderness: string;
    bestCookingMethod: string;
    culinaryNote: string;
  };
  cuts: Array<{ id: string; shortLabel: string; colorHex: string }>;
  happiness01: number;
  petsGiven: number;
  treatsFed: number;
  lastEvent: string;
}

export interface LivestockHorseOverlaySnapshot {
  kind: 'livestock_horse';
  horseName: string;
  breedId: 'bay_thoroughbred' | 'dapple_gray' | 'palomino_quarter' | 'black_arabian' | 'chestnut_clydesdale';
  breedNote: string;
  weightKg: number;
  heightHands: number;
  topSpeedKmh: number;
  gaitId: 'idle' | 'walk' | 'trot' | 'canter' | 'gallop' | 'rear';
  gaitLabel: string;
  currentSpeedKmh: number;
  saddleMounted: boolean;
  maneStyleIdx: number;
  neckFlexion: number;
  neckBend: number;
  neckMuscleBulge01: number;
  neckSkinTension01: number;
  happiness01: number;
  petsGiven: number;
  treatsFed: number;
  breeds: Array<{ id: string; shortLabel: string }>;
  gaits: Array<{ id: string; label: string }>;
  lastEvent: string;
}

export interface PcbBoardOverlaySnapshot {
  kind: 'pcb_board';
  boardName: string;
  formFactorId: string;
  formShortLabel: string;
  dimensionsMmLabel: string;
  copperLayers: 2 | 4 | 6 | 8;
  solderMaskIndex: number;
  solderMaskLabel: string;
  solderMaskHex: string;
  surfaceFinishLabel: string;
  impedanceLabel: string;
  traceCount: number;
  viaCount: number;
  componentCount: number;
  drcErrors: number;
  bomCostUsd: number;
  powerOn: boolean;
  stressLoad01: number;
  heatsinkInstalled: boolean;
  explodeLayersActive: boolean;
  vinVolts: number;
  vcoreVolts: number;
  rail3v3Volts: number;
  powerWatts: number;
  currentAmps: number;
  junctionTempC: number;
  thermalThrottle: boolean;
  thermalStatusLabel: 'COLD' | 'NOMINAL' | 'WARM' | 'THROTTLING';
  clockMhz: number;
  activeProbeId: string;
  activeProbeLabel: string;
  activeProbeColorHex: string;
  probeReadout: string;
  probeSamples: number[];
  maskPalette: Array<{ index: number; shortLabel: string; hex: string }>;
  scratchMode?: boolean;
  scratchLayout?: PcbScratchLayout | null;
  scratchTraceLengthMm?: number;
  scratchDrcIssues?: string[];
  lastEvent: string;
}

export interface BbqGrillOverlaySnapshot {
  kind: 'bbq_grill';
  grillName: string;
  archetypeIndex: 0 | 1 | 2;
  archetypeId: 'propane_4burner' | 'charcoal_kettle' | 'offset_smoker';
  archetypeShortLabel: string;
  fuelLabel: string;
  grateAreaSqIn: number;
  ignited: boolean;
  heatSetting: 0 | 1 | 2 | 3;
  lidOpen: boolean;
  damperOpen01: number;
  woodChipsActive: boolean;
  foodLoaded: boolean;
  chamberTempF: number;
  chamberTempC: number;
  targetChamberF: number;
  btuPerHr: number;
  heatBandLabel: 'COLD' | 'SMOKE' | 'ROAST' | 'SEAR';
  foodInternalTempF: number;
  foodSear01: number;
  foodDoneness: string;
  flipCount: number;
  servedPlates: number;
  foodSocketIds: string[];
  lastEvent: string;
}

export interface ServicePanelOverlaySnapshot {
  kind: 'service_panel';
  panelName: string;
  archetypeId: 'main_200a' | 'meter_main_200a' | 'subpanel_100a';
  archetypeShortLabel: string;
  nemaRating: string;
  mainAmps: 100 | 200;
  mainOn: boolean;
  doorOpen: boolean;
  deadfrontRemoved: boolean;
  bondingScrewInstalled: boolean;
  scenario: 'normal' | 'overload_trip' | 'gfci_fault' | 'phase_imbalance' | 'bond_fault';
  loadFactor: number;
  l1Amps: number;
  l2Amps: number;
  neutralAmps: number;
  totalKw: number;
  loadPct: number;
  l1Volts: number;
  l2Volts: number;
  lineVolts240: number;
  balancePct: number;
  status: 'NOMINAL' | 'HIGH_LOAD' | 'UNBALANCED' | 'OVERLOAD' | 'GFCI_FAULT' | 'BOND_FAULT' | 'MAIN_OFF';
  statusMessage: string;
  onCount: number;
  offCount: number;
  trippedCount: number;
  bondFault: boolean;
  gfciFaultActive: boolean;
  breakers: Array<{
    id: string;
    slotLabel: string;
    shortLabel: string;
    phase: 'L1' | 'L2' | 'L1_L2';
    poles: 1 | 2;
    ratedAmps: number;
    protection: 'standard' | 'afci' | 'gfci' | 'dual';
    state: 'on' | 'off' | 'tripped';
    liveAmps: number;
    romexGauge: string;
    romexHex: string;
  }>;
  lastEvent: string;
}

export interface CircuitBreakerOverlaySnapshot {
  kind: 'circuit_breaker';
  breakerName: string;
  archetypeId: 'standard_1p_20a' | 'double_pole_40a' | 'afci_gfci_20a';
  shortLabel: string;
  poles: 1 | 2;
  ratedAmps: 20 | 40;
  voltageLabel: string;
  hasElectronicsPcb: boolean;
  mechState: 'on' | 'off' | 'tripped';
  statusLabel: string;
  loadAmps: number;
  heatPct: number;
  bimetallicTempC: number;
  arcIntensity01: number;
  tripCause: 'none' | 'manual' | 'thermal_overload' | 'magnetic_short' | 'gfci_test';
  tripCount: number;
  lastEvent: string;
}

export interface DesktopPcOverlaySnapshot {
  kind: 'desktop_pc';
  archetypeId: 'mid_tower_airflow' | 'workstation_pro' | 'sff_itx_cube' | 'retro_beige_tower';
  shortLabel: string;
  moboStandard: 'ATX' | 'E-ATX' | 'Mini-ITX' | 'AT/ATX';
  dimensionsMm: string;
  volumeLiters: number;
  powerMode: 'off' | 'booting' | 'idle' | 'gaming' | 'rendering' | 'sleep';
  fanCurve: 'silent' | 'balanced' | 'turbo';
  rgbLabel: string;
  rgbHex: string;
  sidePanelOpen: boolean;
  hasGlassPanel: boolean;
  cpuTempC: number;
  gpuTempC: number;
  wattageW: number;
  psuRatedWatts: number;
  psuLoadPct: number;
  fanRpm: number;
  airflowCfm: number;
  noiseDbA: number;
  postCode: string;
  lastEvent: string;
}

export interface InstrumentOverlaySnapshot {
  kind: 'instrument';
  instrumentId:
    | 'upright_piano'
    | 'drum_kit'
    | 'electric_guitar'
    | 'laser_harp'
    | 'xylophone'
    | 'violin'
    | 'saxophone'
    | 'dj_turntable';
  title: string;
  subtitle: string;
  primaryMode: string;
  lastEvent: string;
  autoPlaying: boolean;
  quickButtons: Array<{ id: string; label: string; action: string; payload?: string }>;
  secondaryButtons: Array<{ id: string; label: string; action: string; payload?: string }>;
  hintText: string;
}

export interface CalculatorOverlaySnapshot {
  kind: 'calculator';
  modelName: string;
  archetype: 'desktop' | 'scientific' | 'printing';
  display: string;
  expressionLine: string;
  memory: number;
  error: boolean;
  degMode: boolean;
  lastKey: string | null;
  tapeLines: string[];
}

export interface PrusaMk4sOverlaySnapshot {
  kind: 'prusa_mk4s';
  printerName: string;
  mode: 'printing' | 'probing_loadcell' | 'paused' | 'sheet_flex_complete';
  filamentId: 'pla' | 'petg' | 'pccf';
  filamentLabel: string;
  filamentColorHex: string;
  modelId: 'benchy' | 'hex_gear' | 'cali_tower';
  modelLabel: string;
  gcodeFile: string;
  peiSheetLabel: string;
  printProgressPct: number;
  currentLayer: number;
  totalLayers: number;
  estMinutesMk4s: number;
  speedMultiplier: 1 | 2 | 5;
  nozzleTempC: number;
  nozzleTargetC: number;
  bedTempC: number;
  bedTargetC: number;
  fan360Pct: number;
  chtFlowMm3s: number;
  probePointDisplay: string;
  loadcellForceGrams: number;
  spoolRemainingPct: number;
  rgbStatusHex: string;
  rgbStatusLabel: string;
  lastEvent: string;
}

export interface GoldenGp162OverlaySnapshot {
  kind: 'golden_gp162';
  variantId: 'gp162_rover' | 'gp162_envy' | 'gp161_envy_lite';
  modelCode: 'GP162-ROVER' | 'GP162' | 'GP161';
  displayName: string;
  shortLabel: string;
  powerOn: boolean;
  electronicLocked: boolean;
  speedSetting: 1 | 2 | 3 | 4 | 5;
  batterySocPct: number;
  batteryConfigLabel: string;
  batteryLeds: [number, number, number, number, number, number, number, number, number, number];
  speedLeds: [number, number, number, number, number];
  gaugeAnimation: string;
  speedAnimation: string;
  drivePermitted: boolean;
  inhibitReason: string | null;
  activeFaultCode: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  activeFaultTitle: string | null;
  activeFaultAction: string | null;
  freewheelDisengaged: boolean;
  chargerConnected: boolean;
  deactivateBlocksInstalled: boolean;
  circuitBreakerTripped: boolean;
  thermalRollbackActive: boolean;
  oonapuActive: boolean;
  demoCruiseActive: boolean;
  seatHeightInches: 21.5 | 22.5;
  armrestsFlippedUp: boolean;
  footplateFoldedUp: boolean;
  joystickLeftHanded: boolean;
  hornActive: boolean;
  linearSpeedMph: number;
  motorCurrentAmps: number;
  controllerTempC: number;
  specsSummary: {
    weightCapacityLbs: number;
    operatingRangeMiles: number;
    turningRadiusInches: number;
    groundClearanceInches: number;
    maxInclineDeg: number;
    maxCurbInches: number;
    dimensionsInchesLabel: string;
    assembledWeightLbs: number;
    partWeightsLabel: string;
    tiresLabel: string;
    emiImmunityVm: number;
  };
  lastEvent: string;
}

export interface PizzaProcessOverlaySnapshot {
  kind: 'pizza_process';
  itemName: string;
  stageId:
    | 'cow_to_cheese'
    | 'tomato_to_sauce'
    | 'dough_stretch'
    | 'sauce_and_cheese'
    | 'baked_zaa'
    | 'full_farm_to_zaa';
  stageStepNumber: number;
  stageTitle: string;
  stageTempLabel: string;
  stageSummary: string;
  sizeInches: 10 | 12 | 16;
  sizeLabel: string;
  toppingStyleId: 'margherita_dop' | 'cup_char_pepperoni' | 'garden_harvest' | 'quattro_formaggi';
  toppingStyleLabel: string;
  hasTomatoSauce: boolean;
  // Tomato -> Sauce (exact 1-tomato conversion)
  tomatoCultivarId: 'san_marzano' | 'roma_paste' | 'heirloom_beefsteak' | 'sweet_cherry';
  tomatoCultivarLabel: string;
  singleTomatoRawG: number;
  saucePrepId: 'raw_neapolitan' | 'simmered_marinara' | 'thick_ny_reduction';
  saucePrepLabel: string;
  saucePerSingleTomatoG: number;
  saucePerSingleTomatoMl: number;
  saucePerSingleTomatoTbsp: number;
  skinSeedPomacePerTomatoG: number;
  pizzaPctFromOneTomato: number;
  slicesCoveredByOneTomato: number;
  tomatoesNeededForOnePizza: number;
  sauceTargetG: number;
  oneTomatoHeadline: string;
  showOneTomatoCoverage: boolean;
  // Cow -> Milk -> Curd -> Mozzarella Cheese
  cowBreedId: 'holstein' | 'hereford' | 'highland' | 'jersey';
  cowBreedLabel: string;
  cowButterfatPct: number;
  cowDailyYieldLiters: number;
  mozzarellaStyle: 'fior_di_latte' | 'low_moisture_aged';
  mozzarellaStyleLabel: string;
  mozzarellaTargetG: number;
  cheeseGramsPerLiterMilk: number;
  milkLitersForOnePizza: number;
  wheyByproductLitersPerPizza: number;
  pizzasPerCowPerDay: number;
  cowToCheeseHeadline: string;
  // Dough, Bake & Slice Pull
  doughBallG: number;
  tipo00FlourG: number;
  hydrationPct: number;
  fermentHours: number;
  bakeProgress01: number;
  bakeStageLabel: string;
  deckTempC: number;
  sliceCount: number;
  slicesRemaining: number;
  pulledSliceIndex: number;
  eatenSlices: boolean[];
  kcalPerSlice: number;
  remainingKcal: number;
  totalPieKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  sodiumMg: number;
  sodiumPerSliceMg: number;
  macroScope: 'per_slice' | 'whole_pie' | 'remaining_pie';
  macroFocusId:
    | 'all'
    | 'dough'
    | 'sauce'
    | 'cheese'
    | 'toppings'
    | 'single_tomato'
    | 'raw_milk';
  macroLine: string;
  lastEvent: string;
}

export interface TrainOpsOverlaySnapshot {
  kind: 'train_ops';
  archetype: 'steam_pacific' | 'bullet_shinkansen' | 'diesel_freight';
  archetypeLabel: string;
  designation: string;
  propulsionLabel: string;
  speedKmh: number;
  maxSpeedKmh: number;
  throttleNotch: number;
  reverser: 'FWD' | 'NEU' | 'REV';
  brakeMode: 'release' | 'service' | 'emergency';
  tractiveEffortKn: number;
  brakePipePsi: number;
  boilerPsi: number;
  boilerWaterPct: number;
  catenaryKv: number;
  dieselRpm: number;
  pantographRaised: boolean;
  doorsOpen: boolean;
  headlightOn: boolean;
  cutawayOpen: boolean;
  coupledCars: number;
  hornActive: boolean;
  odometerKm: number;
  trackGaugeMm: number;
  lastEvent: string;
}

export interface BritishTigerOverlaySnapshot {
  kind: 'british_tiger_tank';
  title: string;
  censusNumber: string;
  liveryLabel: string;
  turretDeg: number;
  gunDeg: number;
  cutawayPct: number;
  wireframe: boolean;
  engineRunning: boolean;
  driving: boolean;
  meteorRpm: number;
  speedKmh: number;
  ammoType: 'apds_mk1' | 'apcbc_mk8' | 'he_mk1';
  ammoLabel: string;
  muzzleVelocityMs: number;
  penetrationMm: number;
  roundsRemaining: number;
  shotsFired: number;
  selectedDetailId: string;
  selectedDetailTitle: string;
  selectedDetailSummary: string;
  selectedDetailSpec: string;
  details: Array<{ id: string; shortLabel: string }>;
  lastEvent: string;
}

export interface HouseBuilderOverlaySnapshot {
  kind: 'house_builder';
  activeStage: number;
  stageLabel: string;
  styleLabel: string;
  storyCount: 1 | 2 | 3;
  activeFloorView: 'all' | 1 | 2 | 3;
  wingMode: 0 | 1 | 2 | 3;
  wingModeLabel: string;
  activePlanPreset: 'ranch_1f' | 'wing_garage_1f' | 'colonial_2f' | 'townhome_3f' | 'custom';
  activeRoomTemplate?: string | null;
  lastStampedSlotId?: string | null;
  roomCount: number;
  roomSchedule: Array<{
    slotId: string;
    floor: 1 | 2 | 3;
    wing: 'core' | 'east' | 'rear';
    zoneLabel: string;
    roomType:
      | 'living'
      | 'kitchen'
      | 'kitchen_island'
      | 'bath'
      | 'primary_bed'
      | 'bedroom'
      | 'office'
      | 'dining'
      | 'laundry'
      | 'garage'
      | 'sunroom'
      | 'theater'
      | 'gym'
      | 'bunk_room'
      | 'pantry';
    roomLabel: string;
    shortLabel: string;
    widthM: number;
    depthM: number;
    areaSqFt: number;
    hasStairCore?: boolean;
    isTerrace?: boolean;
  }>;
  windowStyle: 0 | 1 | 2;
  windowStyleLabel: string;
  lockStyle: 0 | 1 | 2;
  lockStyleLabel: string;
  doorStyle: 0 | 1 | 2;
  doorStyleLabel: string;
  cutawayPct: number;
  frontDoorOpen: boolean;
  lightsOn: boolean;
  inspectZone: 'all' | 'foundation' | 'framing' | 'envelope' | 'mep' | 'finishes';
  floorAreaSqFt: number;
  studCount2x4: number;
  sheathingAndDrywallSheets: number;
  concreteBags80Lb: number;
  shingleBundles: number;
  romexAndPexFeet: number;
  activeSocketsCount: number;
  totalEstimatedUsd: number;
  quakeMagnitude: number;
  stormCategory: 0 | 1 | 2 | 3 | 4 | 5;
  fireMode: 'none' | 'kitchen' | 'attic' | 'wildfire';
  floodDepthM: number;
  seismicStormRetrofit: boolean;
  solarBatteryInstalled: boolean;
  patioPergolaInstalled: boolean;
  atticLadderOpen: boolean;
  yardLandscapeInstalled: boolean;
  pgaG: number;
  baseShearKn: number;
  shearCapacityKn: number;
  interStoryDriftPct: number;
  windSpeedMph: number;
  windPressurePsf: number;
  roofUpliftLbs: number;
  trussTieCapacityLbs: number;
  safetyUtilizationPct: number;
  roofDetached01: number;
  structuralStatus: 'NOMINAL' | 'ELASTIC_LOAD' | 'WARNING_DRIFT' | 'CRITICAL_OVERSTRESS';
  gridOnline: boolean;
  powerStatusLabel: string;
  solarKw: number;
  batterySocPct: number;
  houseLoadKw: number;
  waterMainStatus: string;
  fireAlarmStatus: string;
  engineeringAdvisory: string;
  stressXrayEnabled: boolean;
  peakStudStressPsi: number;
  studUtilizationPct: number;
  stressedStudCount: number;
  criticalStudCount: number;
  upperHeavyMassKg: number;
  upperHeavyLbs: number;
  studStressGrade: 'NOMINAL_SPF' | 'ELASTIC_AMBER' | 'CONCENTRATED_ORANGE' | 'CRITICAL_GLOW';
  studStressAdvisory: string;
  upperFloorHeavyItems: Array<{
    uid: string;
    itemId: string;
    label: string;
    floor: 2 | 3;
    slotId: string;
    zoneLabel: string;
    massKg: number;
  }>;
  bomItems: Array<{
    skuCategory: string;
    itemLabel: string;
    quantity: number;
    unit: string;
    lineTotalUsd: number;
  }>;
  lastEvent: string;
}

export type AssetInteractiveOverlayState =
  | KeypadOverlaySnapshot
  | AppleTreeOverlaySnapshot
  | VegetableGrowthOverlaySnapshot
  | SeatingPoseOverlaySnapshot
  | TableRigOverlaySnapshot
  | VehicleControlOverlaySnapshot
  | PhotoFrameOverlaySnapshot
  | WeaponArmoryOverlaySnapshot
  | EngineCutawayOverlaySnapshot
  | AircraftOpsOverlaySnapshot
  | EmergencyKitOverlaySnapshot
  | ToasterApplianceOverlaySnapshot
  | FoodBakeryOverlaySnapshot
  | LivestockCowOverlaySnapshot
  | LivestockHorseOverlaySnapshot
  | PcbBoardOverlaySnapshot
  | BbqGrillOverlaySnapshot
  | ServicePanelOverlaySnapshot
  | CircuitBreakerOverlaySnapshot
  | DesktopPcOverlaySnapshot
  | InstrumentOverlaySnapshot
  | CalculatorOverlaySnapshot
  | PrusaMk4sOverlaySnapshot
  | GoldenGp162OverlaySnapshot
  | PizzaProcessOverlaySnapshot
  | TrainOpsOverlaySnapshot
  | BritishTigerOverlaySnapshot
  | HouseBuilderOverlaySnapshot;

export interface AssetInteractiveBridge {
  getState: () => AssetInteractiveOverlayState;
  dispatchAction: (action: string, payload?: string) => { toast?: string } | void;
  handlePointerHit?: (hit: THREE.Intersection) => { handled: boolean; toast?: string } | void;
  handleKeyDown?: (key: string) => { handled: boolean; toast?: string } | void;
}

export interface GeneratedAssetHandle {
  root: THREE.Group;
  interactiveDial?: InteractiveDialHandle;
  interactiveBridge?: AssetInteractiveBridge;
  terrainConfig?: TerrainHeightConfig;
  vrmAnchors?: VrmAnchor[];
  partSockets?: PartSocket[];
  needsContinuousLoop: boolean;
  update: (dt: number, elapsed: number, explodeM: number, wind: THREE.Vector3) => void;
  applyImpulse?: (type: 'drop_impact' | 'poke' | 'wind', point: THREE.Vector3, force: THREE.Vector3) => void;
  dispose: () => void;
}

export type FamilyGeneratorFn = (
  recipe: ProceduralRecipe,
  materials: MaterialBundle,
  isSoftwareGl: boolean,
) => GeneratedAssetHandle;
