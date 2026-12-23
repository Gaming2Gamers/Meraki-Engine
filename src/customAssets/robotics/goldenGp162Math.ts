/**
 * Pure Deterministic Technical Specifications, Differential-Drive Kinematics,
 * PG Drives nVR2 50A 10-LED Diagnostics, Comfort Fastener Matrix & Routine Maintenance Engine
 * for Golden Technologies LiteRider Envy Lite (Model GP161), LiteRider Envy (Model GP162),
 * and GP162 24V Robotic Mobility Rover Chassis conversions.
 *
 * Grounded directly in Golden Technologies Owner's Manual (GP161 OM 10.07.2021) & GP162 Spec Sheet.
 */

export type GoldenChassisVariantId = 'gp162_rover' | 'gp162_envy' | 'gp161_envy_lite';

export interface GoldenModelTechnicalSpecs {
  variantId: GoldenChassisVariantId;
  modelCode: 'GP162-ROVER' | 'GP162' | 'GP161';
  displayName: string;
  shortLabel: string;
  manufacturer: string;
  driveArchitecture: 'Rear-Wheel Differential Drive (Twin 24V DC Motor/Gearbox)';
  controllerModel: 'PG Drives nVR2 50A Remote';
  chargerType: 'Off-Board 24V Automatic 3-Pin XLR';
  emiImmunityVm: 20;
  maxSafeInclineDeg: 6;
  maxStepCurbInches: 1.5;
  maxStepCurbM: number;
  maxSpeedMph: 3.5;
  maxSpeedMs: number;
  weightCapacityLbs: number;
  weightCapacityKg: number;
  operatingRangeMiles: number;
  operatingRangeKm: number;
  groundClearanceInches: 2.5;
  groundClearanceM: number;
  turningRadiusInches: 28.5;
  turningRadiusM: number;
  batteryConfigLabel: string;
  batteryNominalVolts: 24;
  batteryAmpHours: 18 | 22;
  batteryWattHours: number;
  batteryChemistry: 'Sealed VRLA AGM / Gel-Cell ONLY';
  lengthInches: number;
  lengthM: number;
  widthInches: 22.5;
  widthM: number;
  overallHeightInchesRange: [number, number];
  overallHeightMRange: [number, number];
  seatTopHeightInchesRange: [21.5, 22.5];
  seatHeightPositions: 2;
  seatHeightIncrementInches: 1.0;
  seatDimensionsInches: { width: 17; depth: 16; backHeight: 16 };
  assembledWeightLbs: number;
  assembledWeightKg: number;
  partWeightsLbs: {
    frontHalf: number;
    rearHalf: number;
    seatWithArmsOrDeck: number;
    batteryPack: number;
  };
  partWeightsKg: {
    frontHalf: number;
    rearHalf: number;
    seatWithArmsOrDeck: number;
    batteryPack: number;
  };
  tires: {
    construction: 'Foam-Filled Flat-Free (Never Inflate / Never Disassemble)';
    rearDriveDiameterInches: 8 | 9;
    rearDriveRadiusM: number;
    frontCasterDiameterInches: 6;
    frontCasterRadiusM: number;
    antiTipDiameterInches: 2 | 3;
    antiTipRadiusM: number;
  };
  frameColorHex: string;
  hasStadiumSeat: boolean;
  hasRoboticPayloadDeck: boolean;
}

const IN_TO_M = 0.0254;
const LB_TO_KG = 0.45359237;
const MPH_TO_MS = 0.44704;
const MI_TO_KM = 1.609344;

