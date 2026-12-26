/**
 * Clean-Room Procedural SFX Synthesizer for Meraki Genesis Forge ∞ (Gemmai Ecosystem)
 *
 * Inspired by Public Domain `chr15m/jsfxr` / DrPetter `sfxr` (Unlicense).
 * Zero external dependencies. Deterministically synthesizes mono `Float32Array`
 * PCM buffers (44.1 kHz default, strictly clamped to [-1, 1], guaranteed 0 NaN/Inf)
 * across square, sawtooth, sine, stepped noise, and inharmonic metallic waveforms
 * with ADSR envelope, frequency slide, vibrato, arpeggio, duty-cycle sweep,
 * phaser, and stability-bounded LPF/HPF filters.
 *
 * Includes compact URL-safe Base58 preset serialization with CRC-16 integrity
 * verification and optional WebAudio `AudioBuffer` playback that safely no-ops
 * in headless/Node environments.
 */

export type JsfxrWaveType = 'square' | 'sawtooth' | 'sine' | 'noise' | 'metallic';

export type MerakiSfxPresetId =
  | 'forge_chime'
  | 'fmu_export_complete'
  | 'snap_click'
  | 'kintsugi_weld'
  | 'error_buzz'
  | 'slider_tick';

export interface JsfxrParams {
  waveType: JsfxrWaveType;
  /** Envelope attack time normalized [0, 1] */
  envAttack: number;
  /** Envelope sustain duration normalized [0, 1] */
  envSustain: number;
  /** Sustain punch boost normalized [0, 1] */
  envPunch: number;
  /** Envelope decay duration normalized [0, 1] */
  envDecay: number;
  /** Gentle ADSR release tail normalized [0, 1] */
  envRelease: number;
  /** Base pitch frequency normalized [0, 1] */
  baseFreq: number;
  /** Minimum frequency cutoff normalized [0, 1] */
  freqLimit: number;
  /** Frequency slide rate normalized [-1, 1] */
  freqRamp: number;
  /** Frequency delta-slide acceleration normalized [-1, 1] */
  freqDramp: number;
  /** Vibrato depth normalized [0, 1] */
  vibStrength: number;
  /** Vibrato modulation rate normalized [0, 1] */
  vibSpeed: number;
  /** Arpeggio pitch jump multiplier normalized [-1, 1] */
  arpMod: number;
  /** Arpeggio trigger timing normalized [0, 1] */
  arpSpeed: number;
  /** Square wave duty cycle / metallic partial brightness [0, 1] */
  duty: number;
  /** Duty-cycle sweep rate [-1, 1] */
  dutyRamp: number;
  /** Envelope/pitch retrigger rate [0, 1] */
  repeatSpeed: number;
  /** Phaser/flanger delay offset [-1, 1] */
  phaOffset: number;
  /** Phaser/flanger delay sweep [-1, 1] */
  phaRamp: number;
  /** Low-pass filter cutoff normalized [0, 1] (1.0 = fully open) */
  lpfFreq: number;
  /** Low-pass cutoff sweep [-1, 1] */
  lpfRamp: number;
  /** Low-pass filter resonance [0, 1] */
  lpfResonance: number;
  /** High-pass filter cutoff normalized [0, 1] (0.0 = bypassed) */
  hpfFreq: number;
  /** High-pass cutoff sweep [-1, 1] */
  hpfRamp: number;
  /** Output master gain [0, 1] */
  soundVol: number;
  /** Output PCM sample rate in Hz (default 44100) */
  sampleRate: number;
  /** Deterministic uint32 seed for noise & metallic micro-detune */
  seed: number;
}

export interface SynthesizedSfxBuffer {
  samples: Float32Array;
  sampleRate: number;
  durationSec: number;
  peakAbs: number;
  rms: number;
  params: JsfxrParams;
}

export interface PlaySfxOptions {
  /** Additional gain multiplier [0, 2] (default 1.0) */
  gain?: number;
  /** Optional deterministic seed override */
  seed?: number;
  /** Optional mutation strength [0, 1] applied deterministically before synthesis */
  mutateAmount?: number;
  /** Optional WebAudio destination node override */
  destination?: AudioNode;
}

export const DEFAULT_SFX_SAMPLE_RATE = 44100;
const MIN_SFX_SAMPLE_RATE = 8000;
const MAX_SFX_SAMPLE_RATE = 96000;
const MIN_SYNTH_SAMPLES = 64;
const MAX_SYNTH_DURATION_SEC = 6.0;
const OVERSAMPLE_FACTOR = 4;
const PHASER_BUFFER_SIZE = 1024;
const NOISE_TABLE_SIZE = 32;

const WAVE_TYPES_ORDERED: readonly JsfxrWaveType[] = [
  'square',
  'sawtooth',
  'sine',
  'noise',
  'metallic',
];

const METALLIC_PARTIAL_RATIOS: readonly number[] = [1.0, 1.47, 2.09, 2.86, 3.74];
const METALLIC_PARTIAL_GAINS: readonly number[] = [0.42, 0.25, 0.16, 0.10, 0.07];

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BASE58_MAP = new Int16Array(128).fill(-1);
for (let i = 0; i < BASE58_ALPHABET.length; i += 1) {
  BASE58_MAP[BASE58_ALPHABET.charCodeAt(i)] = i;
}

const PRESET_FORMAT_VERSION = 1;
const PRESET_PAYLOAD_BYTES = 60; // 1 ver + 1 wave + 24*2 u16 params + 4 sampleRate + 4 seed + 2 crc16

