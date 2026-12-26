export type BritishTigerLiveryId = 'scc15_normandy' | 'desert_caunter' | 'cutaway_museum';
export type BritishTigerAmmoId = 'apds_mk1' | 'apcbc_mk8' | 'he_mk1';
export type BritishTigerDetailId =
  | 'overview'
  | 'qf17pdr'
  | 'meteor_v12'
  | 'christie_gear'
  | 'wireless_19'
  | 'merritt_brown'
  | 'ammo_stowage';

export interface BritishTigerDetailSpec {
  id: BritishTigerDetailId;
  shortLabel: string;
  title: string;
  britishChangeSummary: string;
  specLine: string;
  recommendedCutawayPct: number;
}

export const BRITISH_TIGER_DETAILS: BritishTigerDetailSpec[] = [
  {
    id: 'overview',
    shortLabel: 'Overview',
    title: 'Tiger I (British Pattern) — "DAUNTLESS" T.352617',
    britishChangeSummary:
      'German 100 mm armoured box hull & horseshoe turret re-engineered by Vauxhall & Leyland with British armament, Rolls-Royce powerpack, and Christie suspension.',
    specLine: '54.0 t · 100 mm RHA Front · 5 Crew · SCC 15 Olive Drab',
    recommendedCutawayPct: 0,
  },
  {
    id: 'qf17pdr',
    shortLabel: '17-pdr Gun',
    title: 'Ordnance QF 17-Pounder (76.2 mm L/55)',
    britishChangeSummary:
      'Replaces the KwK 36 88 mm with Britain’s high-velocity 17-pdr, twin-baffle muzzle brake, coaxial 7.92 mm Besa MG, and horizontal sliding-wedge breech.',
    specLine: 'APDS 1,204 m/s · 208 mm RHA @ 1 km · 0.34 m Recoil Stroke',
    recommendedCutawayPct: 55,
  },
  {
    id: 'meteor_v12',
    shortLabel: 'Meteor V12',
    title: 'Rolls-Royce Meteor Mk. IVB (27-Litre 60° V12)',
    britishChangeSummary:
      'Un-supercharged aero Merlin V12 replaces the troublesome Maybach HL230: lighter aluminium block, cooler running, and twin copper radiators with gear-driven fans.',
    specLine: '600 bhp @ 2,550 RPM · 27.0 L · 46 km/h Road Speed',
    recommendedCutawayPct: 100,
  },
  {
    id: 'christie_gear',
    shortLabel: 'Christie Gear',
    title: '5-Wheel Christie Running Gear & Cast Tracks',
    britishChangeSummary:
      'Ditches the mud-clogging German interleaved Schachtellaufwerk for 5 large rubber-rimmed Christie road wheels on internal coil springs for fast field swaps.',
    specLine: '5 × 810 mm Wheels/Side · 88 Cast Manganese Links/Track',
    recommendedCutawayPct: 35,
  },
  {
    id: 'wireless_19',
    shortLabel: 'Wireless 19',
    title: 'Wireless Set No. 19 Mk. III & Rear Bustle',
    britishChangeSummary:
      'Dual-band HF/VHF radio & 5-station crew intercom housed in an armoured British turret rear bustle acting as counterweight for the long 17-pounder barrel.',
    specLine: 'Set A (2–8 MHz) · Set B (235 MHz) · Twin Whip Aerials',
    recommendedCutawayPct: 60,
  },
  {
    id: 'merritt_brown',
    shortLabel: 'Gearbox',
    title: 'Merritt-Brown Z51R Triple-Differential Gearbox',
    britishChangeSummary:
      'Mounted right up front beside the driver with twin steering tillers—delivers regenerative geared turns and effortless neutral-pivot spins in tight Normandy lanes.',
    specLine: '5 Forward / 1 Reverse · Regenerative Dual-Tiller Steer',
    recommendedCutawayPct: 85,
  },
  {
    id: 'ammo_stowage',
    shortLabel: 'Ammo Bins',
    title: 'Armoured 17-Pounder Brass Shell Stowage',
    britishChangeSummary:
      'Ready-use turret floor rack plus sponson honeycomb bins carry 64 fixed brass-cased 76.2 mm rounds (APDS, APCBC, and HE) behind interior cream-enamel bulkheads.',
    specLine: '64 Rounds Total · 12 Ready Turret Rack · 52 Hull Sponsons',
    recommendedCutawayPct: 75,
  },
];

