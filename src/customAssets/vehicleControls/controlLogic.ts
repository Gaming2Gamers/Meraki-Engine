import * as THREE from 'three';
import { VrmAnchor } from '../../types/recipe';

export type VehicleControlArchetypeId =
  | 'shifter_hpattern'
  | 'shifter_sequential'
  | 'shifter_auto_tbar'
  | 'shifter_paddle_stalk'
  | 'switch_toggle_guarded'
  | 'switch_rocker_bank'
  | 'switch_ignition_key'
  | 'switch_kill_master'
  | 'knob_drive_mode'
  | 'knob_hvac_climate'
  | 'knob_4wd_transfer'
  | 'knob_headlight_dimmer'
  | 'btn_engine_start'
  | 'btn_hazard_flasher'
  | 'btn_estop_mushroom'
  | 'btn_steering_pod';

export type VehicleControlCategoryKind = 'Shifter' | 'Switch' | 'Knob' | 'Button';

export interface ControlActionSpec {
  id: string;
  label: string;
  active?: boolean;
  accent?: 'amber' | 'emerald' | 'rose' | 'sky' | 'neutral';
}

export interface CockpitControlStateSnapshot {
  kind: 'vehicle_control';
  controlName: string;
  controlCategory: VehicleControlCategoryKind;
  activeReadout: string;
  statusLine: string;
  ledActive: boolean;
  ledColorHex: string;
  actions: ControlActionSpec[];
}

export interface HPatternLeverPose {
  gear: string;
  /** Fore-aft pitch around X axis (negative = forward top row, positive = rear bottom row) */
  pitchXRad: number;
  /** Left-right roll around Z axis (positive = left column, negative = right column) */
  rollZRad: number;
}

export const HPATTERN_GEARS = ['R', 'N', '1', '2', '3', '4', '5', '6'] as const;
export const AUTO_PRNDS = ['P', 'R', 'N', 'D', 'S'] as const;
export const DRIVE_MODES = ['ECO', 'COMFORT', 'SPORT', 'TRACK', 'DRIFT'] as const;
export const TRANSFER_4WD_MODES = ['2H', '4H', '4L', 'LOCK'] as const;
export const HEADLIGHT_MODES = ['OFF', 'PARK', 'AUTO', 'LOW', 'FOG'] as const;
export const IGNITION_POSITIONS = ['OFF', 'ACC', 'ON', 'START'] as const;
export const ROCKER_LABELS = ['LIGHT BAR', 'WINCH', 'DIFF LOCK', 'AIR COMP'] as const;
export const GT3_POD_BUTTONS = ['PIT', 'DRS', 'RADIO', 'BOOST'] as const;

/**
 * Pure deterministic H-pattern 6-speed + Reverse gated shifter angle solver.
 * Guarantees lever shaft stays strictly inside machined gate slots.
 */
export function solveHPatternGearPose(gearIndex: number): HPatternLeverPose {
  const idx = THREE.MathUtils.clamp(Math.round(gearIndex), 0, HPATTERN_GEARS.length - 1);
  const gear = HPATTERN_GEARS[idx];
  switch (gear) {
    case 'R':
      return { gear, pitchXRad: -0.26, rollZRad: 0.25 };
    case '1':
      return { gear, pitchXRad: -0.26, rollZRad: 0.14 };
    case '2':
      return { gear, pitchXRad: 0.26, rollZRad: 0.14 };
    case '3':
      return { gear, pitchXRad: -0.26, rollZRad: 0.0 };
    case '4':
      return { gear, pitchXRad: 0.26, rollZRad: 0.0 };
    case '5':
      return { gear, pitchXRad: -0.26, rollZRad: -0.14 };
    case '6':
      return { gear, pitchXRad: 0.26, rollZRad: -0.14 };
    default:
      return { gear: 'N', pitchXRad: 0, rollZRad: 0 };
  }
}

/**
 * Pure deterministic rotary dial detent solver across a 270° automotive detent arc.
 */