const DEFAULT_PARAMS_BASE: JsfxrParams = {
  waveType: 'sine',
  envAttack: 0.0,
  envSustain: 0.24,
  envPunch: 0.0,
  envDecay: 0.3,
  envRelease: 0.08,
  baseFreq: 0.38,
  freqLimit: 0.0,
  freqRamp: 0.0,
  freqDramp: 0.0,
  vibStrength: 0.0,
  vibSpeed: 0.0,
  arpMod: 0.0,
  arpSpeed: 0.0,
  duty: 0.5,
  dutyRamp: 0.0,
  repeatSpeed: 0.0,
  phaOffset: 0.0,
  phaRamp: 0.0,
  lpfFreq: 1.0,
  lpfRamp: 0.0,
  lpfResonance: 0.0,
  hpfFreq: 0.0,
  hpfRamp: 0.0,
  soundVol: 0.5,
  sampleRate: DEFAULT_SFX_SAMPLE_RATE,
  seed: 0x4d455241,
};

/**
 * Bespoke procedural SFX preset bank tuned for Meraki Genesis Forge ∞.
 */
export const MERAKI_SFX_PRESETS: Readonly<Record<MerakiSfxPresetId, Readonly<JsfxrParams>>> = {
  forge_chime: {
    ...DEFAULT_PARAMS_BASE,
    waveType: 'metallic',
    envAttack: 0.012,
    envSustain: 0.22,
    envPunch: 0.36,
    envDecay: 0.44,
    envRelease: 0.18,
    baseFreq: 0.52,
    freqLimit: 0.12,
    freqRamp: 0.025,
    freqDramp: -0.01,
    vibStrength: 0.06,
    vibSpeed: 0.34,
    arpMod: 0.32,
    arpSpeed: 0.56,
    duty: 0.42,
    dutyRamp: -0.08,
    phaOffset: 0.08,
    phaRamp: -0.04,
    lpfFreq: 0.92,
    lpfRamp: -0.06,
    lpfResonance: 0.18,
    hpfFreq: 0.08,
    soundVol: 0.56,
    seed: 0x10a7f001,
  },
  fmu_export_complete: {
    ...DEFAULT_PARAMS_BASE,
    waveType: 'square',
    envAttack: 0.008,
    envSustain: 0.26,
    envPunch: 0.28,
    envDecay: 0.38,
    envRelease: 0.16,
    baseFreq: 0.46,
    freqLimit: 0.15,
    freqRamp: 0.018,
    arpMod: 0.46,
    arpSpeed: 0.48,
    duty: 0.36,
    dutyRamp: 0.06,
    repeatSpeed: 0.0,
    phaOffset: 0.04,
    lpfFreq: 0.86,
    lpfRamp: 0.05,
    lpfResonance: 0.24,
    hpfFreq: 0.06,
    soundVol: 0.52,
    seed: 0x20f3e002,
  },
  snap_click: {
    ...DEFAULT_PARAMS_BASE,
    waveType: 'noise',
    envAttack: 0.0,
    envSustain: 0.035,
    envPunch: 0.58,
    envDecay: 0.085,
    envRelease: 0.02,
    baseFreq: 0.78,
    freqLimit: 0.25,
    freqRamp: -0.28,
    duty: 0.5,
    lpfFreq: 0.88,
    lpfRamp: -0.22,
    lpfResonance: 0.32,
    hpfFreq: 0.24,
    hpfRamp: 0.05,
    soundVol: 0.54,
    seed: 0x30c1c003,
  },
  kintsugi_weld: {
    ...DEFAULT_PARAMS_BASE,
    waveType: 'metallic',
    envAttack: 0.03,
    envSustain: 0.28,
    envPunch: 0.48,
    envDecay: 0.42,
    envRelease: 0.2,
    baseFreq: 0.62,
    freqLimit: 0.18,
    freqRamp: -0.06,
    freqDramp: 0.04,
    vibStrength: 0.18,
    vibSpeed: 0.62,
    arpMod: 0.22,
    arpSpeed: 0.64,
    duty: 0.68,
    dutyRamp: -0.18,
    phaOffset: 0.19,
    phaRamp: -0.12,
    lpfFreq: 0.94,
    lpfRamp: -0.14,
    lpfResonance: 0.34,
    hpfFreq: 0.14,
    soundVol: 0.55,
    seed: 0x40d4af37,
  },
  error_buzz: {
    ...DEFAULT_PARAMS_BASE,
    waveType: 'sawtooth',
    envAttack: 0.005,
    envSustain: 0.18,
    envPunch: 0.22,
    envDecay: 0.26,
    envRelease: 0.08,
    baseFreq: 0.21,
    freqLimit: 0.08,
    freqRamp: -0.14,
    freqDramp: -0.04,
    vibStrength: 0.08,
    vibSpeed: 0.28,
    arpMod: -0.26,
    arpSpeed: 0.52,
    duty: 0.5,
    repeatSpeed: 0.58,
    lpfFreq: 0.56,
    lpfRamp: -0.18,
    lpfResonance: 0.28,
    hpfFreq: 0.04,
    soundVol: 0.5,
    seed: 0x50e44005,
  },
  slider_tick: {
    ...DEFAULT_PARAMS_BASE,
    waveType: 'sine',
    envAttack: 0.0,
    envSustain: 0.018,
    envPunch: 0.25,
    envDecay: 0.065,
    envRelease: 0.015,
    baseFreq: 0.66,
    freqLimit: 0.3,
    freqRamp: -0.12,
    duty: 0.5,
    lpfFreq: 0.9,
    hpfFreq: 0.18,
    soundVol: 0.38,
    seed: 0x6051d006,
  },
};