export const BRITISH_TIGER_AMMO: Record<
  BritishTigerAmmoId,
  { label: string; shortLabel: string; velocityMs: number; penMm1km: number; tipColorHex: string }
> = {
  apds_mk1: {
    label: 'Shot SV Mk. 1T (APDS)',
    shortLabel: 'APDS',
    velocityMs: 1204,
    penMm1km: 208,
    tipColorHex: '#e2e8f0',
  },
  apcbc_mk8: {
    label: 'Shot Mk. VIII (APCBC)',
    shortLabel: 'APCBC',
    velocityMs: 884,
    penMm1km: 140,
    tipColorHex: '#18181b',
  },
  he_mk1: {
    label: 'Shell Mk. 1T (HE)',
    shortLabel: 'HE',
    velocityMs: 550,
    penMm1km: 26,
    tipColorHex: '#eab308',
  },
};

export interface BritishTigerLiverySpec {
  id: BritishTigerLiveryId;
  label: string;
  baseHex: string;
  darkArmorHex: string;
  fenderDustHex: string;
  squadronYellowHex: string;
  censusNumber: string;
  tankName: string;
  aosNumber: string;
}

export const BRITISH_TIGER_LIVERIES: Record<BritishTigerLiveryId, BritishTigerLiverySpec> = {
  scc15_normandy: {
    id: 'scc15_normandy',
    label: 'DAUNTLESS · SCC 15 Olive Drab (Normandy 1944)',
    baseHex: '#63684b',
    darkArmorHex: '#4b5038',
    fenderDustHex: '#77765a',
    squadronYellowHex: '#e6c34d',
    censusNumber: 'T.352617',
    tankName: 'DAUNTLESS',
    aosNumber: '52',
  },
  desert_caunter: {
    id: 'desert_caunter',
    label: 'EL ALAMEIN · Light Stone & Slate (North Africa)',
    baseHex: '#b49e72',
    darkArmorHex: '#8d7a53',
    fenderDustHex: '#c2ae83',
    squadronYellowHex: '#eab308',
    censusNumber: 'T.284903',
    tankName: 'CHURCHILLIAN',
    aosNumber: '41',
  },
  cutaway_museum: {
    id: 'cutaway_museum',
    label: 'BOVINGTON CUTAWAY · Full Interior Engineering Section',
    baseHex: '#5e6447',
    darkArmorHex: '#464b35',
    fenderDustHex: '#6e6d55',
    squadronYellowHex: '#e6c34d',
    censusNumber: 'T.352617',
    tankName: 'DAUNTLESS',
    aosNumber: '52',
  },
};

export function resolveBritishTigerLivery(idx?: number): BritishTigerLiveryId {
  const n = Math.round(idx ?? 0);
  if (n === 1) return 'desert_caunter';
  if (n === 2) return 'cutaway_museum';
  return 'scc15_normandy';
}

export const TIGER_BRITISH_DIMS = {
  hullLengthM: 6.28,
  hullWidthM: 3.56,
  hullCoreWidthM: 2.24,
  hullBottomY: 0.44,
  hullTopY: 1.72,
  turretRingY: 1.74,
  turretHeightM: 0.86,
  roadWheelRadiusM: 0.405,
  sprocketRadiusM: 0.37,
  idlerRadiusM: 0.34,
  trackWidthM: 0.62,
  trackCenterX: 1.44,
  trackLinkCount: 84,
  recoilMaxStrokeM: 0.34,
  minGunDeg: -8,
  maxGunDeg: 20,
} as const;

export interface CutawayLayerWeights {
  /** 0..1: Left track guard, fender skirt & left upper track cover peel */
  fenderPeel01: number;
  /** 0..1: Left turret cheek & turret roof hatch open */
  turretPeel01: number;
  /** 0..1: Left hull sponson wall & driver deck open */
  hullSidePeel01: number;
  /** 0..1: Left engine bay deck & radiator louvre open */
  engineDeckPeel01: number;
}