export function solveRotaryDetentAngleRad(index: number, count: number): number {
  const clamped = THREE.MathUtils.clamp(Math.round(index), 0, Math.max(1, count - 1));
  const frac = count <= 1 ? 0.5 : clamped / (count - 1);
  // 270 deg arc from +135° (left) to -135° (right) around Y
  return THREE.MathUtils.degToRad(135 - frac * 270);
}

/**
 * Pure deterministic guarded fighter-jet missile switch solver.
 * stateIdx: 0 = Cover Closed & Safe, 1 = Cover Lifted / Armed, 2 = Engaged ON!
 */
export function solveGuardedTogglePose(stateIdx: number): {
  stateLabel: string;
  coverAngleRad: number;
  toggleAngleRad: number;
  ledOn: boolean;
} {
  const s = THREE.MathUtils.clamp(Math.round(stateIdx), 0, 2);
  if (s === 0) {
    return { stateLabel: 'SAFE · COVER CLOSED', coverAngleRad: 0, toggleAngleRad: -0.42, ledOn: false };
  }
  if (s === 1) {
    return { stateLabel: 'ARMED · COVER OPEN', coverAngleRad: 1.82, toggleAngleRad: -0.42, ledOn: false };
  }
  return { stateLabel: 'ENGAGED · CIRCUIT LIVE', coverAngleRad: 1.88, toggleAngleRad: 0.44, ledOn: true };
}

/**
 * Pure deterministic interactive state machine powering ALL 16 vehicle controls.
 */
export class VehicleControlSim {
  public readonly archetype: VehicleControlArchetypeId;
  public readonly controlName: string;
  public readonly category: VehicleControlCategoryKind;

  /** Primary discrete state index (gear, mode, toggle stage, ignition notch, etc.) */
  public primaryIdx = 0;
  /** Secondary discrete value (HVAC fan speed, stalk signal, sequential spring pulse, etc.) */
  public secondaryIdx = 2;
  /** 4-channel bitmask for multi-switch banks & GT3 button pods */
  public bankFlags: [boolean, boolean, boolean, boolean] = [true, false, false, false];
  /** Momentary pulse animation timer (seconds remaining) */
  public pulseTimer = 0;
  public pulseDir = 0;
  public lastMessage = 'Ready — click 3D control or use HUD';

  constructor(options: {
    archetype: VehicleControlArchetypeId;
    controlName: string;
    category: VehicleControlCategoryKind;
    initialStateIdx?: number;
  }) {
    this.archetype = options.archetype;
    this.controlName = options.controlName;
    this.category = options.category;
    this.primaryIdx = options.initialStateIdx ?? this.getDefaultIndex();
    if (this.archetype === 'knob_hvac_climate') {
      this.primaryIdx = 21; // 21°C comfortable cabin temp
      this.secondaryIdx = 3; // Fan level 3/5
    }
    if (this.archetype === 'btn_steering_pod') {
      this.bankFlags = [false, true, false, false]; // DRS ready
    }
  }

  private getDefaultIndex(): number {
    switch (this.archetype) {
      case 'shifter_hpattern':
        return 1; // Neutral
      case 'shifter_sequential':
        return 1; // Neutral
      case 'shifter_auto_tbar':
        return 0; // Park
      case 'shifter_paddle_stalk':
        return 3; // 3rd gear
      case 'switch_toggle_guarded':
        return 1; // Armed open so bat handle is visible
      case 'switch_ignition_key':
        return 2; // ON
      case 'switch_kill_master':
        return 1; // ON
      case 'knob_drive_mode':
        return 2; // SPORT
      case 'knob_4wd_transfer':
        return 1; // 4H
      case 'knob_headlight_dimmer':
        return 2; // AUTO
      case 'btn_engine_start':
        return 2; // RUNNING
      case 'btn_hazard_flasher':
        return 0; // OFF
      case 'btn_estop_mushroom':
        return 0; // ARMED (Up)
      default:
        return 0;
    }
  }