export const GOLDEN_MODEL_SPECS: Record<GoldenChassisVariantId, GoldenModelTechnicalSpecs> = {
  gp162_rover: {
    variantId: 'gp162_rover',
    modelCode: 'GP162-ROVER',
    displayName: 'Golden GP162 24V Robotic Rover Chassis',
    shortLabel: 'GP162 Rover',
    manufacturer: 'Golden Technologies, Inc. (Old Forge, PA) · Maker Rover Deck',
    driveArchitecture: 'Rear-Wheel Differential Drive (Twin 24V DC Motor/Gearbox)',
    controllerModel: 'PG Drives nVR2 50A Remote',
    chargerType: 'Off-Board 24V Automatic 3-Pin XLR',
    emiImmunityVm: 20,
    maxSafeInclineDeg: 6,
    maxStepCurbInches: 1.5,
    maxStepCurbM: Number((1.5 * IN_TO_M).toFixed(4)),
    maxSpeedMph: 3.5,
    maxSpeedMs: Number((3.5 * MPH_TO_MS).toFixed(3)),
    weightCapacityLbs: 300,
    weightCapacityKg: Number((300 * LB_TO_KG).toFixed(1)),
    operatingRangeMiles: 15.5,
    operatingRangeKm: Number((15.5 * MI_TO_KM).toFixed(2)),
    groundClearanceInches: 2.5,
    groundClearanceM: Number((2.5 * IN_TO_M).toFixed(4)),
    turningRadiusInches: 28.5,
    turningRadiusM: Number((28.5 * IN_TO_M).toFixed(3)),
    batteryConfigLabel: '2 × 12V 22 AH AGM/Gel (528 Wh)',
    batteryNominalVolts: 24,
    batteryAmpHours: 22,
    batteryWattHours: 528,
    batteryChemistry: 'Sealed VRLA AGM / Gel-Cell ONLY',
    lengthInches: 36.0,
    lengthM: Number((36.0 * IN_TO_M).toFixed(3)),
    widthInches: 22.5,
    widthM: Number((22.5 * IN_TO_M).toFixed(3)),
    overallHeightInchesRange: [23.5, 25.5],
    overallHeightMRange: [Number((23.5 * IN_TO_M).toFixed(3)), Number((25.5 * IN_TO_M).toFixed(3))],
    seatTopHeightInchesRange: [21.5, 22.5],
    seatHeightPositions: 2,
    seatHeightIncrementInches: 1.0,
    seatDimensionsInches: { width: 17, depth: 16, backHeight: 16 },
    assembledWeightLbs: 112.0,
    assembledWeightKg: Number((112.0 * LB_TO_KG).toFixed(2)),
    partWeightsLbs: {
      frontHalf: 37.0,
      rearHalf: 36.0,
      seatWithArmsOrDeck: 6.0,
      batteryPack: 33.0,
    },
    partWeightsKg: {
      frontHalf: Number((37.0 * LB_TO_KG).toFixed(2)),
      rearHalf: Number((36.0 * LB_TO_KG).toFixed(2)),
      seatWithArmsOrDeck: Number((6.0 * LB_TO_KG).toFixed(2)),
      batteryPack: Number((33.0 * LB_TO_KG).toFixed(2)),
    },
    tires: {
      construction: 'Foam-Filled Flat-Free (Never Inflate / Never Disassemble)',
      rearDriveDiameterInches: 9,
      rearDriveRadiusM: Number((4.5 * IN_TO_M).toFixed(4)),
      frontCasterDiameterInches: 6,
      frontCasterRadiusM: Number((3.0 * IN_TO_M).toFixed(4)),
      antiTipDiameterInches: 3,
      antiTipRadiusM: Number((1.5 * IN_TO_M).toFixed(4)),
    },
    frameColorHex: '#b91c1c',
    hasStadiumSeat: false,
    hasRoboticPayloadDeck: true,
  },
  gp162_envy: {
    variantId: 'gp162_envy',
    modelCode: 'GP162',
    displayName: 'Golden LiteRider Envy (Model GP162)',
    shortLabel: 'GP162 Envy',
    manufacturer: 'Golden Technologies, Inc. (401 Bridge St, Old Forge, PA 18518)',
    driveArchitecture: 'Rear-Wheel Differential Drive (Twin 24V DC Motor/Gearbox)',
    controllerModel: 'PG Drives nVR2 50A Remote',
    chargerType: 'Off-Board 24V Automatic 3-Pin XLR',
    emiImmunityVm: 20,
    maxSafeInclineDeg: 6,
    maxStepCurbInches: 1.5,
    maxStepCurbM: Number((1.5 * IN_TO_M).toFixed(4)),
    maxSpeedMph: 3.5,
    maxSpeedMs: Number((3.5 * MPH_TO_MS).toFixed(3)),
    weightCapacityLbs: 300,
    weightCapacityKg: Number((300 * LB_TO_KG).toFixed(1)),
    operatingRangeMiles: 15.5,
    operatingRangeKm: Number((15.5 * MI_TO_KM).toFixed(2)),
    groundClearanceInches: 2.5,
    groundClearanceM: Number((2.5 * IN_TO_M).toFixed(4)),
    turningRadiusInches: 28.5,
    turningRadiusM: Number((28.5 * IN_TO_M).toFixed(3)),
    batteryConfigLabel: '2 × 12V 22 AH AGM/Gel (528 Wh)',
    batteryNominalVolts: 24,
    batteryAmpHours: 22,
    batteryWattHours: 528,
    batteryChemistry: 'Sealed VRLA AGM / Gel-Cell ONLY',
    lengthInches: 36.0,
    lengthM: Number((36.0 * IN_TO_M).toFixed(3)),
    widthInches: 22.5,
    widthM: Number((22.5 * IN_TO_M).toFixed(3)),
    overallHeightInchesRange: [34.0, 35.0],
    overallHeightMRange: [Number((34.0 * IN_TO_M).toFixed(3)), Number((35.0 * IN_TO_M).toFixed(3))],
    seatTopHeightInchesRange: [21.5, 22.5],
    seatHeightPositions: 2,
    seatHeightIncrementInches: 1.0,
    seatDimensionsInches: { width: 17, depth: 16, backHeight: 16 },
    assembledWeightLbs: 129.0,
    assembledWeightKg: Number((129.0 * LB_TO_KG).toFixed(2)),
    partWeightsLbs: {
      frontHalf: 37.0,
      rearHalf: 36.0,
      seatWithArmsOrDeck: 23.0,
      batteryPack: 33.0,
    },
    partWeightsKg: {
      frontHalf: Number((37.0 * LB_TO_KG).toFixed(2)),
      rearHalf: Number((36.0 * LB_TO_KG).toFixed(2)),
      seatWithArmsOrDeck: Number((23.0 * LB_TO_KG).toFixed(2)),
      batteryPack: Number((33.0 * LB_TO_KG).toFixed(2)),
    },
    tires: {
      construction: 'Foam-Filled Flat-Free (Never Inflate / Never Disassemble)',
      rearDriveDiameterInches: 9,
      rearDriveRadiusM: Number((4.5 * IN_TO_M).toFixed(4)),
      frontCasterDiameterInches: 6,
      frontCasterRadiusM: Number((3.0 * IN_TO_M).toFixed(4)),
      antiTipDiameterInches: 3,
      antiTipRadiusM: Number((1.5 * IN_TO_M).toFixed(4)),
    },
    frameColorHex: '#b91c1c',
    hasStadiumSeat: true,
    hasRoboticPayloadDeck: false,
  },
  gp161_envy_lite: {
    variantId: 'gp161_envy_lite',
    modelCode: 'GP161',
    displayName: 'Golden LiteRider Envy Lite (Model GP161)',
    shortLabel: 'GP161 Lite',
    manufacturer: 'Golden Technologies, Inc. (401 Bridge St, Old Forge, PA 18518)',
    driveArchitecture: 'Rear-Wheel Differential Drive (Twin 24V DC Motor/Gearbox)',
    controllerModel: 'PG Drives nVR2 50A Remote',
    chargerType: 'Off-Board 24V Automatic 3-Pin XLR',
    emiImmunityVm: 20,
    maxSafeInclineDeg: 6,
    maxStepCurbInches: 1.5,
    maxStepCurbM: Number((1.5 * IN_TO_M).toFixed(4)),
    maxSpeedMph: 3.5,
    maxSpeedMs: Number((3.5 * MPH_TO_MS).toFixed(3)),
    weightCapacityLbs: 250,
    weightCapacityKg: Number((250 * LB_TO_KG).toFixed(1)),
    operatingRangeMiles: 7.25,
    operatingRangeKm: Number((7.25 * MI_TO_KM).toFixed(2)),
    groundClearanceInches: 2.5,
    groundClearanceM: Number((2.5 * IN_TO_M).toFixed(4)),
    turningRadiusInches: 28.5,
    turningRadiusM: Number((28.5 * IN_TO_M).toFixed(3)),
    batteryConfigLabel: '2 × 12V 18 AH AGM/Gel (432 Wh)',
    batteryNominalVolts: 24,
    batteryAmpHours: 18,
    batteryWattHours: 432,
    batteryChemistry: 'Sealed VRLA AGM / Gel-Cell ONLY',
    lengthInches: 33.25,
    lengthM: Number((33.25 * IN_TO_M).toFixed(3)),
    widthInches: 22.5,
    widthM: Number((22.5 * IN_TO_M).toFixed(3)),
    overallHeightInchesRange: [34.0, 35.0],
    overallHeightMRange: [Number((34.0 * IN_TO_M).toFixed(3)), Number((35.0 * IN_TO_M).toFixed(3))],
    seatTopHeightInchesRange: [21.5, 22.5],
    seatHeightPositions: 2,
    seatHeightIncrementInches: 1.0,
    seatDimensionsInches: { width: 17, depth: 16, backHeight: 16 },
    assembledWeightLbs: 113.0,
    assembledWeightKg: Number((113.0 * LB_TO_KG).toFixed(2)),
    partWeightsLbs: {
      frontHalf: 34.5,
      rearHalf: 30.5,
      seatWithArmsOrDeck: 23.0,
      batteryPack: 25.0,
    },
    partWeightsKg: {
      frontHalf: Number((34.5 * LB_TO_KG).toFixed(2)),
      rearHalf: Number((30.5 * LB_TO_KG).toFixed(2)),
      seatWithArmsOrDeck: Number((23.0 * LB_TO_KG).toFixed(2)),
      batteryPack: Number((25.0 * LB_TO_KG).toFixed(2)),
    },
    tires: {
      construction: 'Foam-Filled Flat-Free (Never Inflate / Never Disassemble)',
      rearDriveDiameterInches: 8,
      rearDriveRadiusM: Number((4.0 * IN_TO_M).toFixed(4)),
      frontCasterDiameterInches: 6,
      frontCasterRadiusM: Number((3.0 * IN_TO_M).toFixed(4)),
      antiTipDiameterInches: 2,
      antiTipRadiusM: Number((1.0 * IN_TO_M).toFixed(4)),
    },
    frameColorHex: '#94a3b8',
    hasStadiumSeat: true,
    hasRoboticPayloadDeck: false,
  },
};