/** Deterministic progressive left-side cutaway staging from 0% to 100%. */
export function computeCutawayWeights(cutawayPct: number): CutawayLayerWeights {
  const c = Math.max(0, Math.min(100, cutawayPct));
  const ramp = (lo: number, hi: number): number => Math.max(0, Math.min(1, (c - lo) / (hi - lo)));
  return {
    fenderPeel01: ramp(5, 28),
    turretPeel01: ramp(22, 55),
    hullSidePeel01: ramp(45, 78),
    engineDeckPeel01: ramp(65, 95),
  };
}

export interface TrackShoeSample {
  y: number;
  z: number;
  pitchRad: number;
}

/**
 * Exact closed parametric oval track loop around Front Drive Sprocket (+Z),
 * 5 Grounded Christie Road Wheels (y = bottomY), and Rear Tension Idler (-Z).
 * Ensures zero track gap or wheel clipping at any trackPhase offset.
 */
export function sampleTrackLoopPoint(
  s01: number,
  sprocketZ = 2.66,
  sprocketY = 0.72,
  idlerZ = -2.66,
  idlerY = 0.72,
  bottomY = 0.045,
  wheelRadius = 0.39,
): TrackShoeSample {
  const s = ((s01 % 1) + 1) % 1;
  // Build a crisp 6-segment closed perimeter:
  // 0: Top straight run (idler -> sprocket)
  // 1: Front sprocket arc (top -> lower-front)
  // 2: Front angled drop (sprocket bottom -> front roadwheel ground)
  // 3: Ground contact flat run (front roadwheel -> rear roadwheel at y = bottomY)
  // 4: Rear angled climb (rear roadwheel ground -> idler bottom)
  // 5: Rear idler arc (lower-rear -> top)
  const frontGroundZ = 2.02;
  const rearGroundZ = -2.02;
  const topY = sprocketY + wheelRadius;

  const seg0Len = sprocketZ - idlerZ; // top straight
  const seg1Len = Math.PI * wheelRadius * 0.68; // front sprocket wrap
  const seg2Len = Math.hypot(sprocketZ - frontGroundZ, sprocketY - wheelRadius * 0.45 - bottomY);
  const seg3Len = frontGroundZ - rearGroundZ; // ground flat
  const seg4Len = Math.hypot(rearGroundZ - idlerZ, idlerY - wheelRadius * 0.45 - bottomY);
  const seg5Len = Math.PI * wheelRadius * 0.68; // rear idler wrap
  const totalLen = seg0Len + seg1Len + seg2Len + seg3Len + seg4Len + seg5Len;

  let d = s * totalLen;

  // Segment 0: Top run (-Z -> +Z)
  if (d <= seg0Len) {
    const t = d / seg0Len;
    return { z: idlerZ + t * (sprocketZ - idlerZ), y: topY, pitchRad: 0 };
  }
  d -= seg0Len;

  // Segment 1: Front sprocket arc (+PI/2 down to -0.18*PI)
  if (d <= seg1Len) {
    const t = d / seg1Len;
    const ang = Math.PI * 0.5 - t * (Math.PI * 0.68);
    const z = sprocketZ + Math.cos(ang) * wheelRadius;
    const y = sprocketY + Math.sin(ang) * wheelRadius;
    return { z, y, pitchRad: Math.PI * 0.5 - ang };
  }
  d -= seg1Len;

  // Segment 2: Front angled drop to ground
  if (d <= seg2Len) {
    const t = d / seg2Len;
    const z0 = sprocketZ + Math.cos(-0.18 * Math.PI) * wheelRadius;
    const y0 = sprocketY + Math.sin(-0.18 * Math.PI) * wheelRadius;
    const dz = frontGroundZ - z0;
    const dy = bottomY - y0;
    return {
      z: z0 + t * dz,
      y: y0 + t * dy,
      pitchRad: Math.atan2(-dy, dz) + Math.PI,
    };
  }
  d -= seg2Len;

  // Segment 3: Ground contact flat (+Z -> -Z)
  if (d <= seg3Len) {
    const t = d / seg3Len;
    return { z: frontGroundZ - t * (frontGroundZ - rearGroundZ), y: bottomY, pitchRad: Math.PI };
  }
  d -= seg3Len;

  // Segment 4: Rear angled climb from ground to idler
  if (d <= seg4Len) {
    const t = d / seg4Len;
    const z1 = idlerZ + Math.cos(Math.PI + 0.18 * Math.PI) * wheelRadius;
    const y1 = idlerY + Math.sin(Math.PI + 0.18 * Math.PI) * wheelRadius;
    const dz = z1 - rearGroundZ;
    const dy = y1 - bottomY;
    return {
      z: rearGroundZ + t * dz,
      y: bottomY + t * dy,
      pitchRad: Math.atan2(-dy, dz) + Math.PI,
    };
  }
  d -= seg4Len;

  // Segment 5: Rear idler arc (1.18*PI -> 0.5*PI)
  const t = Math.min(1, d / seg5Len);
  const ang = Math.PI * 1.18 - t * (Math.PI * 0.68);
  const z = idlerZ + Math.cos(ang) * wheelRadius;
  const y = idlerY + Math.sin(ang) * wheelRadius;
  return { z, y, pitchRad: Math.PI * 0.5 - ang };
}

