import { AudioParams, FoleyProfileId } from '../types/recipe';

/**
 * Procedural Web Audio Foley Synthesizer (zero external audio files).
 * Synthesizes modal resonators, FM metallic transients, and filtered noise impacts
 * scaled dynamically by collision velocity and asset mass.
 */
class ProceduralFoleySynth {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined' || this.muted) return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.noiseBuffer && this.ctx) {
      const len = this.ctx.sampleRate * 0.5;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      // Deterministic LCG noise buffer (zero Math.random)
      let s = 0x12345678;
      for (let i = 0; i < len; i++) {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        data[i] = (s / 2147483648) - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  public triggerImpact(velocityMs: number, massKg: number, params: AudioParams): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const velNorm = Math.min(1.0, Math.max(0.12, velocityMs / 6.5));
    const massPitchFactor = Math.max(0.55, Math.min(1.45, Math.pow(10 / Math.max(1, massKg), 0.16)));
    const f0 = Math.max(85, Math.min(2600, params.baseFreqHz * massPitchFactor));
    const decay = Math.max(0.12, Math.min(1.4, params.decaySec * (0.6 + velNorm * 0.5)));

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, now);
    master.gain.exponentialRampToValueAtTime(0.28 * velNorm, now + 0.004);
    master.gain.exponentialRampToValueAtTime(0.0008, now + decay + 0.05);
    master.connect(ctx.destination);

    const profile: FoleyProfileId = params.profile;

