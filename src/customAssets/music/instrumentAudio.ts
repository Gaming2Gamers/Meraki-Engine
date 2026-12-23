/**
 * Shared headless-safe Web Audio synthesizer & music theory tables
 * powering all MERAKI FORGE studio instruments (Piano, Drums, Guitar,
 * Laser Harp, Xylophone, Violin, Saxophone, and DJ Turntable).
 * Strictly safe in Node.js headless tests (no window/AudioContext crashes).
 */

export type HarpScaleName =
  | 'Celestial Major'
  | 'Cyber Minor'
  | 'Japanese Hirajoshi'
  | 'Synthwave Neo';

export const HARP_SCALES: Record<HarpScaleName, number[]> = {
  'Celestial Major': [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79],
  'Cyber Minor': [60, 62, 63, 67, 68, 71, 72, 74, 75, 79, 80, 83],
  'Japanese Hirajoshi': [60, 62, 63, 67, 68, 72, 74, 75, 79, 80, 84, 86],
  'Synthwave Neo': [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84],
};

export const HARP_SCALE_NAMES: HarpScaleName[] = [
  'Celestial Major',
  'Cyber Minor',
  'Japanese Hirajoshi',
  'Synthwave Neo',
];

export interface GuitarChordSpec {
  id: string;
  name: string;
  key: string;
  freqs: number[];
}

export const GUITAR_CHORDS: GuitarChordSpec[] = [
  { id: 'em', name: 'E Min', key: 'E', freqs: [82.41, 123.47, 164.81, 196.0, 246.94, 329.63] },
  { id: 'c', name: 'C Maj', key: 'C', freqs: [130.81, 164.81, 196.0, 261.63, 329.63] },
  { id: 'g', name: 'G Maj', key: 'G', freqs: [98.0, 123.47, 146.83, 196.0, 246.94, 392.0] },
  { id: 'd', name: 'D Maj', key: 'D', freqs: [146.83, 220.0, 293.66, 369.99] },
  { id: 'am', name: 'A Min', key: 'A', freqs: [110.0, 164.81, 220.0, 261.63, 329.63] },
  { id: 'e5', name: 'Power E5', key: 'P', freqs: [82.41, 123.47, 164.81, 246.94] },
];

export const GUITAR_OPEN_STRINGS = [
  { id: 'str_e2', note: 'E2', freq: 82.41, gaugeMm: 1.17 },
  { id: 'str_a2', note: 'A2', freq: 110.0, gaugeMm: 0.91 },
  { id: 'str_d3', note: 'D3', freq: 146.83, gaugeMm: 0.66 },
  { id: 'str_g3', note: 'G3', freq: 196.0, gaugeMm: 0.43 },
  { id: 'str_b3', note: 'B3', freq: 246.94, gaugeMm: 0.33 },
  { id: 'str_e4', note: 'E4', freq: 329.63, gaugeMm: 0.25 },
];

export const XYLOPHONE_NOTES = [
  { id: 'c5', note: 'C5', freq: 523.25, color: '#ef4444', key: '1', label: 'C' },
  { id: 'd5', note: 'D5', freq: 587.33, color: '#f97316', key: '2', label: 'D' },
  { id: 'e5', note: 'E5', freq: 659.25, color: '#eab308', key: '3', label: 'E' },
  { id: 'f5', note: 'F5', freq: 698.46, color: '#22c55e', key: '4', label: 'F' },
  { id: 'g5', note: 'G5', freq: 783.99, color: '#06b6d4', key: '5', label: 'G' },
  { id: 'a5', note: 'A5', freq: 880.0, color: '#3b82f6', key: '6', label: 'A' },
  { id: 'b5', note: 'B5', freq: 987.77, color: '#8b5cf6', key: '7', label: 'B' },
  { id: 'c6', note: 'C6', freq: 1046.5, color: '#ec4899', key: '8', label: "C'" },
];

export const VIOLIN_STRINGS = [
  { id: 'g3', note: 'G3', freq: 196.0, label: 'G' },
  { id: 'd4', note: 'D4', freq: 293.66, label: 'D' },
  { id: 'a4', note: 'A4', freq: 440.0, label: 'A' },
  { id: 'e5', note: 'E5', freq: 659.25, label: 'E' },
];

export const SAX_NOTES = [
  { id: 'bb3', note: 'Bb3', freq: 233.08, label: 'Bb' },
  { id: 'c4', note: 'C4', freq: 261.63, label: 'C' },
  { id: 'd4', note: 'D4', freq: 293.66, label: 'D' },
  { id: 'eb4', note: 'Eb4', freq: 311.13, label: 'Eb' },
  { id: 'f4', note: 'F4', freq: 349.23, label: 'F' },
  { id: 'g4', note: 'G4', freq: 392.0, label: 'G' },
  { id: 'a4', note: 'A4', freq: 440.0, label: 'A' },
  { id: 'bb4', note: 'Bb4', freq: 466.16, label: "Bb'" },
];