export interface BritishTigerSimState {
  liveryId: BritishTigerLiveryId;
  turretTargetDeg: number;
  turretCurrentDeg: number;
  gunTargetDeg: number;
  gunCurrentDeg: number;
  cutawayTargetPct: number;
  cutawayCurrentPct: number;
  wireframe: boolean;
  engineRunning: boolean;
  driving: boolean;
  meteorRpm: number;
  speedKmh: number;
  trackPhase01: number;
  wheelAngleRad: number;
  coolingFanAngleRad: number;
  ammoType: BritishTigerAmmoId;
  roundsRemaining: number;
  reloadTimerSec: number;
  recoilStrokeM: number;
  recoilVelocityMs: number;
  muzzleFlashSec: number;
  hullPitchKickRad: number;
  selectedDetail: BritishTigerDetailId;
  shotsFired: number;
  lastEvent: string;
}

export function createInitialBritishTigerState(
  liveryId: BritishTigerLiveryId,
  initialCutawayPct = 0,
): BritishTigerSimState {
  const cut = Math.max(0, Math.min(100, initialCutawayPct));
  return {
    liveryId,
    turretTargetDeg: 0,
    turretCurrentDeg: 0,
    gunTargetDeg: 0,
    gunCurrentDeg: 0,
    cutawayTargetPct: cut,
    cutawayCurrentPct: cut,
    wireframe: false,
    engineRunning: true,
    driving: false,
    meteorRpm: 680,
    speedKmh: 0,
    trackPhase01: 0,
    wheelAngleRad: 0,
    coolingFanAngleRad: 0,
    ammoType: 'apds_mk1',
    roundsRemaining: 64,
    reloadTimerSec: 0,
    recoilStrokeM: 0,
    recoilVelocityMs: 0,
    muzzleFlashSec: 0,
    hullPitchKickRad: 0,
    selectedDetail: cut >= 50 ? 'meteor_v12' : 'overview',
    shotsFired: 0,
    lastEvent:
      cut >= 50
        ? 'Cutaway open — inspect 17-pdr breech, Wireless Set No. 19 & Rolls-Royce Meteor V12'
        : 'DAUNTLESS T.352617 ready · QF 17-pdr APDS loaded · Meteor V12 idling',
  };
}