export interface GoldenComfortAdjustmentSpec {
  index: number;
  settingName: string;
  toolsRequired: string;
  rangeOrRule: string;
  manualFigure: string;
}

/**
 * Exact 7 Comfort Adjustments & Required Metric Tools from Manual Pages 3, 15–21:
 * Socket/Wrenches: 17mm, 14mm, 10mm, 8mm | Allen Wrenches: 8mm, 5mm, 4mm.
 */
export const GOLDEN_COMFORT_ADJUSTMENTS: GoldenComfortAdjustmentSpec[] = [
  {
    index: 1,
    settingName: 'Seat / Payload Post Height',
    toolsRequired: '17mm Wrench (lock nut) + 8mm Allen (bolt + washer + stop)',
    rangeOrRule: '2 positions (21.5" or 22.5", 1.0" increment); keep stop on original side',
    manualFigure: 'Fig. 7 (p. 18)',
  },
  {
    index: 2,
    settingName: 'Armrest Width & Optional Seat Belt',
    toolsRequired: '4mm Allen Wrench (rear receiver adjustment screws)',
    rangeOrRule: 'Slide tubular arms symmetrically in rear receiver bar & retighten',
    manualFigure: 'Figs. 4 & 8 (pp. 15, 19)',
  },
  {
    index: 3,
    settingName: 'Armrest Flip-Up Pitch Angle',
    toolsRequired: '14mm Wrench (jam nut CW to loosen) + 5mm Allen (bolt CW raises)',
    rangeOrRule: 'Lift arm up, dial stop bolt for level forearm support, lock jam nut CCW',
    manualFigure: 'Fig. 9 (p. 19)',
  },
  {
    index: 4,
    settingName: 'Footplate Pitch Angle',
    toolsRequired: '17mm Wrench (jam nut CCW to loosen) + 8mm Allen (CCW increases angle)',
    rangeOrRule: 'Fold footplate upward to expose stop bolt, set angle, retighten jam nut',
    manualFigure: 'Fig. 10 (p. 20)',
  },
  {
    index: 5,
    settingName: 'Footplate Vertical Height',
    toolsRequired: '10mm Socket (lock nuts) + 4mm Allen (through-bolts)',
    rangeOrRule: 'Lift front shroud off base, align bracket holes, reinstall & torque bolts',
    manualFigure: 'Fig. 11 (p. 20)',
  },
  {
    index: 6,
    settingName: 'Joystick Bracket Extension Length',
    toolsRequired: 'Tool-less Under-Armrest Knurled Adjustment Knob',
    rangeOrRule: 'Slide square mounting tube in/out to ergonomic reach & secure cable clip',
    manualFigure: 'Figs. 5 & 12 (pp. 16, 21)',
  },
  {
    index: 7,
    settingName: 'Left / Right Reversible Joystick Side',
    toolsRequired: '5mm Allen Wrench (2 armrest bracket bolts) + thumb knob',
    rangeOrRule: 'Transfer bracket & harness clip to left or right armrest; never trail cable',
    manualFigure: 'Fig. 13 (p. 21)',
  },
];

export interface Nvr2DiagnosticFaultSpec {
  flashCount: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  shortTitle: string;
  subsystem: 'battery' | 'left_motor' | 'right_motor' | 'charger_inhibit' | 'joystick' | 'controller' | 'parking_brake';
  manualMeaning: string;
  selfHelpAction: string;
}

/**
 * Exact PG Drives nVR2 1–10 Flashing LED Self-Help Diagnostic Codes (Manual Page 26).
 */
export const NVR2_FAULT_CODES: Record<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10, Nvr2DiagnosticFaultSpec> = {
  1: {
    flashCount: 1,
    shortTitle: '1 LED · Battery Low / Bad Connection',
    subsystem: 'battery',
    manualMeaning: 'The battery needs charging or there is a bad connection to the battery.',
    selfHelpAction: 'Check battery pack seating & terminals; if connections are solid, charge 6–8h immediately.',
  },
  2: {
    flashCount: 2,
    shortTitle: '2 LEDs · Left Motor Disconnected',
    subsystem: 'left_motor',
    manualMeaning: 'The left-hand 24V drive motor has a bad or open connection.',
    selfHelpAction: 'Power OFF and inspect left transaxle motor harness plug between front & rear halves.',
  },
  3: {
    flashCount: 3,
    shortTitle: '3 LEDs · Left Motor Short to Battery',
    subsystem: 'left_motor',
    manualMeaning: 'The left-hand motor has a short circuit to a battery connection.',
    selfHelpAction: 'Switch OFF immediately, disconnect battery pack, and contact Golden service.',
  },
  4: {
    flashCount: 4,
    shortTitle: '4 LEDs · Right Motor Disconnected',
    subsystem: 'right_motor',
    manualMeaning: 'The right-hand 24V drive motor has a bad or open connection.',
    selfHelpAction: 'Power OFF and inspect right transaxle motor harness plug.',
  },
  5: {
    flashCount: 5,
    shortTitle: '5 LEDs · Right Motor Short to Battery',
    subsystem: 'right_motor',
    manualMeaning: 'The right-hand motor has a short circuit to a battery connection.',
    selfHelpAction: 'Switch OFF immediately, disconnect battery pack, and contact Golden service.',
  },
  6: {
    flashCount: 6,
    shortTitle: '6 LEDs · Charger / External Drive Inhibit',
    subsystem: 'charger_inhibit',
    manualMeaning: 'The chassis is prevented from driving by an external inhibit signal (3-pin XLR charger plugged in).',
    selfHelpAction: 'Unplug the 3-pin XLR off-board charger, then cycle nVR2 On/Off button OFF and ON.',
  },
  7: {
    flashCount: 7,
    shortTitle: '7 LEDs · Joystick Centering Fault',
    subsystem: 'joystick',
    manualMeaning: 'A joystick gimbal fault is indicated or gimbal failed neutral calibration.',
    selfHelpAction: 'Ensure joystick returns freely to center neutral before switching nVR2 power ON.',
  },
  8: {
    flashCount: 8,
    shortTitle: '8 LEDs · nVR2 50A Control System Fault',
    subsystem: 'controller',
    manualMeaning: 'Internal nVR2 50A power module or yellow T-connector communication trip.',
    selfHelpAction: 'Verify yellow T-connector & all module plugs are mated securely (do not open nVR2).',
  },
  9: {
    flashCount: 9,
    shortTitle: '9 LEDs · Electromagnetic Parking Brake Open',
    subsystem: 'parking_brake',
    manualMeaning: 'The electromagnetic parking brakes have a bad connection or freewheel levers are down.',
    selfHelpAction: 'Pull both yellow rear freewheel levers UP to DRIVE and verify brake coil plugs.',
  },
  10: {
    flashCount: 10,
    shortTitle: '10 LEDs · Excessive Voltage (>30V)',
    subsystem: 'battery',
    manualMeaning: 'An excessive voltage has been applied to the nVR2 control system (often loose battery contact during regen).',
    selfHelpAction: 'Check battery box contacts and verify only the Golden 24V AGM/Gel charger is used.',
  },
};