export type DrumPadId =
  | 'kick'
  | 'snare'
  | 'hihat_closed'
  | 'hihat_open'
  | 'tom_high'
  | 'tom_mid'
  | 'tom_floor'
  | 'crash'
  | 'ride';

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToNoteName(midi: number): string {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const oct = Math.floor(midi / 12) - 1;
  return `${names[((midi % 12) + 12) % 12]}${oct}`;
}

class StudioInstrumentAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private delayNode: DelayNode | null = null;

  private ensureContext(): { ctx: AudioContext; master: GainNode } | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.52;
      this.masterGain.connect(this.ctx.destination);

      // Gentle stereo echo tail for harp/ambient guitar
      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.26;
      const fb = this.ctx.createGain();
      fb.gain.value = 0.32;
      this.delayNode.connect(fb);
      fb.connect(this.delayNode);
      fb.connect(this.masterGain);

      // Deterministic noise buffer (no Math.random() drift)
      const len = Math.floor(this.ctx.sampleRate * 1.6);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let s = 1337;
      for (let i = 0; i < len; i++) {
        s = (s * 1664525 + 1013904223) >>> 0;
        data[i] = (s / 0xffffffff) * 2 - 1;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.masterGain) return null;
    return { ctx: this.ctx, master: this.masterGain };
  }

  public playPianoNote(midi: number, velocity = 0.85): void {
    const env = this.ensureContext();
    if (!env) return;
    const { ctx, master } = env;
    const now = ctx.currentTime;
    const freq = midiToFreq(midi);

    const out = ctx.createGain();
    out.gain.setValueAtTime(0.001, now);
    out.gain.linearRampToValueAtTime(0.45 * velocity, now + 0.006);
    out.gain.exponentialRampToValueAtTime(0.0008, now + 1.85);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(7200, freq * 6.5), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(400, freq * 1.8), now + 0.9);

    const partials: Array<[OscillatorType, number, number]> = [
      ['triangle', 1.0, 0.72],
      ['sine', 2.0, 0.24],
      ['sine', 3.0, 0.09],
    ];
    for (const [type, mult, amp] of partials) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq * mult, now);
      g.gain.value = amp;
      o.connect(g);
      g.connect(filter);
      o.start(now);
      o.stop(now + 1.9);
    }
    filter.connect(out);
    out.connect(master);
  }

  public playDrum(pad: DrumPadId): void {
    const env = this.ensureContext();
    if (!env || !this.noiseBuffer) return;
    const { ctx, master } = env;
    const now = ctx.currentTime;

    if (pad === 'kick') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.09);
      g.gain.setValueAtTime(0.95, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + 0.46);
      return;
    }

    if (pad === 'snare') {
      const body = ctx.createOscillator();
      const bg = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(185, now);
      body.frequency.exponentialRampToValueAtTime(92, now + 0.1);
      bg.gain.setValueAtTime(0.6, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      body.connect(bg);
      bg.connect(master);
      body.start(now);
      body.stop(now + 0.2);

      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1100;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.68, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(master);
      n.start(now);
      n.stop(now + 0.24);
      return;
    }

    if (pad === 'hihat_closed' || pad === 'hihat_open') {
      const dur = pad === 'hihat_closed' ? 0.065 : 0.42;
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = pad === 'hihat_closed' ? 7600 : 6200;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.5, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(master);
      n.start(now);
      n.stop(now + dur + 0.02);
      return;
    }

    if (pad === 'tom_high' || pad === 'tom_mid' || pad === 'tom_floor') {
      const f0 = pad === 'tom_high' ? 172 : pad === 'tom_mid' ? 126 : 86;
      const f1 = pad === 'tom_high' ? 72 : pad === 'tom_mid' ? 52 : 36;
      const dur = pad === 'tom_high' ? 0.28 : pad === 'tom_mid' ? 0.35 : 0.44;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, now + dur);
      g.gain.setValueAtTime(0.75, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + dur + 0.02);
      return;
    }

    if (pad === 'crash' || pad === 'ride') {
      const dur = pad === 'crash' ? 1.3 : 0.95;
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = pad === 'crash' ? 'highpass' : 'bandpass';
      bp.frequency.value = pad === 'crash' ? 3800 : 7800;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(pad === 'crash' ? 0.55 : 0.35, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
      n.connect(bp);
      bp.connect(ng);
      ng.connect(master);
      n.start(now);
      n.stop(now + dur + 0.04);

      if (pad === 'ride') {
        const ping = ctx.createOscillator();
        const pg = ctx.createGain();
        ping.type = 'sine';
        ping.frequency.value = 840;
        pg.gain.setValueAtTime(0.32, now);
        pg.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
        ping.connect(pg);
        pg.connect(master);
        ping.start(now);
        ping.stop(now + 0.92);
      }
    }
  }

  public playGuitarNote(
    freq: number,
    tone: 'clean' | 'overdrive' | 'metal' | 'ambient' = 'clean',
    delaySec = 0,
  ): void {
    const env = this.ensureContext();
    if (!env) return;
    const { ctx, master } = env;
    const t0 = ctx.currentTime + delaySec;

    const osc = ctx.createOscillator();
    osc.type = tone === 'clean' || tone === 'ambient' ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(freq, t0);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const cutoff = tone === 'metal' ? 4200 : tone === 'overdrive' ? 2800 : tone === 'ambient' ? 1800 : 2200;
    filter.frequency.setValueAtTime(cutoff, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.4), t0 + (tone === 'ambient' ? 1.8 : 1.1));
    filter.Q.value = tone === 'metal' ? 4.5 : 1.4;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(tone === 'clean' ? 0.34 : 0.24, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + (tone === 'ambient' ? 2.1 : 1.35));

    osc.connect(filter);
    filter.connect(g);
    g.connect(master);
    if (tone === 'ambient' && this.delayNode) g.connect(this.delayNode);
    osc.start(t0);
    osc.stop(t0 + (tone === 'ambient' ? 2.2 : 1.4));
  }

  public playHarpNote(midi: number, timbre: 'laser' | 'acoustic' | 'synth' = 'laser'): void {
    const env = this.ensureContext();
    if (!env) return;
    const { ctx, master } = env;
    const now = ctx.currentTime;
    const freq = midiToFreq(midi);

    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();

    if (timbre === 'laser') {
      osc.type = 'sawtooth';
      sub.type = 'sine';
      sub.frequency.value = freq * 0.5;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(9000, freq * 8), now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(220, freq * 1.2), now + 0.85);
      filter.Q.value = 5.5;
    } else if (timbre === 'synth') {
      osc.type = 'triangle';
      sub.type = 'square';
      sub.frequency.value = freq * 2;
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq * 3, now);
      filter.Q.value = 3.0;
    } else {
      osc.type = 'sine';
      sub.type = 'triangle';
      sub.frequency.value = freq * 2;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(freq * 4, now);
    }

    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 1.9);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(g);
    g.connect(master);
    if (this.delayNode) g.connect(this.delayNode);
    osc.start(now);
    sub.start(now);
    osc.stop(now + 2.0);
    sub.stop(now + 2.0);
  }

  public playXylophoneNote(freq: number): void {
    const env = this.ensureContext();
    if (!env) return;
    const { ctx, master } = env;
    const now = ctx.currentTime;

    const out = ctx.createGain();
    out.gain.setValueAtTime(0.001, now);
    out.gain.linearRampToValueAtTime(0.62, now + 0.002);
    out.gain.exponentialRampToValueAtTime(0.0008, now + 1.15);

    const o1 = ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(freq, now);
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(freq * 3.92, now);
    const o2g = ctx.createGain();
    o2g.gain.setValueAtTime(0.26, now);
    o2g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    o1.connect(out);
    o2.connect(o2g);
    o2g.connect(out);
    out.connect(master);
    o1.start(now);
    o2.start(now);
    o1.stop(now + 1.2);
    o2.stop(now + 0.26);
  }

  public playViolinNote(freq: number): void {
    const env = this.ensureContext();
    if (!env) return;
    const { ctx, master } = env;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);

    // Subtle vibrato LFO
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 5.4;
    lfoGain.gain.value = freq * 0.012;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq * 2.2, now);
    bp.Q.value = 1.6;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.14);
    g.gain.setValueAtTime(0.28, now + 0.65);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 1.35);

    osc.connect(bp);
    bp.connect(g);
    g.connect(master);
    if (this.delayNode) g.connect(this.delayNode);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 1.4);
    lfo.stop(now + 1.4);
  }

  public playSaxNote(freq: number): void {
    const env = this.ensureContext();
    if (!env) return;
    const { ctx, master } = env;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(freq * 4.5, now);
    lp.frequency.exponentialRampToValueAtTime(freq * 2.0, now + 0.55);
    lp.Q.value = 3.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.36, now + 0.045);
    g.gain.setValueAtTime(0.26, now + 0.42);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.95);

    osc.connect(lp);
    lp.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 1.0);
  }

  public playTurntableScratch(): void {
    const env = this.ensureContext();
    if (!env) return;
    const { ctx, master } = env;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.22);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 2.0;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(bp);
    bp.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.26);
  }
}

export const instrumentAudio = new StudioInstrumentAudioEngine();