export function stepBritishTigerSim(state: BritishTigerSimState, dtRaw: number): void {
  const dt = Math.max(0.001, Math.min(0.05, dtRaw));

  // Smooth exponential damping for turret traverse, gun elevation, and progressive cutaway
  const alphaTurret = 1 - Math.exp(-6.5 * dt);
  state.turretCurrentDeg += (state.turretTargetDeg - state.turretCurrentDeg) * alphaTurret;
  state.gunCurrentDeg += (state.gunTargetDeg - state.gunCurrentDeg) * alphaTurret;
  const alphaCut = 1 - Math.exp(-8.0 * dt);
  state.cutawayCurrentPct += (state.cutawayTargetPct - state.cutawayCurrentPct) * alphaCut;

  // Rolls-Royce Meteor Mk. IVB V12 RPM, cooling fans, road speed & articulated track motion
  const targetRpm = !state.engineRunning ? 0 : state.driving ? 2150 : 680;
  const targetSpeedKmh = state.engineRunning && state.driving ? 26.5 : 0;
  state.meteorRpm += (targetRpm - state.meteorRpm) * (1 - Math.exp(-3.4 * dt));
  state.speedKmh += (targetSpeedKmh - state.speedKmh) * (1 - Math.exp(-2.8 * dt));

  const speedMs = state.speedKmh / 3.6;
  const trackPerimeterM = 13.6;
  state.trackPhase01 = (state.trackPhase01 + (speedMs * dt) / trackPerimeterM) % 1;
  state.wheelAngleRad += (speedMs * dt) / TIGER_BRITISH_DIMS.roadWheelRadiusM;
  state.coolingFanAngleRad += (state.meteorRpm / 60) * Math.PI * 0.45 * dt;

  // QF 17-Pounder hydropneumatic recoil spring-damper recovery
  if (state.recoilStrokeM > 0.0005 || Math.abs(state.recoilVelocityMs) > 0.001) {
    // Fast kick back, smooth hydraulic recuperator return
    const k = state.recoilVelocityMs > 0 ? 18 : 24;
    const c = 8.5;
    const accel = -k * state.recoilStrokeM - c * state.recoilVelocityMs;
    state.recoilVelocityMs += accel * dt;
    state.recoilStrokeM = Math.max(
      0,
      Math.min(TIGER_BRITISH_DIMS.recoilMaxStrokeM, state.recoilStrokeM + state.recoilVelocityMs * dt),
    );
    if (state.recoilStrokeM < 0.001 && Math.abs(state.recoilVelocityMs) < 0.02) {
      state.recoilStrokeM = 0;
      state.recoilVelocityMs = 0;
    }
  }

  // Hull rock recovery after cannon recoil impulse
  state.hullPitchKickRad *= Math.exp(-5.5 * dt);
  if (Math.abs(state.hullPitchKickRad) < 0.0002) state.hullPitchKickRad = 0;

  if (state.muzzleFlashSec > 0) {
    state.muzzleFlashSec = Math.max(0, state.muzzleFlashSec - dt);
  }
  if (state.reloadTimerSec > 0) {
    state.reloadTimerSec = Math.max(0, state.reloadTimerSec - dt);
  }
}

export interface BritishTigerDispatchResult {
  next: BritishTigerSimState;
  toast?: string;
  triggerCannon?: boolean;
  triggerEngineChirp?: boolean;
}