export interface GoldenRoutineMaintRule {
  id: string;
  interval: 'Initial (0h)' | 'Daily' | 'Weekly / Stored' | 'Monthly' | 'Warranty';
  title: string;
  detail: string;
}

/**
 * Complete Routine Maintenance, Battery Conditioning, Cleaning Prohibitions & Warranty Rules (Pages 30–32, 37–38).
 */
export const GOLDEN_MAINTENANCE_CHECKLIST: GoldenRoutineMaintRule[] = [
  {
    id: 'init_12h_condition',
    interval: 'Initial (0h)',
    title: 'Remove 2 Deactivate Blocks & Condition New AGM/Gel Pack 12 Hours',
    detail: 'Pull battery pack up, remove both underside "Remove to activate" blocks (Fig. 2A), and charge 12 full hours prior to first drive even if 10 LEDs read full.',
  },
  {
    id: 'daily_charge_6_8h',
    interval: 'Daily',
    title: 'Overnight 6–8 Hour Automatic Off-Board XLR Charge',
    detail: 'Plug supplied 24V off-board XLR charger into front of nVR2 joystick (Fig. 17) or bottom of battery pack (Fig. 18) after every daily run; never use wet/automotive chargers or deep-drain.',
  },
  {
    id: 'daily_joystick_rigging',
    interval: 'Daily',
    title: 'Power-Off Joystick Neutral-Return, Boot & Fastener Inspection',
    detail: 'With power OFF, verify gimbal springs cleanly to center and rubber gaiter boot is intact (never self-repair nVR2!). Check seat pin, 4mm/5mm arm bolts, and footplate hardware.',
  },
  {
    id: 'stored_monthly_disconnect',
    interval: 'Weekly / Stored',
    title: 'Storage >1 Week: Charge 100%, Lift Pack to Disconnect & Check Monthly',
    detail: 'Fully charge before storing >7 days, pull battery pack off base contacts, store indoors dry (never freezing/rain), and top-up once per month.',
  },
  {
    id: 'cleaning_sealed_bearings',
    interval: 'Monthly',
    title: 'Sealed Bearings (Zero Lube) · Damp Cloth Only · NO Armor All or Solvents',
    detail: 'Wheel bearings are permanently sealed. Wipe ABS/vinyl with damp mild-soap cloth—NEVER use free-flowing water, tire solvents, or Armor All (severe slip hazard).',
  },
  {
    id: 'warranty_tiers',
    interval: 'Warranty',
    title: '5-Yr Steel Frame & Seat Post · 13-Mo Drivetrain & nVR2 · 12-Mo Batteries',
    detail: 'Covers structural welds/post 5 yrs; motor/gearbox, electric brake, nVR2, charger, harnesses & forks 13 mos; AGM/Gel cells 12 mos (excludes flat-free tires, brushes, shrouds & pads).',
  },
];

export type Nvr2BatteryGaugeAnimation =
  | 'off'
  | 'steady'
  | 'slow_flash'
  | 'step_up_charging'
  | 'ripple_oonapu'
  | 'rapid_fault_flash';

export type Nvr2SpeedBarAnimation =
  | 'off'
  | 'steady'
  | 'ripple_locked'
  | 'flash_thermal_limit';

export interface GoldenGp162SimState {
  variantId: GoldenChassisVariantId;
  powerOn: boolean;
  electronicLocked: boolean;
  speedSetting: 1 | 2 | 3 | 4 | 5;
  batterySoc01: number;
  freewheelDisengaged: boolean;
  chargerConnected: boolean;
  chargerRestartRequired: boolean;
  deactivateBlocksInstalled: boolean;
  circuitBreakerTripped: boolean;
  breakerCooldownSec: number;
  thermalRollbackActive: boolean;
  controllerTempC: number;
  oonapuActive: boolean;
  injectedFaultCode: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  joystickForward01: number;
  joystickTurn01: number;
  demoCruiseActive: boolean;
  seatHeightSlot: 0 | 1;
  armrestsFlippedUp: boolean;
  footplateFoldedUp: boolean;
  joystickLeftHanded: boolean;
  hornTimerSec: number;
  leftWheelAngleRad: number;
  rightWheelAngleRad: number;
  frontCasterYawRad: number;
  linearSpeedMs: number;
  yawRateRadS: number;
  motorCurrentAmps: number;
  lastEvent: string;
}

export interface Nvr2LedEvaluation {
  /** 10 battery LEDs: indices 0..2 Red, 3..6 Amber, 7..9 Green (brightness 0..1) */
  batteryLeds: [number, number, number, number, number, number, number, number, number, number];
  /** 5 speed LEDs: indices 0..4 Amber/Yellow (brightness 0..1) */
  speedLeds: [number, number, number, number, number];
  gaugeAnimation: Nvr2BatteryGaugeAnimation;
  speedAnimation: Nvr2SpeedBarAnimation;
  activeFaultCode: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  activeFaultSpec: Nvr2DiagnosticFaultSpec | null;
  drivePermitted: boolean;
  inhibitReason: string | null;
  litBatteryBarCount: number;
}

export const NVR2_BATTERY_LED_HEX: readonly [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
] = [
  '#ef4444',
  '#ef4444',
  '#ef4444',
  '#f59e0b',
  '#f59e0b',
  '#f59e0b',
  '#f59e0b',
  '#22c55e',
  '#22c55e',
  '#22c55e',
];