    if (profile === 'metal_clang') {
      // Inharmonic metallic modal bank + FM ring transient
      const ratios = [1.0, 1.58, 2.34, 3.19, 4.41];
      ratios.forEach((r, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(f0 * r, now);
        g.gain.setValueAtTime((0.45 / (idx + 1)) * (0.5 + params.resonance * 0.5), now);
        g.gain.exponentialRampToValueAtTime(0.0005, now + decay / (1 + idx * 0.35));
        osc.connect(g);
        g.connect(master);
        osc.start(now);
        osc.stop(now + decay + 0.04);
      });
    } else if (profile === 'glass_clink') {
      // High-Q crystalline sine partials
      const ratios = [1.0, 2.756, 5.404, 8.93];
      ratios.forEach((r, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(Math.min(7200, f0 * 1.45 * r), now);
        g.gain.setValueAtTime(0.5 / (idx + 1), now);
        g.gain.exponentialRampToValueAtTime(0.0005, now + decay * (1.1 - idx * 0.18));
        osc.connect(g);
        g.connect(master);
        osc.start(now);
        osc.stop(now + decay + 0.06);
      });
    } else if (profile === 'hollow_wood') {
      // Pitch-dropping woody body cavity + knock transient
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f0 * 1.35, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.72, now + 0.06);
      g.gain.setValueAtTime(0.75, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + decay * 0.65);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + decay * 0.7);
    }

    // Filtered noise transient for all profiles (primary layer for stone_crunch and soft_cloth)
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      if (profile === 'stone_crunch') {
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(f0 * 2.2, now);
        filter.Q.setValueAtTime(2.6, now);
      } else if (profile === 'soft_cloth') {
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(520 + velNorm * 400, now);
        filter.Q.setValueAtTime(0.8, now);
      } else {
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(1400, now);
      }

      const ng = ctx.createGain();
      const noiseLevel = profile === 'stone_crunch' || profile === 'soft_cloth' ? 0.9 : 0.35;
      const noiseDur = profile === 'stone_crunch' ? decay * 0.7 : profile === 'soft_cloth' ? decay * 0.5 : 0.045;
      ng.gain.setValueAtTime(noiseLevel, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + Math.max(0.02, noiseDur));

      noise.connect(filter);
      filter.connect(ng);
      ng.connect(master);
      noise.start(now);
      noise.stop(now + Math.max(0.04, noiseDur + 0.02));
    }
  }

  /** Crisp procedural tone/chime for keypad button presses, unlock melodies, lockout buzzes, and solenoid clicks */
  public playUiTone(
    freqHz: number,
    durationSec = 0.08,
    wave: OscillatorType = 'sine',
    volume = 0.14,
    delaySec = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t0 = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freqHz, t0);
    g.gain.setValueAtTime(0.0008, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.002, volume), t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0005, t0 + Math.max(0.02, durationSec));
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + Math.max(0.025, durationSec) + 0.01);
  }

  /** Multi-note procedural keypad feedback sequences */
  public playKeypadFeedback(kind: 'key' | 'unlock' | 'error' | 'lock' | 'program', keyIndex = 0): void {
    if (kind === 'key') {
      const freqs = [697, 770, 852, 941, 1046, 1175, 1209, 1336, 1477, 880, 620, 990];
      this.playUiTone(freqs[Math.abs(keyIndex) % freqs.length], 0.065, 'triangle', 0.12);
    } else if (kind === 'unlock') {
      this.playUiTone(587.33, 0.09, 'sine', 0.14, 0);
      this.playUiTone(880, 0.11, 'sine', 0.15, 0.08);
      this.playUiTone(1174.66, 0.18, 'sine', 0.15, 0.16);
    } else if (kind === 'error') {
      this.playUiTone(195, 0.12, 'sawtooth', 0.12, 0);
      this.playUiTone(155, 0.18, 'sawtooth', 0.12, 0.14);
    } else if (kind === 'lock') {
      this.playUiTone(440, 0.07, 'triangle', 0.13, 0);
      this.playUiTone(220, 0.11, 'square', 0.09, 0.07);
    } else if (kind === 'program') {
      this.playUiTone(784, 0.07, 'sine', 0.12, 0);
      this.playUiTone(1046.5, 0.12, 'sine', 0.13, 0.08);
    }
  }

  /** Crisp organic apple pickup pop or juicy bite crunch */
  public playAppleSound(kind: 'drop' | 'collect' | 'eat'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (kind === 'drop') {
      // Soft thud on orchard grass
      this.playUiTone(125, 0.09, 'sine', 0.14, 0);
      return;
    }
    if (kind === 'collect') {
      this.playUiTone(523.25, 0.07, 'sine', 0.12, 0);
      this.playUiTone(783.99, 0.11, 'sine', 0.13, 0.06);
      return;
    }
    // 'eat': crisp double crunch burst via filtered noise
    if (this.noiseBuffer) {
      [0, 0.12].forEach((offset) => {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1650, now + offset);
        filter.Q.setValueAtTime(1.4, now + offset);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now + offset);
        g.gain.exponentialRampToValueAtTime(0.22, now + offset + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.095);
        noise.connect(filter);
        filter.connect(g);
        g.connect(ctx.destination);
        noise.start(now + offset);
        noise.stop(now + offset + 0.11);
      });
    }
    this.playUiTone(660, 0.08, 'sine', 0.08, 0.2);
  }

  /** Multi-chime procedural train whistle / horn synthesizer (Steam 5-chime, Shinkansen dual-tone, Nathan K5LA) */
  public playTrainHorn(archetype: 'steam_pacific' | 'bullet_shinkansen' | 'diesel_freight'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = archetype === 'bullet_shinkansen' ? 0.72 : 1.35;

    const chord =
      archetype === 'steam_pacific'
        ? [392.0, 493.88, 587.33, 739.99, 880.0]
        : archetype === 'bullet_shinkansen'
          ? [440.0, 554.37, 880.0]
          : [311.13, 369.99, 415.3, 493.88, 622.25];

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, now);
    master.gain.exponentialRampToValueAtTime(0.16, now + 0.09);
    master.gain.setValueAtTime(0.15, now + dur - 0.22);
    master.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(archetype === 'steam_pacific' ? 1750 : archetype === 'bullet_shinkansen' ? 2400 : 1450, now);
    master.connect(lowpass);
    lowpass.connect(ctx.destination);

    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = archetype === 'diesel_freight' ? 'sawtooth' : archetype === 'steam_pacific' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq * (archetype === 'steam_pacific' ? 0.97 : 1.0), now);
      if (archetype === 'steam_pacific') {
        osc.frequency.exponentialRampToValueAtTime(freq, now + 0.14);
      }
      g.gain.setValueAtTime(0.32 / (1 + i * 0.25), now);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + dur + 0.04);
    });

    if (archetype === 'steam_pacific' && this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200, now);
      bp.Q.setValueAtTime(1.1, now);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.exponentialRampToValueAtTime(0.09, now + 0.08);
      ng.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + dur + 0.04);
    }
  }

  /** Bronze locomotive crossing bell chime */
  public playTrainBell(): void {
    [0, 0.36].forEach((offset) => {
      this.playUiTone(587.33, 0.42, 'sine', 0.12, offset);
      this.playUiTone(1174.66, 0.28, 'triangle', 0.07, offset);
      this.playUiTone(1760.0, 0.18, 'sine', 0.04, offset);
    });
  }

  /** Ordnance QF 17-pounder high-velocity cannon boom + metallic breech clank */
  public playTankCannonBoom(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Sub-bass muzzle pressure shockwave
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(145, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.34);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.exponentialRampToValueAtTime(0.34, now + 0.008);
    subGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.62);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.66);

    // 2. Concussive twin-baffle muzzle crack via low-passed noise burst
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2600, now);
      lp.frequency.exponentialRampToValueAtTime(220, now + 0.48);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.32, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      noise.connect(lp);
      lp.connect(ng);
      ng.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.5);
    }

    // 3. Sliding-wedge brass casing ejection ring
    this.playUiTone(1240, 0.14, 'triangle', 0.08, 0.22);
    this.playUiTone(1860, 0.1, 'sine', 0.05, 0.24);
  }

  /** Rolls-Royce Meteor 27-litre V12 ignition bark & idle settle */
  public playMeteorV12Start(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(42, now);
    osc.frequency.exponentialRampToValueAtTime(98, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.48);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.14, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.52);
    osc.connect(lp);
    lp.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.56);
  }
}

export const foleySynth = new ProceduralFoleySynth();