export function dispatchBritishTigerAction(
  prev: BritishTigerSimState,
  action: string,
  payload?: string,
): BritishTigerDispatchResult {
  const next: BritishTigerSimState = { ...prev };

  switch (action) {
    case 'set_turret_deg': {
      const v = Number(payload);
      if (Number.isFinite(v)) {
        next.turretTargetDeg = Math.max(-180, Math.min(180, Math.round(v)));
        next.lastEvent = `Turret traversed to ${next.turretTargetDeg}°`;
      }
      return { next };
    }
    case 'set_gun_deg': {
      const v = Number(payload);
      if (Number.isFinite(v)) {
        next.gunTargetDeg = Math.max(
          TIGER_BRITISH_DIMS.minGunDeg,
          Math.min(TIGER_BRITISH_DIMS.maxGunDeg, Math.round(v)),
        );
        next.lastEvent = `QF 17-pdr elevation ${next.gunTargetDeg > 0 ? '+' : ''}${next.gunTargetDeg}°`;
      }
      return { next };
    }
    case 'set_cutaway_pct': {
      const v = Number(payload);
      if (Number.isFinite(v)) {
        next.cutawayTargetPct = Math.max(0, Math.min(100, Math.round(v)));
        next.lastEvent =
          next.cutawayTargetPct === 0
            ? 'Armour sealed (0% cutaway)'
            : `Left-side cutaway at ${next.cutawayTargetPct}% — interior exposed`;
      }
      return { next };
    }
    case 'toggle_cutaway': {
      next.cutawayTargetPct = next.cutawayTargetPct >= 40 ? 0 : 100;
      next.lastEvent =
        next.cutawayTargetPct > 0
          ? 'Full 100% left-side cutaway — 17-pdr breech, ammo racks & Meteor V12 exposed'
          : 'Left-side armour sealed (0%)';
      return { next, toast: next.cutawayTargetPct > 0 ? 'Cutaway 100% open' : 'Armour sealed' };
    }
    case 'toggle_wireframe': {
      next.wireframe = !next.wireframe;
      next.lastEvent = next.wireframe
        ? 'Engineering wireframe overlay enabled'
        : 'Solid PBR SCC 15 armour restored';
      return { next, toast: next.wireframe ? 'Wireframe ON' : 'Wireframe OFF' };
    }
    case 'fire_17pdr': {
      if (next.roundsRemaining <= 0) {
        next.roundsRemaining = 64;
        next.lastEvent = 'Restocked 64 × QF 17-pdr brass rounds into hull & turret bins';
        return { next, toast: 'Ammunition restocked (64 rds)' };
      }
      const ammo = BRITISH_TIGER_AMMO[next.ammoType];
      next.roundsRemaining = Math.max(0, next.roundsRemaining - 1);
      next.shotsFired += 1;
      next.recoilStrokeM = 0.04;
      next.recoilVelocityMs = 4.6;
      next.muzzleFlashSec = 0.14;
      next.hullPitchKickRad = -0.022;
      next.reloadTimerSec = 2.4;
      next.lastEvent = `FIRED QF 17-pdr ${ammo.shortLabel} (${ammo.velocityMs} m/s · ${ammo.penMm1km} mm pen) · ${next.roundsRemaining} rds left`;
      return {
        next,
        toast: `BOOM! QF 17-pdr ${ammo.shortLabel} fired`,
        triggerCannon: true,
      };
    }
    case 'cycle_ammo': {
      const order: BritishTigerAmmoId[] = ['apds_mk1', 'apcbc_mk8', 'he_mk1'];
      const nextIdx = (order.indexOf(next.ammoType) + 1) % order.length;
      next.ammoType = order[nextIdx];
      const info = BRITISH_TIGER_AMMO[next.ammoType];
      next.lastEvent = `Loaded ${info.label} (${info.velocityMs} m/s)`;
      return { next, toast: `Loaded ${info.shortLabel}` };
    }
    case 'toggle_drive': {
      if (!next.engineRunning) {
        next.engineRunning = true;
        next.driving = true;
      } else {
        next.driving = !next.driving;
      }
      next.lastEvent = next.driving
        ? 'Rolls-Royce Meteor V12 engaged — Christie tracks & road wheels rolling'
        : 'Merritt-Brown gearbox in Neutral — Meteor V12 idling at 680 RPM';
      return {
        next,
        toast: next.driving ? 'Meteor V12 driving (tracks rolling)' : 'Tank halted (V12 idle)',
        triggerEngineChirp: true,
      };
    }
    case 'toggle_engine': {
      next.engineRunning = !next.engineRunning;
      if (!next.engineRunning) next.driving = false;
      next.lastEvent = next.engineRunning
        ? 'Rolls-Royce Meteor 27L V12 started (680 RPM idle)'
        : 'Meteor V12 master magneto OFF';
      return {
        next,
        toast: next.engineRunning ? 'Meteor V12 started' : 'Meteor V12 shut down',
        triggerEngineChirp: next.engineRunning,
      };
    }
    case 'select_detail': {
      const detail = BRITISH_TIGER_DETAILS.find((d) => d.id === payload) ?? BRITISH_TIGER_DETAILS[0];
      next.selectedDetail = detail.id;
      if (detail.recommendedCutawayPct > next.cutawayTargetPct || detail.id === 'overview') {
        next.cutawayTargetPct = detail.recommendedCutawayPct;
      }
      next.lastEvent = `${detail.title}: ${detail.specLine}`;
      return { next, toast: detail.shortLabel };
    }
    case 'reset_rig': {
      next.turretTargetDeg = 0;
      next.gunTargetDeg = 0;
      next.cutawayTargetPct = 0;
      next.wireframe = false;
      next.driving = false;
      next.selectedDetail = 'overview';
      next.lastEvent = 'Reset turret, gun, cutaway & running gear to combat trim';
      return { next, toast: 'Reset tank rig' };
    }
    default:
      return { next };
  }
}