export function resolveVariantFromIndex(idx: number): GoldenChassisVariantId {
  const n = Math.round(idx);
  if (n === 1) return 'gp162_envy';
  if (n === 2) return 'gp161_envy_lite';
  return 'gp162_rover';
}

export function createInitialGoldenGp162State(params?: {
  variantIndex?: number;
  speedSetting?: number;
  seatHeightSlot?: number;
  joystickSide?: number;
}): GoldenGp162SimState {
  const variantId = resolveVariantFromIndex(params?.variantIndex ?? 0);
  const rawSpeed = Math.round(params?.speedSetting ?? 3);
  const speedSetting = Math.min(5, Math.max(1, rawSpeed)) as 1 | 2 | 3 | 4 | 5;
  const seatHeightSlot = Math.round(params?.seatHeightSlot ?? 0) >= 1 ? 1 : 0;
  const joystickLeftHanded = Math.round(params?.joystickSide ?? 0) === 1;

  return {
    variantId,
    powerOn: true,
    electronicLocked: false,
    speedSetting,
    batterySoc01: 0.92,
    freewheelDisengaged: false,
    chargerConnected: false,
    chargerRestartRequired: false,
    deactivateBlocksInstalled: false,
    circuitBreakerTripped: false,
    breakerCooldownSec: 0,
    thermalRollbackActive: false,
    controllerTempC: 31,
    oonapuActive: false,
    injectedFaultCode: 0,
    joystickForward01: 0.42,
    joystickTurn01: 0,
    demoCruiseActive: true,
    seatHeightSlot,
    armrestsFlippedUp: false,
    footplateFoldedUp: false,
    joystickLeftHanded,
    hornTimerSec: 0,
    leftWheelAngleRad: 0,
    rightWheelAngleRad: 0,
    frontCasterYawRad: 0,
    linearSpeedMs: 0.4,
    yawRateRadS: 0,
    motorCurrentAmps: 8.4,
    lastEvent: `${GOLDEN_MODEL_SPECS[variantId].shortLabel} nVR2 50A online · Speed ${speedSetting}/5 · 20 V/m EMI OK`,
  };
}

/**
 * Evaluates the exact PG Drives nVR2 10-LED Battery/Diagnostic Array, 5-LED Speed/Profile Array,
 * and hardware drive-inhibit safety chain at elapsed timestamp `elapsedSec`.
 */
export function evaluateNvr2DisplayAndSafety(
  state: GoldenGp162SimState,
  elapsedSec = 0,
): Nvr2LedEvaluation {
  const zero10: Nvr2LedEvaluation['batteryLeds'] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const zero5: Nvr2LedEvaluation['speedLeds'] = [0, 0, 0, 0, 0];

  // 1. Shipping Deactivate Blocks or Tripped Main Circuit Breaker physically open the 24V battery rail
  if (state.deactivateBlocksInstalled) {
    return {
      batteryLeds: zero10,
      speedLeds: zero5,
      gaugeAnimation: 'off',
      speedAnimation: 'off',
      activeFaultCode: 0,
      activeFaultSpec: null,
      drivePermitted: false,
      inhibitReason: '2 Shipping Deactivate Blocks installed under battery pack (Fig. 2A — remove to power up)',
      litBatteryBarCount: 0,
    };
  }

  if (state.circuitBreakerTripped) {
    return {
      batteryLeds: zero10,
      speedLeds: zero5,
      gaugeAnimation: 'off',
      speedAnimation: 'off',
      activeFaultCode: 0,
      activeFaultSpec: null,
      drivePermitted: false,
      inhibitReason:
        state.breakerCooldownSec > 0
          ? `Main Circuit Breaker tripped — wait ${Math.ceil(state.breakerCooldownSec)}s then press reset under battery handle`
          : 'Main Circuit Breaker tripped — press reset button under battery handle (Fig. 16)',
      litBatteryBarCount: 0,
    };
  }

  // 2. Off-Board XLR Charger connected -> Battery gauge steps up 1..10 & inhibits driving (Code 6 if driven)
  if (state.chargerConnected) {
    const stepCount = (Math.floor(Math.max(0, elapsedSec) * 4) % 10) + 1;
    const leds = zero10.map((_, idx) => (idx < stepCount ? 1 : 0.08)) as Nvr2LedEvaluation['batteryLeds'];
    return {
      batteryLeds: leds,
      speedLeds: zero5,
      gaugeAnimation: 'step_up_charging',
      speedAnimation: 'off',
      activeFaultCode: 6,
      activeFaultSpec: NVR2_FAULT_CODES[6],
      drivePermitted: false,
      inhibitReason: 'Off-Board 3-pin XLR Charger connected — unplug & cycle On/Off before driving',
      litBatteryBarCount: stepCount,
    };
  }

  if (!state.powerOn) {
    return {
      batteryLeds: zero10,
      speedLeds: zero5,
      gaugeAnimation: 'off',
      speedAnimation: 'off',
      activeFaultCode: 0,
      activeFaultSpec: null,
      drivePermitted: false,
      inhibitReason: 'nVR2 power switched OFF',
      litBatteryBarCount: 0,
    };
  }

  // 3. Determine active hardware/diagnostic fault code
  let faultCode: Nvr2LedEvaluation['activeFaultCode'] = state.injectedFaultCode;
  if (faultCode === 0 && state.freewheelDisengaged) {
    faultCode = 9; // Electromagnetic parking brakes mechanically disengaged (Freewheel levers pushed down)
  } else if (faultCode === 0 && state.chargerRestartRequired) {
    faultCode = 6; // Must cycle nVR2 OFF and ON after unplugging charger (Manual p. 24)
  }

  if (faultCode !== 0) {
    const blinkOn = Math.floor(Math.max(0, elapsedSec) * 6.5) % 2 === 0;
    const leds = zero10.map((_, idx) =>
      idx < faultCode ? (blinkOn ? 1 : 0.14) : 0,
    ) as Nvr2LedEvaluation['batteryLeds'];
    const spec = NVR2_FAULT_CODES[faultCode];
    return {
      batteryLeds: leds,
      speedLeds: zero5,
      gaugeAnimation: 'rapid_fault_flash',
      speedAnimation: 'off',
      activeFaultCode: faultCode,
      activeFaultSpec: spec,
      drivePermitted: false,
      inhibitReason: spec.shortTitle,
      litBatteryBarCount: faultCode,
    };
  }

  // 4. Electronic Key-Sequence Lock (Speed LEDs ripple up and down, Manual p. 27)
  if (state.electronicLocked) {
    const bounce = Math.floor(Math.max(0, elapsedSec) * 6) % 8;
    const activeIdx = bounce <= 4 ? bounce : 8 - bounce;
    const speedLeds = zero5.map((_, idx) => (idx === activeIdx ? 1 : 0.12)) as Nvr2LedEvaluation['speedLeds'];
    const litBars = Math.max(1, Math.min(10, Math.round(state.batterySoc01 * 10)));
    const batLeds = zero10.map((_, idx) => (idx < litBars ? 1 : 0)) as Nvr2LedEvaluation['batteryLeds'];
    return {
      batteryLeds: batLeds,
      speedLeds,
      gaugeAnimation: 'steady',
      speedAnimation: 'ripple_locked',
      activeFaultCode: 0,
      activeFaultSpec: null,
      drivePermitted: false,
      inhibitReason: 'nVR2 Electronic Lock active — deflect Forward beep, Reverse beep, Release to unlock',
      litBatteryBarCount: litBars,
    };
  }

  // 5. OONAPU (Out Of Neutral At Power Up -> Battery Gauge Ripples, Manual p. 24)
  if (state.oonapuActive) {
    const rippleIdx = Math.floor(Math.max(0, elapsedSec) * 10) % 10;
    const leds = zero10.map((_, idx) =>
      idx === rippleIdx || idx === (rippleIdx + 1) % 10 ? 1 : 0.15,
    ) as Nvr2LedEvaluation['batteryLeds'];
    const speedLeds = zero5.map((_, idx) => (idx < state.speedSetting ? 1 : 0)) as Nvr2LedEvaluation['speedLeds'];
    return {
      batteryLeds: leds,
      speedLeds,
      gaugeAnimation: 'ripple_oonapu',
      speedAnimation: 'steady',
      activeFaultCode: 0,
      activeFaultSpec: null,
      drivePermitted: false,
      inhibitReason: 'OONAPU (Out Of Neutral At Power Up) — release joystick to neutral to clear',
      litBatteryBarCount: 2,
    };
  }

  // 6. Normal Operating Mode (Steady or Low-Battery Slow Flash + Thermal Rollback Speed Flash)
  const litBars = Math.max(1, Math.min(10, Math.ceil(state.batterySoc01 * 10)));
  const isLowBattery = litBars <= 2;
  const slowOn = !isLowBattery || Math.floor(Math.max(0, elapsedSec) * 1.8) % 2 === 0;
  const batteryLeds = zero10.map((_, idx) =>
    idx < litBars ? (slowOn ? 1 : 0.22) : 0,
  ) as Nvr2LedEvaluation['batteryLeds'];

  const thermalFlashOn = !state.thermalRollbackActive || Math.floor(Math.max(0, elapsedSec) * 3.5) % 2 === 0;
  const speedLeds = zero5.map((_, idx) =>
    idx < state.speedSetting ? (thermalFlashOn ? 1 : 0.2) : 0,
  ) as Nvr2LedEvaluation['speedLeds'];

  return {
    batteryLeds,
    speedLeds,
    gaugeAnimation: isLowBattery ? 'slow_flash' : 'steady',
    speedAnimation: state.thermalRollbackActive ? 'flash_thermal_limit' : 'steady',
    activeFaultCode: 0,
    activeFaultSpec: null,
    drivePermitted: true,
    inhibitReason: null,
    litBatteryBarCount: litBars,
  };
}