  public step(dt: number): void {
    if (this.pulseTimer > 0) {
      this.pulseTimer = Math.max(0, this.pulseTimer - dt);
      if (this.pulseTimer === 0) {
        this.pulseDir = 0;
        // Spring return ignition key from START (3) back to ON (2)!
        if (this.archetype === 'switch_ignition_key' && this.primaryIdx === 3) {
          this.primaryIdx = 2;
          this.lastMessage = 'Engine Cranked -> Key returned to ON';
        }
      }
    }
  }

  public trigger(action: string, payload?: string): string {
    switch (this.archetype) {
      case 'shifter_hpattern': {
        if (action === 'set_gear' && payload) {
          const idx = HPATTERN_GEARS.indexOf(payload as (typeof HPATTERN_GEARS)[number]);
          if (idx >= 0) this.primaryIdx = idx;
        } else if (action === 'cycle' || action === 'primary_click') {
          this.primaryIdx = (this.primaryIdx + 1) % HPATTERN_GEARS.length;
        }
        const g = HPATTERN_GEARS[this.primaryIdx];
        this.lastMessage = `Shifted H-Gate -> ${g === 'N' ? 'Neutral' : g === 'R' ? 'Reverse' : `Gear ${g}`}`;
        return this.lastMessage;
      }
      case 'shifter_sequential': {
        if (action === 'upshift' || action === 'primary_click') {
          this.primaryIdx = Math.min(HPATTERN_GEARS.length - 1, this.primaryIdx + 1);
          this.pulseDir = 1; // Pull back to upshift (rally spec)
          this.pulseTimer = 0.22;
        } else if (action === 'downshift') {
          this.primaryIdx = Math.max(0, this.primaryIdx - 1);
          this.pulseDir = -1; // Push forward to downshift
          this.pulseTimer = 0.22;
        } else if (action === 'neutral') {
          this.primaryIdx = 1;
        }
        this.lastMessage = `Sequential -> ${HPATTERN_GEARS[this.primaryIdx]}`;
        return this.lastMessage;
      }
      case 'shifter_auto_tbar': {
        if (action === 'set_auto' && payload) {
          const idx = AUTO_PRNDS.indexOf(payload as (typeof AUTO_PRNDS)[number]);
          if (idx >= 0) this.primaryIdx = idx;
        } else {
          this.primaryIdx = (this.primaryIdx + 1) % AUTO_PRNDS.length;
        }
        this.lastMessage = `Auto Console -> ${AUTO_PRNDS[this.primaryIdx]}`;
        return this.lastMessage;
      }
      case 'shifter_paddle_stalk': {
        if (action === 'paddle_up' || action === 'primary_click') {
          this.primaryIdx = Math.min(8, this.primaryIdx + 1);
          this.pulseDir = 1;
          this.pulseTimer = 0.22;
          this.lastMessage = `Right Paddle (+) -> Gear ${this.primaryIdx}`;
        } else if (action === 'paddle_down') {
          this.primaryIdx = Math.max(1, this.primaryIdx - 1);
          this.pulseDir = -1;
          this.pulseTimer = 0.22;
          this.lastMessage = `Left Paddle (-) -> Gear ${this.primaryIdx}`;
        } else if (action === 'stalk_left') {
          this.secondaryIdx = this.secondaryIdx === 1 ? 2 : 1;
          this.lastMessage = this.secondaryIdx === 1 ? 'Left Turn Signal ON' : 'Turn Signal Cancelled';
        } else if (action === 'stalk_right') {
          this.secondaryIdx = this.secondaryIdx === 3 ? 2 : 3;
          this.lastMessage = this.secondaryIdx === 3 ? 'Right Turn Signal ON' : 'Turn Signal Cancelled';
        }
        return this.lastMessage;
      }
      case 'switch_toggle_guarded': {
        if (action === 'set_stage' && payload !== undefined) {
          this.primaryIdx = THREE.MathUtils.clamp(Number(payload), 0, 2);
        } else {
          this.primaryIdx = (this.primaryIdx + 1) % 3;
        }
        this.lastMessage = solveGuardedTogglePose(this.primaryIdx).stateLabel;
        return this.lastMessage;
      }
      case 'switch_rocker_bank': {
        if (action === 'toggle_ch' && payload !== undefined) {
          const ch = THREE.MathUtils.clamp(Number(payload), 0, 3);
          this.bankFlags[ch] = !this.bankFlags[ch];
          this.lastMessage = `${ROCKER_LABELS[ch]} ${this.bankFlags[ch] ? 'ON' : 'OFF'}`;
        } else if (action === 'all_off') {
          this.bankFlags = [false, false, false, false];
          this.lastMessage = 'All Auxiliary Circuits OFF';
        } else {
          this.bankFlags[0] = !this.bankFlags[0];
          this.lastMessage = `${ROCKER_LABELS[0]} ${this.bankFlags[0] ? 'ON' : 'OFF'}`;
        }
        return this.lastMessage;
      }
      case 'switch_ignition_key': {
        if (action === 'set_ign' && payload) {
          const idx = IGNITION_POSITIONS.indexOf(payload as (typeof IGNITION_POSITIONS)[number]);
          if (idx >= 0) this.primaryIdx = idx;
        } else {
          this.primaryIdx = (this.primaryIdx + 1) % IGNITION_POSITIONS.length;
        }
        if (this.primaryIdx === 3) {
          this.pulseTimer = 0.65;
          this.lastMessage = 'CRANKING STARTER MOTOR...';
        } else {
          this.lastMessage = `Ignition Barrel -> ${IGNITION_POSITIONS[this.primaryIdx]}`;
        }
        return this.lastMessage;
      }
      case 'switch_kill_master': {
        this.primaryIdx = this.primaryIdx === 1 ? 0 : 1;
        this.lastMessage = this.primaryIdx === 1 ? '12V Master Bus LIVE (ON)' : 'BATTERY ISOLATED (KILL OFF)';
        return this.lastMessage;
      }
      case 'knob_drive_mode': {
        if (action === 'set_mode' && payload !== undefined) {
          this.primaryIdx = THREE.MathUtils.clamp(Number(payload), 0, DRIVE_MODES.length - 1);
        } else if (action === 'prev') {
          this.primaryIdx = Math.max(0, this.primaryIdx - 1);
        } else {
          this.primaryIdx = (this.primaryIdx + 1) % DRIVE_MODES.length;
        }
        this.lastMessage = `Drive Mode -> ${DRIVE_MODES[this.primaryIdx]}`;
        return this.lastMessage;
      }
      case 'knob_hvac_climate': {
        if (action === 'temp_up' || action === 'primary_click') {
          this.primaryIdx = Math.min(28, this.primaryIdx + 1);
        } else if (action === 'temp_down') {
          this.primaryIdx = Math.max(16, this.primaryIdx - 1);
        } else if (action === 'fan_up') {
          this.secondaryIdx = (this.secondaryIdx % 5) + 1;
        }
        this.lastMessage = `Cabin HVAC -> ${this.primaryIdx}°C · Fan ${this.secondaryIdx}/5`;
        return this.lastMessage;
      }
      case 'knob_4wd_transfer': {
        if (action === 'set_4wd' && payload !== undefined) {
          this.primaryIdx = THREE.MathUtils.clamp(Number(payload), 0, TRANSFER_4WD_MODES.length - 1);
        } else {
          this.primaryIdx = (this.primaryIdx + 1) % TRANSFER_4WD_MODES.length;
        }
        this.lastMessage = `Transfer Case -> ${TRANSFER_4WD_MODES[this.primaryIdx]}`;
        return this.lastMessage;
      }
      case 'knob_headlight_dimmer': {
        if (action === 'set_light' && payload !== undefined) {
          this.primaryIdx = THREE.MathUtils.clamp(Number(payload), 0, HEADLIGHT_MODES.length - 1);
        } else {
          this.primaryIdx = (this.primaryIdx + 1) % HEADLIGHT_MODES.length;
        }
        this.lastMessage = `Headlights -> ${HEADLIGHT_MODES[this.primaryIdx]}`;
        return this.lastMessage;
      }
      case 'btn_engine_start': {
        this.primaryIdx = (this.primaryIdx + 1) % 3; // 0=OFF, 1=ACC, 2=ENGINE RUNNING
        this.pulseTimer = 0.42;
        const labels = ['IGNITION OFF', 'ACCESSORY POWER (ACC)', 'ENGINE RUNNING (IDLE 850 RPM)'];
        this.lastMessage = labels[this.primaryIdx];
        return this.lastMessage;
      }
      case 'btn_hazard_flasher': {
        this.primaryIdx = this.primaryIdx === 0 ? 1 : 0;
        this.pulseTimer = 0.28;
        this.lastMessage = this.primaryIdx === 1 ? 'HAZARD FLASHERS ACTIVE' : 'Hazard Flashers OFF';
        return this.lastMessage;
      }
      case 'btn_estop_mushroom': {
        if (action === 'twist_reset') {
          this.primaryIdx = 0;
          this.lastMessage = 'E-STOP Twist-Reset -> System Armed';
        } else {
          this.primaryIdx = this.primaryIdx === 0 ? 1 : 0;
          this.lastMessage =
            this.primaryIdx === 1 ? 'EMERGENCY STOP LATCHED (ALL POWER CUT)' : 'E-STOP Twist-Reset -> System Armed';
        }
        return this.lastMessage;
      }
      case 'btn_steering_pod': {
        if (action === 'toggle_pod' && payload !== undefined) {
          const ch = THREE.MathUtils.clamp(Number(payload), 0, 3);
          this.bankFlags[ch] = !this.bankFlags[ch];
          this.pulseTimer = 0.28;
          this.lastMessage = `GT3 ${GT3_POD_BUTTONS[ch]} ${this.bankFlags[ch] ? 'ENGAGED' : 'OFF'}`;
        } else {
          this.bankFlags[3] = !this.bankFlags[3];
          this.pulseTimer = 0.28;
          this.lastMessage = `GT3 BOOST ${this.bankFlags[3] ? 'ENGAGED' : 'OFF'}`;
        }
        return this.lastMessage;
      }
    }
  }