export const MERAKI_SFX_PRESET_IDS: readonly MerakiSfxPresetId[] = [
  'forge_chime',
  'fmu_export_complete',
  'snap_click',
  'kintsugi_weld',
  'error_buzz',
  'slider_tick',
];

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function clamp01(v: number): number {
  return clamp(v, 0, 1);
}

function clampSigned(v: number): number {
  return clamp(v, -1, 1);
}

/** Deterministic Mulberry32 PRNG (zero Math.random). */
function createDeterministicPrng(seed: number): () => number {
  let state = (seed | 0) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Normalizes partial or untrusted parameter inputs into a strictly bounded `JsfxrParams` object.
 */
export function sanitizeSfxParams(input?: Partial<JsfxrParams>): JsfxrParams {
  const src = input ?? {};
  const waveType: JsfxrWaveType =
    src.waveType && WAVE_TYPES_ORDERED.includes(src.waveType)
      ? src.waveType
      : DEFAULT_PARAMS_BASE.waveType;
  const rawRate = src.sampleRate ?? DEFAULT_SFX_SAMPLE_RATE;
  const sampleRate = Math.round(
    clamp(Number.isFinite(rawRate) ? rawRate : DEFAULT_SFX_SAMPLE_RATE, MIN_SFX_SAMPLE_RATE, MAX_SFX_SAMPLE_RATE),
  );
  const rawSeed = src.seed ?? DEFAULT_PARAMS_BASE.seed;
  const seed = Number.isFinite(rawSeed) ? (Math.trunc(rawSeed) >>> 0) : DEFAULT_PARAMS_BASE.seed;

  return {
    waveType,
    envAttack: clamp01(src.envAttack ?? DEFAULT_PARAMS_BASE.envAttack),
    envSustain: clamp01(src.envSustain ?? DEFAULT_PARAMS_BASE.envSustain),
    envPunch: clamp01(src.envPunch ?? DEFAULT_PARAMS_BASE.envPunch),
    envDecay: clamp01(src.envDecay ?? DEFAULT_PARAMS_BASE.envDecay),
    envRelease: clamp01(src.envRelease ?? DEFAULT_PARAMS_BASE.envRelease),
    baseFreq: clamp01(src.baseFreq ?? DEFAULT_PARAMS_BASE.baseFreq),
    freqLimit: clamp01(src.freqLimit ?? DEFAULT_PARAMS_BASE.freqLimit),
    freqRamp: clampSigned(src.freqRamp ?? DEFAULT_PARAMS_BASE.freqRamp),
    freqDramp: clampSigned(src.freqDramp ?? DEFAULT_PARAMS_BASE.freqDramp),
    vibStrength: clamp01(src.vibStrength ?? DEFAULT_PARAMS_BASE.vibStrength),
    vibSpeed: clamp01(src.vibSpeed ?? DEFAULT_PARAMS_BASE.vibSpeed),
    arpMod: clampSigned(src.arpMod ?? DEFAULT_PARAMS_BASE.arpMod),
    arpSpeed: clamp01(src.arpSpeed ?? DEFAULT_PARAMS_BASE.arpSpeed),
    duty: clamp01(src.duty ?? DEFAULT_PARAMS_BASE.duty),
    dutyRamp: clampSigned(src.dutyRamp ?? DEFAULT_PARAMS_BASE.dutyRamp),
    repeatSpeed: clamp01(src.repeatSpeed ?? DEFAULT_PARAMS_BASE.repeatSpeed),
    phaOffset: clampSigned(src.phaOffset ?? DEFAULT_PARAMS_BASE.phaOffset),
    phaRamp: clampSigned(src.phaRamp ?? DEFAULT_PARAMS_BASE.phaRamp),
    lpfFreq: clamp01(src.lpfFreq ?? DEFAULT_PARAMS_BASE.lpfFreq),
    lpfRamp: clampSigned(src.lpfRamp ?? DEFAULT_PARAMS_BASE.lpfRamp),
    lpfResonance: clamp01(src.lpfResonance ?? DEFAULT_PARAMS_BASE.lpfResonance),
    hpfFreq: clamp01(src.hpfFreq ?? DEFAULT_PARAMS_BASE.hpfFreq),
    hpfRamp: clampSigned(src.hpfRamp ?? DEFAULT_PARAMS_BASE.hpfRamp),
    soundVol: clamp01(src.soundVol ?? DEFAULT_PARAMS_BASE.soundVol),
    sampleRate,
    seed,
  };
}

/**
 * Returns a mutable clone of a Meraki Genesis Forge ∞ preset, optionally reseeded.
 */
export function createPresetParams(preset: MerakiSfxPresetId, seedOverride?: number): JsfxrParams {
  const base = MERAKI_SFX_PRESETS[preset];
  return sanitizeSfxParams({
    ...base,
    seed: seedOverride !== undefined ? seedOverride : base.seed,
  });
}

/**
 * Deterministically mutates a preset by a subtle bounded amount so repeated UI/forge
 * cues retain organic acoustic variation without randomness drift.
 */
export function mutateSfxParams(
  params: JsfxrParams,
  amount = 0.08,
  seedOverride?: number,
): JsfxrParams {
  const clean = sanitizeSfxParams(params);
  const strength = clamp01(amount);
  const nextSeed = seedOverride !== undefined ? (Math.trunc(seedOverride) >>> 0) : ((clean.seed + 0x9e3779b9) >>> 0);
  if (strength <= 0) {
    return { ...clean, seed: nextSeed };
  }

  const nextRand = createDeterministicPrng(nextSeed ^ 0x51f15e1d);
  const jitter = (val: number, scale: number, lo: number, hi: number): number =>
    clamp(val + (nextRand() * 2 - 1) * strength * scale, lo, hi);

  return sanitizeSfxParams({
    ...clean,
    baseFreq: jitter(clean.baseFreq, 0.16, 0.05, 0.98),
    freqRamp: jitter(clean.freqRamp, 0.18, -1, 1),
    envSustain: jitter(clean.envSustain, 0.14, 0.005, 1),
    envDecay: jitter(clean.envDecay, 0.16, 0.02, 1),
    duty: jitter(clean.duty, 0.18, 0.08, 0.92),
    vibStrength: jitter(clean.vibStrength, 0.12, 0, 1),
    lpfFreq: jitter(clean.lpfFreq, 0.15, 0.12, 1),
    lpfResonance: jitter(clean.lpfResonance, 0.15, 0, 0.9),
    seed: nextSeed,
  });
}

/**
 * Synthesizes a deterministic mono `Float32Array` PCM buffer from `JsfxrParams`
 * or a `MerakiSfxPresetId`. Every sample is guaranteed finite and clamped to [-1, 1].
 */
export function synthesizeSfxPcm(
  paramsOrPreset: MerakiSfxPresetId | Partial<JsfxrParams>,
  overrides?: Partial<JsfxrParams>,
): SynthesizedSfxBuffer {
  const baseParams =
    typeof paramsOrPreset === 'string'
      ? createPresetParams(paramsOrPreset)
      : sanitizeSfxParams(paramsOrPreset);
  const p = overrides ? sanitizeSfxParams({ ...baseParams, ...overrides }) : baseParams;

  const sampleRate = p.sampleRate;
  const rateScale = sampleRate / DEFAULT_SFX_SAMPLE_RATE;
  const maxSamples = Math.max(MIN_SYNTH_SAMPLES, Math.round(sampleRate * MAX_SYNTH_DURATION_SEC));

  // ADSR stage sample counts (scaled quadratically like jsfxr, scaled by sampleRate)
  const attackSamples = Math.floor(p.envAttack * p.envAttack * 100000 * rateScale);
  const sustainSamples = Math.floor(p.envSustain * p.envSustain * 100000 * rateScale);
  const decaySamples = Math.floor(p.envDecay * p.envDecay * 100000 * rateScale);
  const releaseSamples = Math.floor(p.envRelease * p.envRelease * 45000 * rateScale);
  const rawTotalSamples = attackSamples + sustainSamples + decaySamples + releaseSamples;
  const totalSamples = Math.max(MIN_SYNTH_SAMPLES, Math.min(maxSamples, rawTotalSamples));

  // Scale ADSR boundaries safely if capped or extended to MIN_SYNTH_SAMPLES
  const envScale = rawTotalSamples > 0 ? totalSamples / rawTotalSamples : 0;
  const envLen0 = rawTotalSamples > 0 ? Math.floor(attackSamples * envScale) : 0;
  const envLen1 = rawTotalSamples > 0 ? Math.floor(sustainSamples * envScale) : Math.floor(totalSamples * 0.25);
  const envLen2 = rawTotalSamples > 0 ? Math.floor(decaySamples * envScale) : Math.floor(totalSamples * 0.55);
  const envLen3 = Math.max(1, totalSamples - envLen0 - envLen1 - envLen2);

  const samples = new Float32Array(totalSamples);
  const rand = createDeterministicPrng(p.seed);

  // Noise lookup table (refilled deterministically per period reset)
  const noiseBuffer = new Float32Array(NOISE_TABLE_SIZE);
  const refillNoise = () => {
    for (let i = 0; i < NOISE_TABLE_SIZE; i += 1) {
      noiseBuffer[i] = rand() * 2 - 1;
    }
  };
  refillNoise();

  // Phaser delay ring buffer
  const phaserBuffer = new Float32Array(PHASER_BUFFER_SIZE);
  let phaserPos = 0;

  // Pitch, arpeggio, duty & repeat state
  let period = 100 / (p.baseFreq * p.baseFreq + 0.001);
  let fPeriod = period;
  const maxPeriod = 100 / (p.freqLimit * p.freqLimit + 0.001);
  let fSlide = 1.0 - Math.pow(p.freqRamp, 3) * 0.01;
  const fDeltaSlide = -Math.pow(p.freqDramp, 3) * 0.000001;

  let squareDuty = clamp(0.5 - p.duty * 0.5, 0.05, 0.95);
  const squareSlide = -p.dutyRamp * 0.00005;

  const arpMod = p.arpMod >= 0 ? 1.0 - Math.pow(p.arpMod, 2) * 0.9 : 1.0 + Math.pow(p.arpMod, 2) * 10.0;
  let arpTime = 0;
  const arpLimit =
    p.arpSpeed >= 0.999
      ? 0
      : Math.floor((Math.pow(1.0 - p.arpSpeed, 2) * 20000 + 32) * rateScale);

  const repeatLimit =
    p.repeatSpeed <= 0.0001
      ? 0
      : Math.floor((Math.pow(1.0 - p.repeatSpeed, 2) * 20000 + 32) * rateScale);
  let repeatTime = 0;

  // Vibrato state
  let vibPhase = 0;
  const vibSpeed = Math.pow(p.vibSpeed, 2) * 0.01 / rateScale;
  const vibAmp = p.vibStrength * 0.5;

  // Phaser state
  let fPhaserOffset = Math.pow(p.phaOffset, 2) * 1020 * (p.phaOffset < 0 ? -1 : 1);
  const fPhaserDelta = Math.pow(p.phaRamp, 2) * (p.phaRamp < 0 ? -1 : 1) * 0.5;

  // Filter state (strictly stability-bounded)
  const useLpf = p.lpfFreq < 0.999 || Math.abs(p.lpfRamp) > 1e-4;
  let fltw = clamp(Math.pow(p.lpfFreq, 3) * 0.1, 0.0005, 0.42);
  const fltwDelta = 1.0 + p.lpfRamp * 0.0001;
  const fltdmp = clamp(
    (5.0 / (1.0 + Math.pow(p.lpfResonance, 2) * 20.0)) * (0.01 + fltw),
    0.16,
    0.92,
  );
  let fltp = 0;
  let fltdp = 0;

  let flthp = clamp(Math.pow(p.hpfFreq, 2) * 0.1, 0.0, 0.42);
  const flthpDelta = 1.0 + p.hpfRamp * 0.0003;
  let fltphp = 0;
  let prevHpfInput = 0;

  // Continuous phase accumulators
  let phase = 0;
  let metallicPhase = 0;
  const metallicDetune = 1.0 + (rand() - 0.5) * 0.006;

  // Gain scaling tuned for crisp audible headroom without clipping
  const masterGain = Math.exp(p.soundVol) - 1.0;

  // Envelope cursor
  let envStage = 0;
  let envTime = 0;
  const envLengths = [envLen0, envLen1, envLen2, envLen3];

  let peakAbs = 0;
  let sumSq = 0;

  const resetPitchAndSweep = () => {
    fPeriod = 100 / (p.baseFreq * p.baseFreq + 0.001);
    period = Math.max(8, Math.floor(fPeriod));
    fSlide = 1.0 - Math.pow(p.freqRamp, 3) * 0.01;
    squareDuty = clamp(0.5 - p.duty * 0.5, 0.05, 0.95);
    arpTime = 0;
  };
  resetPitchAndSweep();

  for (let i = 0; i < totalSamples; i += 1) {
    // Retrigger envelope/pitch cycle when repeatSpeed > 0
    if (repeatLimit > 0) {
      repeatTime += 1;
      if (repeatTime >= repeatLimit) {
        repeatTime = 0;
        resetPitchAndSweep();
      }
    }

    // Arpeggio step
    if (arpLimit > 0) {
      arpTime += 1;
      if (arpTime >= arpLimit) {
        arpTime = 0;
        fPeriod *= arpMod;
      }
    }

    // Frequency slide & delta-slide
    fSlide = clamp(fSlide + fDeltaSlide / rateScale, 0.95, 1.05);
    fPeriod *= fSlide;
    if (p.freqLimit > 0 && fPeriod > maxPeriod) {
      fPeriod = maxPeriod;
    }
    fPeriod = clamp(fPeriod, 4.0, 100000.0);

    // Vibrato modulation
    let rfPeriod = fPeriod;
    if (vibAmp > 0) {
      vibPhase += vibSpeed;
      rfPeriod = fPeriod * (1.0 + Math.sin(vibPhase) * vibAmp);
    }
    period = Math.max(8, Math.floor(rfPeriod * (rateScale * (OVERSAMPLE_FACTOR / 8))));

    // Duty-cycle sweep
    squareDuty = clamp(squareDuty + squareSlide / rateScale, 0.05, 0.95);

    // ADSR Envelope evaluation (0: Attack, 1: Sustain+Punch, 2: Decay->0.25, 3: Release->0)
    while (envStage < 3 && envLengths[envStage] <= 0) {
      envStage += 1;
      envTime = 0;
    }
    const stageLen = Math.max(1, envLengths[envStage]);
    const stageFrac = clamp01(envTime / stageLen);
    let envVol = 0;
    if (envStage === 0) {
      envVol = stageFrac;
    } else if (envStage === 1) {
      const punchBoost = (1.0 - stageFrac) * (1.0 - stageFrac) * 2.0 * p.envPunch;
      envVol = 1.0 + punchBoost;
    } else if (envStage === 2) {
      // Decay from 1.0 down to release floor (0.22 if release exists, else 0.0)
      const releaseFloor = releaseSamples > 0 ? 0.22 : 0.0;
      envVol = 1.0 - stageFrac * (1.0 - releaseFloor);
    } else {
      const startLevel = releaseSamples > 0 ? 0.22 : 0.0;
      envVol = startLevel * (1.0 - stageFrac);
    }

    envTime += 1;
    if (envTime >= stageLen && envStage < 3) {
      envStage += 1;
      envTime = 0;
    }

    // Phaser offset update
    fPhaserOffset = clamp(fPhaserOffset + fPhaserDelta / rateScale, -PHASER_BUFFER_SIZE + 1, PHASER_BUFFER_SIZE - 1);
    const iphase = Math.min(PHASER_BUFFER_SIZE - 1, Math.abs(Math.trunc(fPhaserOffset)));

    // Filter cutoff updates
    if (flthpDelta !== 1.0 && flthp > 0) {
      flthp = clamp(flthp * flthpDelta, 0.00001, 0.42);
    }

    // Oversampled oscillator + filter core
    let superSample = 0;
    const baseFreqHz = clamp((DEFAULT_SFX_SAMPLE_RATE * 8) / Math.max(8, rfPeriod), 40, sampleRate * 0.12);
    const metallicInc = (2 * Math.PI * baseFreqHz * metallicDetune) / (sampleRate * OVERSAMPLE_FACTOR);

    for (let si = 0; si < OVERSAMPLE_FACTOR; si += 1) {
      phase += 1;
      if (phase >= period) {
        phase %= period;
        if (p.waveType === 'noise') {
          refillNoise();
        }
      }

      const fp = phase / period;
      let sample = 0;

      if (p.waveType === 'square') {
        sample = fp < squareDuty ? 0.5 : -0.5;
      } else if (p.waveType === 'sawtooth') {
        sample = 1.0 - fp * 2.0;
      } else if (p.waveType === 'sine') {
        sample = Math.sin(fp * Math.PI * 2.0);
      } else if (p.waveType === 'noise') {
        const noiseIdx = Math.min(NOISE_TABLE_SIZE - 1, Math.floor(fp * NOISE_TABLE_SIZE));
        sample = noiseBuffer[noiseIdx];
      } else {
        // 'metallic': 5-partial inharmonic FM modal resonator shaped by duty brightness
        metallicPhase += metallicInc;
        const modIndex = 0.35 + p.duty * 1.45;
        const fmMod = Math.sin(metallicPhase * 2.756) * modIndex;
        let acc = 0;
        for (let k = 0; k < METALLIC_PARTIAL_RATIOS.length; k += 1) {
          const partialTilt = 1.0 - k * (0.14 * (1.0 - p.duty));
          acc +=
            Math.sin(metallicPhase * METALLIC_PARTIAL_RATIOS[k] + fmMod * (k === 0 ? 0.5 : 1.0)) *
            METALLIC_PARTIAL_GAINS[k] *
            partialTilt;
        }
        sample = acc;
      }

      // Low-pass filter (stability-bounded 2-pole resonant ladder approximation)
      if (useLpf) {
        const pp = fltp;
        fltw = clamp(fltw * fltwDelta, 0.0005, 0.42);
        fltdp += (sample - fltp) * fltw;
        fltdp -= fltdp * fltdmp;
        fltdp = clamp(fltdp, -4.0, 4.0);
        fltp = clamp(fltp + fltdp, -4.0, 4.0);
        sample = fltp;
        // High-pass blend on delta if resonance is active
        if (!Number.isFinite(sample) || !Number.isFinite(pp)) {
          fltp = 0;
          fltdp = 0;
          sample = 0;
        }
      }

      // Unconditionally stable 1-pole high-pass / DC-blocker
      if (flthp > 0) {
        fltphp = clamp((1.0 - flthp) * (fltphp + sample - prevHpfInput), -4.0, 4.0);
        prevHpfInput = sample;
        sample = fltphp;
      }

      // Phaser / flanger comb delay
      phaserBuffer[phaserPos & (PHASER_BUFFER_SIZE - 1)] = sample;
      if (iphase > 0) {
        sample += phaserBuffer[(phaserPos - iphase + PHASER_BUFFER_SIZE) & (PHASER_BUFFER_SIZE - 1)] * 0.5;
      }
      phaserPos = (phaserPos + 1) & (PHASER_BUFFER_SIZE - 1);

      superSample += sample;
    }

    const averaged = superSample / OVERSAMPLE_FACTOR;
    // Soft saturation tanh before hard [-1, 1] clamp prevents harsh digital clipping on punch peaks
    const scaled = averaged * envVol * masterGain * 0.85;
    const saturated = Math.tanh(scaled);
    const out = Number.isFinite(saturated) ? clamp(saturated, -1, 1) : 0;

    samples[i] = out;
    const absOut = Math.abs(out);
    if (absOut > peakAbs) peakAbs = absOut;
    sumSq += out * out;
  }

  // Apply ultra-short 16-sample fade-out at buffer tail to guarantee click-free playback end
  const tailFade = Math.min(16, totalSamples);
  for (let i = 0; i < tailFade; i += 1) {
    const idx = totalSamples - 1 - i;
    const w = i / tailFade;
    samples[idx] *= w;
  }

  return {
    samples,
    sampleRate,
    durationSec: totalSamples / sampleRate,
    peakAbs,
    rms: Math.sqrt(sumSq / totalSamples),
    params: p,
  };
}

/**
 * Encodes arbitrary bytes into URL-safe Base58 (preserving leading zero bytes as `'1'`).
 */
export function encodeBase58(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';

  let leadingZeros = 0;
  while (leadingZeros < bytes.length && bytes[leadingZeros] === 0) {
    leadingZeros += 1;
  }

  const digits: number[] = [0];
  for (let i = leadingZeros; i < bytes.length; i += 1) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j += 1) {
      const val = digits[j] * 256 + carry;
      digits[j] = val % 58;
      carry = Math.floor(val / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }

  let result = '1'.repeat(leadingZeros);
  if (leadingZeros < bytes.length) {
    for (let i = digits.length - 1; i >= 0; i -= 1) {
      result += BASE58_ALPHABET[digits[i]];
    }
  }
  return result;
}

/**
 * Decodes a URL-safe Base58 string back into exact raw bytes. Throws on invalid characters.
 */
export function decodeBase58(encoded: string): Uint8Array {
  if (encoded.length === 0) return new Uint8Array(0);

  let leadingOnes = 0;
  while (leadingOnes < encoded.length && encoded[leadingOnes] === '1') {
    leadingOnes += 1;
  }

  const bytes: number[] = [0];
  for (let i = leadingOnes; i < encoded.length; i += 1) {
    const code = encoded.charCodeAt(i);
    const digit = code < 128 ? BASE58_MAP[code] : -1;
    if (digit < 0) {
      throw new Error(`Invalid Base58 character "${encoded[i]}" at index ${i}`);
    }
    let carry = digit;
    for (let j = 0; j < bytes.length; j += 1) {
      const val = bytes[j] * 58 + carry;
      bytes[j] = val & 0xff;
      carry = val >>> 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>>= 8;
    }
  }

  const hasNonZero = leadingOnes < encoded.length;
  const payloadLen = hasNonZero ? bytes.length : 0;
  const out = new Uint8Array(leadingOnes + payloadLen);
  for (let i = 0; i < payloadLen; i += 1) {
    out[leadingOnes + i] = bytes[payloadLen - 1 - i];
  }
  return out;
}

function computeCrc16Ccitt(bytes: Uint8Array, length: number): number {
  let crc = 0xffff;
  for (let i = 0; i < length; i += 1) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

function quantize01ToU16(v: number): number {
  return Math.round(clamp01(v) * 65535);
}

function dequantizeU16To01(u: number): number {
  return clamp01(u / 65535);
}

function quantizeSignedToU16(v: number): number {
  return Math.round(((clampSigned(v) + 1) * 0.5) * 65535);
}

function dequantizeU16ToSigned(u: number): number {
  return clampSigned((u / 65535) * 2 - 1);
}

function writeU16BE(buf: Uint8Array, off: number, val: number): void {
  buf[off] = (val >>> 8) & 0xff;
  buf[off + 1] = val & 0xff;
}

function writeU32BE(buf: Uint8Array, off: number, val: number): void {
  buf[off] = (val >>> 24) & 0xff;
  buf[off + 1] = (val >>> 16) & 0xff;
  buf[off + 2] = (val >>> 8) & 0xff;
  buf[off + 3] = val & 0xff;
}

function readU16BE(buf: Uint8Array, off: number): number {
  return ((buf[off] << 8) | buf[off + 1]) >>> 0;
}

function readU32BE(buf: Uint8Array, off: number): number {
  return (((buf[off] << 24) | (buf[off + 1] << 16) | (buf[off + 2] << 8) | buf[off + 3]) >>> 0);
}

/**
 * Packs a `JsfxrParams` patch into a compact, checksummed Base58 preset string.
 */
export function encodeSfxPresetBase58(paramsOrPreset: MerakiSfxPresetId | Partial<JsfxrParams>): string {
  const p =
    typeof paramsOrPreset === 'string'
      ? createPresetParams(paramsOrPreset)
      : sanitizeSfxParams(paramsOrPreset);

  const buf = new Uint8Array(PRESET_PAYLOAD_BYTES);
  let off = 0;

  buf[off] = PRESET_FORMAT_VERSION;
  off += 1;
  buf[off] = WAVE_TYPES_ORDERED.indexOf(p.waveType);
  off += 1;

  const u16Fields: readonly number[] = [
    quantize01ToU16(p.envAttack),
    quantize01ToU16(p.envSustain),
    quantize01ToU16(p.envPunch),
    quantize01ToU16(p.envDecay),
    quantize01ToU16(p.envRelease),
    quantize01ToU16(p.baseFreq),
    quantize01ToU16(p.freqLimit),
    quantizeSignedToU16(p.freqRamp),
    quantizeSignedToU16(p.freqDramp),
    quantize01ToU16(p.vibStrength),
    quantize01ToU16(p.vibSpeed),
    quantizeSignedToU16(p.arpMod),
    quantize01ToU16(p.arpSpeed),
    quantize01ToU16(p.duty),
    quantizeSignedToU16(p.dutyRamp),
    quantize01ToU16(p.repeatSpeed),
    quantizeSignedToU16(p.phaOffset),
    quantizeSignedToU16(p.phaRamp),
    quantize01ToU16(p.lpfFreq),
    quantizeSignedToU16(p.lpfRamp),
    quantize01ToU16(p.lpfResonance),
    quantize01ToU16(p.hpfFreq),
    quantizeSignedToU16(p.hpfRamp),
    quantize01ToU16(p.soundVol),
  ];

  for (let i = 0; i < u16Fields.length; i += 1) {
    writeU16BE(buf, off, u16Fields[i]);
    off += 2;
  }

  writeU32BE(buf, off, p.sampleRate >>> 0);
  off += 4;
  writeU32BE(buf, off, p.seed >>> 0);
  off += 4;

  const crc = computeCrc16Ccitt(buf, off);
  writeU16BE(buf, off, crc);

  return encodeBase58(buf);
}

/**
 * Decodes and validates a compact Base58 SFX preset string back into `JsfxrParams`.
 * Throws on invalid Base58 encoding, version mismatch, wrong length, or CRC mismatch.
 */
export function decodeSfxPresetBase58(encoded: string): JsfxrParams {
  const buf = decodeBase58(encoded.trim());
  if (buf.length !== PRESET_PAYLOAD_BYTES) {
    throw new Error(
      `Invalid Base58 SFX preset payload length: expected ${PRESET_PAYLOAD_BYTES} bytes, got ${buf.length}`,
    );
  }

  const expectedCrc = readU16BE(buf, PRESET_PAYLOAD_BYTES - 2);
  const actualCrc = computeCrc16Ccitt(buf, PRESET_PAYLOAD_BYTES - 2);
  if (expectedCrc !== actualCrc) {
    throw new Error(
      `Base58 SFX preset checksum mismatch (expected 0x${expectedCrc.toString(16)}, got 0x${actualCrc.toString(16)})`,
    );
  }

  let off = 0;
  const version = buf[off];
  off += 1;
  if (version !== PRESET_FORMAT_VERSION) {
    throw new Error(`Unsupported Base58 SFX preset version: ${version}`);
  }

  const waveIdx = buf[off];
  off += 1;
  if (waveIdx >= WAVE_TYPES_ORDERED.length) {
    throw new Error(`Invalid waveform index ${waveIdx} in Base58 SFX preset`);
  }

  const readU16 = (): number => {
    const val = readU16BE(buf, off);
    off += 2;
    return val;
  };

  const envAttack = dequantizeU16To01(readU16());
  const envSustain = dequantizeU16To01(readU16());
  const envPunch = dequantizeU16To01(readU16());
  const envDecay = dequantizeU16To01(readU16());
  const envRelease = dequantizeU16To01(readU16());
  const baseFreq = dequantizeU16To01(readU16());
  const freqLimit = dequantizeU16To01(readU16());
  const freqRamp = dequantizeU16ToSigned(readU16());
  const freqDramp = dequantizeU16ToSigned(readU16());
  const vibStrength = dequantizeU16To01(readU16());
  const vibSpeed = dequantizeU16To01(readU16());
  const arpMod = dequantizeU16ToSigned(readU16());
  const arpSpeed = dequantizeU16To01(readU16());
  const duty = dequantizeU16To01(readU16());
  const dutyRamp = dequantizeU16ToSigned(readU16());
  const repeatSpeed = dequantizeU16To01(readU16());
  const phaOffset = dequantizeU16ToSigned(readU16());
  const phaRamp = dequantizeU16ToSigned(readU16());
  const lpfFreq = dequantizeU16To01(readU16());
  const lpfRamp = dequantizeU16ToSigned(readU16());
  const lpfResonance = dequantizeU16To01(readU16());
  const hpfFreq = dequantizeU16To01(readU16());
  const hpfRamp = dequantizeU16ToSigned(readU16());
  const soundVol = dequantizeU16To01(readU16());

  const sampleRate = readU32BE(buf, off);
  off += 4;
  const seed = readU32BE(buf, off);

  return sanitizeSfxParams({
    waveType: WAVE_TYPES_ORDERED[waveIdx],
    envAttack,
    envSustain,
    envPunch,
    envDecay,
    envRelease,
    baseFreq,
    freqLimit,
    freqRamp,
    freqDramp,
    vibStrength,
    vibSpeed,
    arpMod,
    arpSpeed,
    duty,
    dutyRamp,
    repeatSpeed,
    phaOffset,
    phaRamp,
    lpfFreq,
    lpfRamp,
    lpfResonance,
    hpfFreq,
    hpfRamp,
    soundVol,
    sampleRate,
    seed,
  });
}

/**
 * Copies a synthesized mono PCM buffer directly into a WebAudio `AudioBuffer`
 * (compatible with `AudioBufferSourceNode` and Three.js `PositionalAudio`).
 */
export function toWebAudioBuffer(
  audioContext: BaseAudioContext,
  synthesized: SynthesizedSfxBuffer,
): AudioBuffer {
  const buffer = audioContext.createBuffer(1, synthesized.samples.length, synthesized.sampleRate);
  buffer.getChannelData(0).set(synthesized.samples);
  return buffer;
}

/**
 * Lightweight cached WebAudio playback controller for procedural Meraki Forge SFX.
 * Gracefully no-ops in headless/Node environments where `window.AudioContext` is absent.
 */
export class MerakiProceduralSfxPlayer {
  private ctx: AudioContext | null = null;
  private ownsContext = false;
  private readonly bufferCache = new Map<string, AudioBuffer>();
  private readonly maxCacheEntries: number;
  public muted = false;

  constructor(options?: { audioContext?: AudioContext; maxCacheEntries?: number }) {
    if (options?.audioContext) {
      this.ctx = options.audioContext;
      this.ownsContext = false;
    }
    this.maxCacheEntries = Math.max(8, options?.maxCacheEntries ?? 64);
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    this.ctx = new AudioCtx();
    this.ownsContext = true;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public getCachedBufferCount(): number {
    return this.bufferCache.size;
  }

  public playPreset(preset: MerakiSfxPresetId, options?: PlaySfxOptions): boolean {
    let params = createPresetParams(preset, options?.seed);
    if (options?.mutateAmount && options.mutateAmount > 0) {
      params = mutateSfxParams(params, options.mutateAmount, options.seed);
    }
    return this.playParams(params, options);
  }

  public playParams(params: Partial<JsfxrParams>, options?: PlaySfxOptions): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const clean = sanitizeSfxParams(params);
    const cacheKey = encodeSfxPresetBase58(clean);
    let audioBuffer = this.bufferCache.get(cacheKey);
    if (!audioBuffer) {
      const synthesized = synthesizeSfxPcm(clean);
      audioBuffer = toWebAudioBuffer(ctx, synthesized);
      if (this.bufferCache.size >= this.maxCacheEntries) {
        const oldestKey = this.bufferCache.keys().next().value;
        if (oldestKey !== undefined) {
          this.bufferCache.delete(oldestKey);
        }
      }
      this.bufferCache.set(cacheKey, audioBuffer);
    }

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;

    const gainNode = ctx.createGain();
    const gainVal = clamp(options?.gain ?? 1.0, 0, 2);
    gainNode.gain.setValueAtTime(gainVal, ctx.currentTime);

    source.connect(gainNode);
    gainNode.connect(options?.destination ?? ctx.destination);
    source.start();
    return true;
  }

  public playBase58(encodedPreset: string, options?: PlaySfxOptions): boolean {
    const params = decodeSfxPresetBase58(encodedPreset);
    return this.playParams(params, options);
  }

  public clearCache(): void {
    this.bufferCache.clear();
  }

  public dispose(): void {
    this.bufferCache.clear();
    if (this.ctx && this.ownsContext) {
      void this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.ownsContext = false;
  }
}

export const merakiSfx = new MerakiProceduralSfxPlayer();