export interface DifferentialDriveKinematics {
  linearSpeedMs: number;
  linearSpeedMph: number;
  yawRateRadS: number;
  leftWheelOmegaRadS: number;
  rightWheelOmegaRadS: number;
  motorCurrentAmps: number;
  parkingBrakeEngaged: boolean;
}

/**
 * Computes proportional 5-speed rear-wheel differential-drive kinematics:
 * - Forward speed scales linearly with `speedSetting / 5` up to `3.5 mph` (`1.565 m/s`).
 * - Reverse speed, acceleration, and deceleration scale proportionally (`0.55×` safety reverse ratio, Manual p. 22).
 * - Thermal Rollback automatically halves speed to shed controller heat load (Manual p. 29).
 */
export function solveGoldenDifferentialDrive(state: GoldenGp162SimState): DifferentialDriveKinematics {
  const specs = GOLDEN_MODEL_SPECS[state.variantId];
  const safety = evaluateNvr2DisplayAndSafety(state, 0);

  if (!safety.drivePermitted) {
    return {
      linearSpeedMs: 0,
      linearSpeedMph: 0,
      yawRateRadS: 0,
      leftWheelOmegaRadS: 0,
      rightWheelOmegaRadS: 0,
      motorCurrentAmps: state.powerOn && !state.deactivateBlocksInstalled && !state.circuitBreakerTripped ? 0.45 : 0,
      parkingBrakeEngaged: !state.freewheelDisengaged,
    };
  }

  const speedScale = 0.22 + (state.speedSetting - 1) * (0.78 / 4); // Speed 1 = 22% indoor .. Speed 5 = 100% (3.5 mph)
  const thermalFactor = state.thermalRollbackActive ? 0.48 : 1.0;
  const cmdFwd = Math.max(-1, Math.min(1, state.joystickForward01));
  const cmdTurn = Math.max(-1, Math.min(1, state.joystickTurn01));

  const dirFactor = cmdFwd < 0 ? 0.55 : 1.0; // Proportional reverse speed cap (Manual p. 22)
  const linearSpeedMs = cmdFwd * specs.maxSpeedMs * speedScale * thermalFactor * dirFactor;
  const trackWidthM = 0.485; // Center-to-center rear wheel track inside 22.5" (0.572m) overall width
  const maxYawRate = (specs.maxSpeedMs * speedScale * thermalFactor) / Math.max(0.35, specs.turningRadiusM * 0.5);
  const yawRateRadS = -cmdTurn * maxYawRate * 0.65;

  const vLeft = linearSpeedMs - yawRateRadS * (trackWidthM * 0.5);
  const vRight = linearSpeedMs + yawRateRadS * (trackWidthM * 0.5);
  const wheelR = specs.tires.rearDriveRadiusM;

  const leftWheelOmegaRadS = vLeft / wheelR;
  const rightWheelOmegaRadS = vRight / wheelR;

  const effort01 = Math.min(1, Math.hypot(cmdFwd, cmdTurn * 0.8));
  const motorCurrentAmps = Number(
    (0.6 + effort01 * (state.variantId === 'gp161_envy_lite' ? 18.5 : 22.5) * speedScale * thermalFactor).toFixed(1),
  );
  const parkingBrakeEngaged = Math.abs(cmdFwd) < 0.02 && Math.abs(cmdTurn) < 0.02 && !state.freewheelDisengaged;

  return {
    linearSpeedMs: Number(linearSpeedMs.toFixed(3)),
    linearSpeedMph: Number((linearSpeedMs / MPH_TO_MS).toFixed(2)),
    yawRateRadS: Number(yawRateRadS.toFixed(3)),
    leftWheelOmegaRadS: Number(leftWheelOmegaRadS.toFixed(3)),
    rightWheelOmegaRadS: Number(rightWheelOmegaRadS.toFixed(3)),
    motorCurrentAmps,
    parkingBrakeEngaged,
  };
}