  public getSnapshot(): CockpitControlStateSnapshot {
    let activeReadout = '';
    let ledActive = false;
    let ledColorHex = '#10b981';
    let actions: ControlActionSpec[] = [];

    switch (this.archetype) {
      case 'shifter_hpattern': {
        const g = HPATTERN_GEARS[this.primaryIdx];
        activeReadout = g === 'N' ? 'NEUTRAL (N)' : g === 'R' ? 'REVERSE (R)' : `GEAR ${g}`;
        ledActive = g !== 'N';
        ledColorHex = g === 'R' ? '#ef4444' : '#f59e0b';
        actions = HPATTERN_GEARS.map((label) => ({
          id: `set_gear:${label}`,
          label,
          active: label === g,
          accent: label === 'R' ? 'rose' : 'amber',
        }));
        break;
      }
      case 'shifter_sequential': {
        const g = HPATTERN_GEARS[this.primaryIdx];
        activeReadout = `SEQ GEAR: ${g}`;
        ledActive = g !== 'N';
        ledColorHex = g === 'R' ? '#ef4444' : '#38bdf8';
        actions = [
          { id: 'downshift', label: 'Downshift (-)', accent: 'sky' },
          { id: 'upshift', label: 'Upshift (+)', accent: 'amber' },
          { id: 'neutral', label: 'Neutral (N)', active: g === 'N', accent: 'neutral' },
        ];
        break;
      }
      case 'shifter_auto_tbar': {
        const g = AUTO_PRNDS[this.primaryIdx];
        activeReadout = `DETENT: ${g}`;
        ledActive = g === 'D' || g === 'S' || g === 'R';
        ledColorHex = g === 'R' ? '#ef4444' : g === 'S' ? '#f59e0b' : '#10b981';
        actions = AUTO_PRNDS.map((label) => ({
          id: `set_auto:${label}`,
          label,
          active: label === g,
          accent: label === 'S' ? 'amber' : label === 'R' ? 'rose' : 'emerald',
        }));
        break;
      }
      case 'shifter_paddle_stalk': {
        const sig = this.secondaryIdx === 1 ? '◀ L-BLINK' : this.secondaryIdx === 3 ? 'R-BLINK ▶' : 'SIGNALS OFF';
        activeReadout = `GEAR ${this.primaryIdx} · ${sig}`;
        ledActive = this.secondaryIdx !== 2;
        ledColorHex = '#10b981';
        actions = [
          { id: 'paddle_down', label: 'Paddle (-)', accent: 'sky' },
          { id: 'paddle_up', label: 'Paddle (+)', accent: 'amber' },
          { id: 'stalk_left', label: 'Signal Left', active: this.secondaryIdx === 1, accent: 'emerald' },
          { id: 'stalk_right', label: 'Signal Right', active: this.secondaryIdx === 3, accent: 'emerald' },
        ];
        break;
      }
      case 'switch_toggle_guarded': {
        const pose = solveGuardedTogglePose(this.primaryIdx);
        activeReadout = pose.stateLabel;
        ledActive = pose.ledOn;
        ledColorHex = '#ef4444';
        actions = [
          { id: 'set_stage:0', label: 'Close Safe', active: this.primaryIdx === 0, accent: 'neutral' },
          { id: 'set_stage:1', label: 'Flip Cover', active: this.primaryIdx === 1, accent: 'amber' },
          { id: 'set_stage:2', label: 'Engage ON', active: this.primaryIdx === 2, accent: 'rose' },
        ];
        break;
      }
      case 'switch_rocker_bank': {
        const activeCount = this.bankFlags.filter(Boolean).length;
        activeReadout = `${activeCount}/4 AUX CIRCUITS LIVE`;
        ledActive = activeCount > 0;
        ledColorHex = '#f59e0b';
        actions = ROCKER_LABELS.map((label, idx) => ({
          id: `toggle_ch:${idx}`,
          label,
          active: this.bankFlags[idx],
          accent: 'amber',
        }));
        break;
      }
      case 'switch_ignition_key': {
        const pos = IGNITION_POSITIONS[this.primaryIdx];
        activeReadout = `KEY BARREL: ${pos}`;
        ledActive = this.primaryIdx >= 2;
        ledColorHex = this.primaryIdx === 3 ? '#f59e0b' : '#10b981';
        actions = IGNITION_POSITIONS.map((label) => ({
          id: `set_ign:${label}`,
          label,
          active: label === pos,
          accent: label === 'START' ? 'amber' : 'emerald',
        }));
        break;
      }
      case 'switch_kill_master': {
        activeReadout = this.primaryIdx === 1 ? '12V MASTER ON' : 'BATTERY KILLED (OFF)';
        ledActive = this.primaryIdx === 1;
        ledColorHex = this.primaryIdx === 1 ? '#10b981' : '#ef4444';
        actions = [
          { id: 'primary_click', label: this.primaryIdx === 1 ? 'Cut Master Power' : 'Restore 12V Power', accent: this.primaryIdx === 1 ? 'rose' : 'emerald' },
        ];
        break;
      }
      case 'knob_drive_mode': {
        const mode = DRIVE_MODES[this.primaryIdx];
        activeReadout = `MODE: ${mode}`;
        ledActive = true;
        ledColorHex = mode === 'ECO' ? '#10b981' : mode === 'COMFORT' ? '#38bdf8' : mode === 'SPORT' ? '#f59e0b' : '#ef4444';
        actions = DRIVE_MODES.map((label, idx) => ({
          id: `set_mode:${idx}`,
          label,
          active: idx === this.primaryIdx,
          accent: idx >= 3 ? 'rose' : idx === 2 ? 'amber' : 'sky',
        }));
        break;
      }
      case 'knob_hvac_climate': {
        activeReadout = `${this.primaryIdx}°C · FAN ${this.secondaryIdx}/5`;
        ledActive = true;
        ledColorHex = this.primaryIdx <= 20 ? '#38bdf8' : '#f59e0b';
        actions = [
          { id: 'temp_down', label: 'Temp -1°C', accent: 'sky' },
          { id: 'temp_up', label: 'Temp +1°C', accent: 'amber' },
          { id: 'fan_up', label: `Fan (${this.secondaryIdx}/5)`, accent: 'emerald' },
        ];
        break;
      }
      case 'knob_4wd_transfer': {
        const mode = TRANSFER_4WD_MODES[this.primaryIdx];
        activeReadout = `DRIVETRAIN: ${mode}`;
        ledActive = this.primaryIdx > 0;
        ledColorHex = this.primaryIdx === 3 ? '#ef4444' : '#f59e0b';
        actions = TRANSFER_4WD_MODES.map((label, idx) => ({
          id: `set_4wd:${idx}`,
          label,
          active: idx === this.primaryIdx,
          accent: idx === 3 ? 'rose' : 'amber',
        }));
        break;
      }
      case 'knob_headlight_dimmer': {
        const mode = HEADLIGHT_MODES[this.primaryIdx];
        activeReadout = `LAMPS: ${mode}`;
        ledActive = this.primaryIdx > 0;
        ledColorHex = mode === 'FOG' ? '#f59e0b' : '#10b981';
        actions = HEADLIGHT_MODES.map((label, idx) => ({
          id: `set_light:${idx}`,
          label,
          active: idx === this.primaryIdx,
          accent: idx === 4 ? 'amber' : 'emerald',
        }));
        break;
      }
      case 'btn_engine_start': {
        const states = ['ENGINE OFF', 'ACC READY', 'ENGINE RUNNING'];
        activeReadout = states[this.primaryIdx];
        ledActive = this.primaryIdx > 0;
        ledColorHex = this.primaryIdx === 2 ? '#10b981' : '#f59e0b';
        actions = [
          {
            id: 'primary_click',
            label: this.primaryIdx === 2 ? 'Stop Engine' : this.primaryIdx === 1 ? 'Start Engine' : 'Accessory On',
            accent: this.primaryIdx === 2 ? 'rose' : 'emerald',
          },
        ];
        break;
      }
      case 'btn_hazard_flasher': {
        activeReadout = this.primaryIdx === 1 ? 'HAZARDS FLASHING' : 'HAZARDS OFF';
        ledActive = this.primaryIdx === 1;
        ledColorHex = '#ef4444';
        actions = [
          {
            id: 'primary_click',
            label: this.primaryIdx === 1 ? 'Turn Hazards OFF' : 'Activate Hazards',
            active: this.primaryIdx === 1,
            accent: 'rose',
          },
        ];
        break;
      }
      case 'btn_estop_mushroom': {
        activeReadout = this.primaryIdx === 1 ? 'LATCHED · POWER CUT' : 'ARMED · NORMAL';
        ledActive = this.primaryIdx === 1;
        ledColorHex = '#ef4444';
        actions = [
          {
            id: 'primary_click',
            label: this.primaryIdx === 1 ? 'Twist to Reset' : 'SLAM E-STOP',
            active: this.primaryIdx === 1,
            accent: this.primaryIdx === 1 ? 'emerald' : 'rose',
          },
        ];
        break;
      }
      case 'btn_steering_pod': {
        const activeList = GT3_POD_BUTTONS.filter((_, i) => this.bankFlags[i]);
        activeReadout = activeList.length > 0 ? activeList.join(' + ') : 'ALL STANDBY';
        ledActive = activeList.length > 0;
        ledColorHex = '#38bdf8';
        actions = GT3_POD_BUTTONS.map((label, idx) => ({
          id: `toggle_pod:${idx}`,
          label,
          active: this.bankFlags[idx],
          accent: idx === 3 ? 'rose' : idx === 1 ? 'emerald' : idx === 0 ? 'amber' : 'sky',
        }));
        break;
      }
    }

    return {
      kind: 'vehicle_control',
      controlName: this.controlName,
      controlCategory: this.category,
      activeReadout,
      statusLine: this.lastMessage,
      ledActive,
      ledColorHex,
      actions,
    };
  }
}

export function buildControlVrmAnchors(gripPos: [number, number, number]): VrmAnchor[] {
  return [
    {
      id: 'ctrl_hand_grip_r',
      role: 'hand_grip_r',
      position: gripPos,
      rotationEuler: [0, 0, -Math.PI * 0.35],
    },
  ];
}