export function stepGoldenGp162Sim(
  prev: GoldenGp162SimState,
  dtSec: number,
  _elapsedSec: number,
): GoldenGp162SimState {
  const dt = Math.max(0, Math.min(0.1, dtSec));
  if (dt === 0) return prev;

  let next = { ...prev };

  if (next.hornTimerSec > 0) {
    next.hornTimerSec = Math.max(0, next.hornTimerSec - dt);
  }
  if (next.breakerCooldownSec > 0) {
    next.breakerCooldownSec = Math.max(0, next.breakerCooldownSec - dt);
  }

  // Charging replenishes battery state of charge smoothly
  if (next.chargerConnected && !next.deactivateBlocksInstalled) {
    next.batterySoc01 = Math.min(1, next.batterySoc01 + dt * 0.018);
  }

  // Thermal cooldown when resting or powered off
  if (!next.powerOn || !next.demoCruiseActive || Math.abs(next.joystickForward01) < 0.05) {
    next.controllerTempC = Math.max(26, next.controllerTempC - dt * 2.4);
    if (next.thermalRollbackActive && next.controllerTempC <= 42) {
      next.thermalRollbackActive = false;
      next.lastEvent = 'nVR2 cooled to nominal 42°C — Thermal Rollback cleared automatically';
    }
  }

  const kin = solveGoldenDifferentialDrive(next);
  next.linearSpeedMs = kin.linearSpeedMs;
  next.yawRateRadS = kin.yawRateRadS;
  next.motorCurrentAmps = kin.motorCurrentAmps;

  if (Math.abs(kin.leftWheelOmegaRadS) > 1e-4 || Math.abs(kin.rightWheelOmegaRadS) > 1e-4) {
    next.leftWheelAngleRad = (next.leftWheelAngleRad + kin.leftWheelOmegaRadS * dt) % (Math.PI * 2);
    next.rightWheelAngleRad = (next.rightWheelAngleRad + kin.rightWheelOmegaRadS * dt) % (Math.PI * 2);
    const targetCasterYaw = Math.max(-0.52, Math.min(0.52, -next.joystickTurn01 * 0.48));
    next.frontCasterYawRad += (targetCasterYaw - next.frontCasterYawRad) * Math.min(1, dt * 7);
    // Gentle realistic battery discharge under load
    next.batterySoc01 = Math.max(0.08, next.batterySoc01 - dt * 0.0008 * (next.speedSetting / 5));
  } else {
    next.frontCasterYawRad += (0 - next.frontCasterYawRad) * Math.min(1, dt * 5);
  }

  return next;
}

export function dispatchGoldenGp162Action(
  prev: GoldenGp162SimState,
  action: string,
  payload?: string,
): { next: GoldenGp162SimState; toast?: string } {
  const next: GoldenGp162SimState = { ...prev };

  switch (action) {
    case 'set_variant': {
      if (payload === 'gp162_rover' || payload === 'gp162_envy' || payload === 'gp161_envy_lite') {
        next.variantId = payload;
        const spec = GOLDEN_MODEL_SPECS[payload];
        next.lastEvent = `${spec.displayName} · ${spec.weightCapacityLbs} lb cap · ${spec.batteryConfigLabel} · ${spec.operatingRangeMiles} mi`;
        return { next, toast: next.lastEvent };
      }
      return { next };
    }

    case 'toggle_power': {
      if (next.deactivateBlocksInstalled) {
        next.lastEvent = 'Cannot power up: Remove 2 shipping Deactivate Blocks under battery pack first (Fig. 2A)';
        return { next, toast: next.lastEvent };
      }
      if (next.circuitBreakerTripped) {
        next.lastEvent = 'Cannot power up: Main Circuit Breaker under battery handle is tripped (Fig. 16)';
        return { next, toast: next.lastEvent };
      }
      next.powerOn = !next.powerOn;
      if (next.powerOn) {
        // Turning back ON after unplugging charger clears the charger restart latch (Manual p. 24)
        if (!next.chargerConnected) {
          next.chargerRestartRequired = false;
        }
        next.lastEvent = 'nVR2 50A switched ON · 10-LED self-test passed';
      } else {
        next.oonapuActive = false;
        next.lastEvent = 'nVR2 50A switched OFF · Electromagnetic parking brakes locked';
      }
      return { next, toast: next.lastEvent };
    }

    case 'speed_slower': {
      next.speedSetting = Math.max(1, next.speedSetting - 1) as 1 | 2 | 3 | 4 | 5;
      next.lastEvent = `Speed ${next.speedSetting}/5 (${next.speedSetting === 1 ? 'Indoor Slowest' : 'Proportional'})`;
      return { next, toast: next.lastEvent };
    }

    case 'speed_faster': {
      next.speedSetting = Math.min(5, next.speedSetting + 1) as 1 | 2 | 3 | 4 | 5;
      next.lastEvent = `Speed ${next.speedSetting}/5 (${next.speedSetting === 5 ? '3.5 mph Max' : 'Proportional'})`;
      return { next, toast: next.lastEvent };
    }

    case 'set_speed': {
      const sp = Math.min(5, Math.max(1, Math.round(Number(payload) || 3))) as 1 | 2 | 3 | 4 | 5;
      next.speedSetting = sp;
      next.lastEvent = `nVR2 Maximum Speed set to ${sp}/5 LEDs`;
      return { next, toast: next.lastEvent };
    }

    case 'toggle_cruise': {
      next.demoCruiseActive = !next.demoCruiseActive;
      next.joystickForward01 = next.demoCruiseActive ? 0.55 : 0;
      next.joystickTurn01 = 0;
      if (!next.demoCruiseActive && next.oonapuActive) {
        next.oonapuActive = false;
      }
      next.lastEvent = next.demoCruiseActive
        ? 'Joystick deflected forward — twin 24V transaxle drive engaged'
        : 'Joystick released to center neutral — electromagnetic brakes smoothly applied';
      return { next, toast: next.lastEvent };
    }

    case 'steer_pulse': {
      const dir = payload === 'left' ? -0.65 : payload === 'right' ? 0.65 : payload === 'reverse' ? 0 : 0;
      if (payload === 'reverse') {
        next.demoCruiseActive = true;
        next.joystickForward01 = -0.5;
        next.joystickTurn01 = 0;
        next.lastEvent = 'Proportional Reverse engaged (never back down inclines or curbs!)';
      } else if (payload === 'stop') {
        next.demoCruiseActive = false;
        next.joystickForward01 = 0;
        next.joystickTurn01 = 0;
        next.oonapuActive = false;
        next.lastEvent = 'Joystick centered — electromagnetic parking brakes locked';
      } else {
        next.demoCruiseActive = true;
        if (Math.abs(next.joystickForward01) < 0.15) next.joystickForward01 = 0.45;
        next.joystickTurn01 = dir;
        next.lastEvent = `Differential turn ${payload?.toUpperCase()} (28.5" turning radius)`;
      }
      return { next, toast: next.lastEvent };
    }

    case 'toggle_freewheel': {
      next.freewheelDisengaged = !next.freewheelDisengaged;
      next.lastEvent = next.freewheelDisengaged
        ? 'Yellow Freewheel levers pushed DOWN (Fig. 15) — brakes disengaged & 9-LED drive inhibit active'
        : 'Yellow Freewheel levers pulled UP to DRIVE (Fig. 15) — electromagnetic parking brakes armed';
      return { next, toast: next.lastEvent };
    }

    case 'toggle_charger': {
      next.chargerConnected = !next.chargerConnected;
      if (next.chargerConnected) {
        next.demoCruiseActive = false;
        next.joystickForward01 = 0;
        next.chargerRestartRequired = true;
        next.lastEvent = 'Off-Board 24V 3-Pin XLR Charger connected — 10-LED stepping up (6-8h overnight charge)';
      } else {
        // Per Manual p. 24: "until the charger is disconnected and you have switched the control system off and on again"
        if (next.powerOn) {
          next.chargerRestartRequired = true;
          next.lastEvent = 'XLR Charger unplugged — switch nVR2 OFF then ON to clear 6-LED inhibit & drive';
        } else {
          next.chargerRestartRequired = false;
          next.lastEvent = 'XLR Charger unplugged while OFF — switch nVR2 ON to drive';
        }
      }
      return { next, toast: next.lastEvent };
    }

    case 'toggle_electronic_lock': {
      next.electronicLocked = !next.electronicLocked;
      next.lastEvent = next.electronicLocked
        ? 'nVR2 Electronic Lock engaged (Hold On/Off 1s -> Fwd beep -> Rev beep) · Speed LEDs rippling'
        : 'nVR2 Electronic Lock unlocked (Fwd beep -> Rev beep -> Release long beep)';
      return { next, toast: next.lastEvent };
    }

    case 'trigger_oonapu': {
      next.powerOn = true;
      next.oonapuActive = !next.oonapuActive;
      next.lastEvent = next.oonapuActive
        ? 'OONAPU (Out Of Neutral At Power Up): 10-LED rippling — release joystick to neutral to clear'
        : 'Joystick returned to neutral — OONAPU ripple cleared immediately';
      return { next, toast: next.lastEvent };
    }

    case 'toggle_thermal_rollback': {
      next.thermalRollbackActive = !next.thermalRollbackActive;
      next.controllerTempC = next.thermalRollbackActive ? 74 : 32;
      next.lastEvent = next.thermalRollbackActive
        ? 'Thermal Rollback active (74°C): nVR2 flashing speed bar & derating speed (rest 5 min to cool)'
        : 'Controller temperature nominal (32°C): full 50A nVR2 output restored';
      return { next, toast: next.lastEvent };
    }

    case 'trip_or_reset_breaker': {
      if (!next.circuitBreakerTripped) {
        next.circuitBreakerTripped = true;
        next.breakerCooldownSec = 3; // Shortened interactive preview of 1-minute manual cooldown
        next.powerOn = false;
        next.lastEvent = 'Main Circuit Breaker tripped under heavy motor strain — wait 1 min & push reset under battery handle (Fig. 16)';
      } else {
        next.circuitBreakerTripped = false;
        next.breakerCooldownSec = 0;
        next.powerOn = true;
        next.lastEvent = 'Main Circuit Breaker reset button pushed under battery handle — 24V bus restored';
      }
      return { next, toast: next.lastEvent };
    }

    case 'toggle_deactivate_blocks': {
      next.deactivateBlocksInstalled = !next.deactivateBlocksInstalled;
      if (next.deactivateBlocksInstalled) {
        next.powerOn = false;
        next.lastEvent = '2 Shipping Deactivate Blocks inserted under battery pack (Fig. 2A) — battery isolated';
      } else {
        next.powerOn = true;
        next.lastEvent = 'Removed 2 Deactivate Blocks ("Remove to activate", Fig. 2A) — battery pack seated & live';
      }
      return { next, toast: next.lastEvent };
    }

    case 'set_fault_code': {
      const code = Math.max(0, Math.min(10, Math.round(Number(payload) || 0))) as
        | 0
        | 1
        | 2
        | 3
        | 4
        | 5
        | 6
        | 7
        | 8
        | 9
        | 10;
      next.injectedFaultCode = code;
      if (code === 0) {
        next.freewheelDisengaged = false;
        next.chargerRestartRequired = false;
        next.oonapuActive = false;
        next.lastEvent = 'All nVR2 self-help fault codes cleared — 10-LED battery gauge steady';
      } else {
        next.powerOn = true;
        const spec = NVR2_FAULT_CODES[code];
        next.lastEvent = `${spec.shortTitle}: ${spec.selfHelpAction}`;
      }
      return { next, toast: next.lastEvent };
    }

    case 'toggle_seat_height': {
      next.seatHeightSlot = next.seatHeightSlot === 0 ? 1 : 0;
      next.lastEvent = `Center Seat Post set to ${next.seatHeightSlot === 0 ? '21.5"' : '22.5"'} (17mm lock nut + 8mm Allen bolt, Fig. 7)`;
      return { next, toast: next.lastEvent };
    }

    case 'toggle_armrests_flip': {
      next.armrestsFlippedUp = !next.armrestsFlippedUp;
      next.lastEvent = next.armrestsFlippedUp
        ? 'Armrests flipped UP for lateral transfer (ensure power is OFF first!)'
        : 'Armrests flipped DOWN to locked 14mm/5mm angle stop';
      return { next, toast: next.lastEvent };
    }

    case 'toggle_footplate_fold': {
      next.footplateFoldedUp = !next.footplateFoldedUp;
      next.lastEvent = next.footplateFoldedUp
        ? 'Footplate folded UP (exposes 17mm jam nut + 8mm Allen angle bolt, Fig. 10)'
        : 'Footplate folded DOWN for riding';
      return { next, toast: next.lastEvent };
    }

    case 'toggle_joystick_side': {
      next.joystickLeftHanded = !next.joystickLeftHanded;
      next.lastEvent = `nVR2 Joystick mounted on ${next.joystickLeftHanded ? 'LEFT' : 'RIGHT'} armrest (2 × 5mm Allen bolts, Fig. 13)`;
      return { next, toast: next.lastEvent };
    }

    case 'sound_horn': {
      next.hornTimerSec = 0.65;
      next.lastEvent = 'nVR2 Horn sounded (880 Hz safety alert)';
      return { next, toast: next.lastEvent };
    }

    default:
      return { next };
  }
}
