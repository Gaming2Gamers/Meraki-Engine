/**
 * Deterministic Unit Test Suite for Meraki Genesis Forge ∞ Frontier Upgrades
 *
 * Run directly via:
 *   npx tsx src/__tests__/frontierUpgrades.test.ts
 *
 * Covers all 3 clean-room production modules:
 *  1. `src/audio/jsfxrProceduralSfx.ts` (Public Domain jsfxr synthesis, presets, Base58, WebAudio fallback)
 *  2. `src/materials/proceduralPbrNodes.ts` (MIT Material-Maker procedural nodes, 4 bespoke PBR presets, DataTexture disposal)
 *  3. `src/utils/blueprintEdgesQa.ts` (MIT sketch-to-3d blueprint edge reveal + unrender auto-framing QA metrics)
 */

import * as THREE from 'three';
import {
  createPresetParams,
  decodeBase58,
  decodeSfxPresetBase58,
  DEFAULT_SFX_SAMPLE_RATE,
  encodeBase58,
  encodeSfxPresetBase58,
  MERAKI_SFX_PRESET_IDS,
  MerakiProceduralSfxPlayer,
  mutateSfxParams,
  synthesizeSfxPcm,
  toWebAudioBuffer,
  type JsfxrParams,
  type JsfxrWaveType,
} from '../audio/jsfxrProceduralSfx';
import {
  bakeProceduralPbrPreset,
  blendMasks,
  brushedAnisotropic,
  createProceduralPbrTextureBundle,
  fbmNoise,
  heightToNormalMap,
  hexGrid,
  PROCEDURAL_PBR_PRESET_IDS,
  twillWeave,
  voronoiCracks,
  type MaskBlendMode,
} from '../materials/proceduralPbrNodes';
import {
  BLUEPRINT_STYLES,
  buildBlueprintEdgesOverlay,
  buildFramingQaJsonReport,
  createFramingCoverageReport,
  evaluateFramingCoverage,
} from '../utils/blueprintEdgesQa';

interface CheckRecord {
  name: string;
  passed: boolean;
  details: string;
}

const results: CheckRecord[] = [];

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function assertClose(actual: number, expected: number, tolerance: number, label: string): void {
  assert(
    Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${expected} ± ${tolerance}, got ${actual}`,
  );
}

async function runCheck(name: string, fn: () => Promise<string> | string): Promise<void> {
  const t0 = performance.now();
  try {
    const details = await fn();
    const ms = (performance.now() - t0).toFixed(1);
    results.push({ name, passed: true, details: `${details} (${ms} ms)` });
    console.log(`[PASS] ${name} — ${details} (${ms} ms)`);
  } catch (err) {
    const ms = (performance.now() - t0).toFixed(1);
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, details: `${msg} (${ms} ms)` });
    console.error(`[FAIL] ${name} — ${msg} (${ms} ms)`);
  }
}

function assertFiniteClampedPcm(samples: Float32Array, label: string): void {
  assert(samples.length >= 64, `${label}: expected >= 64 samples, got ${samples.length}`);
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    assert(Number.isFinite(s), `${label}: non-finite sample at index ${i} (${s})`);
    assert(s >= -1 && s <= 1, `${label}: sample out of [-1, 1] at index ${i} (${s})`);
  }
}

function assertScalarFieldIn01(field: Float32Array, expectedLen: number, label: string): void {
  assert(field.length === expectedLen, `${label}: length ${field.length} !== ${expectedLen}`);
  for (let i = 0; i < field.length; i += 1) {
    const v = field[i];
    assert(Number.isFinite(v), `${label}: non-finite value at ${i} (${v})`);
    assert(v >= 0 && v <= 1, `${label}: out-of-range value at ${i} (${v})`);
  }
}

function assertUnitNormalsRgba(normalRgba: Uint8Array, width: number, height: number, label: string): void {
  const expectedLen = width * height * 4;
  assert(normalRgba.length === expectedLen, `${label}: normal RGBA length ${normalRgba.length} !== ${expectedLen}`);
  let maxLenErr = 0;
  for (let i = 0; i < expectedLen; i += 4) {
    const r = normalRgba[i];
    const g = normalRgba[i + 1];
    const b = normalRgba[i + 2];
    const a = normalRgba[i + 3];
    assert(a === 255, `${label}: alpha must be 255 at pixel ${i / 4}, got ${a}`);
    assert(b >= 128, `${label}: normal Z must point outward (B >= 128) at pixel ${i / 4}, got ${b}`);

    const nx = (r / 255) * 2 - 1;
    const ny = (g / 255) * 2 - 1;
    const nz = (b / 255) * 2 - 1;
    const len = Math.hypot(nx, ny, nz);
    const err = Math.abs(len - 1.0);
    if (err > maxLenErr) maxLenErr = err;
    assert(err < 0.03, `${label}: non-unit normal at pixel ${i / 4}: len=${len.toFixed(4)} (${r},${g},${b})`);
  }
}

function computeSeamWrapRatio(field: Float32Array, w: number, h: number): { uRatio: number; vRatio: number } {
  let uSeamDiff = 0;
  let uInteriorDiff = 0;
  for (let y = 0; y < h; y += 1) {
    const row = y * w;
    uSeamDiff += Math.abs(field[row] - field[row + w - 1]);
    uInteriorDiff += Math.abs(field[row + Math.floor(w / 2)] - field[row + Math.floor(w / 2) - 1]);
  }
  let vSeamDiff = 0;
  let vInteriorDiff = 0;
  const midY = Math.floor(h / 2);
  for (let x = 0; x < w; x += 1) {
    vSeamDiff += Math.abs(field[x] - field[(h - 1) * w + x]);
    vInteriorDiff += Math.abs(field[midY * w + x] - field[(midY - 1) * w + x]);
  }
  return {
    uRatio: uSeamDiff / Math.max(1e-6, uInteriorDiff),
    vRatio: vSeamDiff / Math.max(1e-6, vInteriorDiff),
  };
}

export async function runFrontierUpgradesSuite(): Promise<{ passed: number; failed: number }> {
  results.length = 0;
  console.log('=== Meraki Genesis Forge ∞ Frontier Upgrades Unit Test Suite ===');

  // -------------------------------------------------------------------------
  // 1. jsfxrProceduralSfx: All 6 Meraki presets + 5 waveforms + determinism
  // -------------------------------------------------------------------------
  await runCheck('1. jsfxr: all 6 Meraki presets synthesize finite clamped 44.1kHz PCM deterministically', () => {
    const summaries: string[] = [];
    for (const presetId of MERAKI_SFX_PRESET_IDS) {
      const a = synthesizeSfxPcm(presetId);
      const b = synthesizeSfxPcm(presetId);

      assert(a.sampleRate === DEFAULT_SFX_SAMPLE_RATE, `${presetId}: expected 44100 Hz`);
      assertFiniteClampedPcm(a.samples, presetId);
      assert(a.peakAbs > 0.02, `${presetId}: expected audible peakAbs > 0.02, got ${a.peakAbs}`);
      assert(a.rms > 0.001, `${presetId}: expected non-silent rms > 0.001, got ${a.rms}`);
      assert(a.samples.length === b.samples.length, `${presetId}: non-deterministic buffer length`);

      for (let i = 0; i < a.samples.length; i += 1) {
        assert(a.samples[i] === b.samples[i], `${presetId}: non-deterministic sample at ${i}`);
      }
      summaries.push(`${presetId}(${(a.durationSec * 1000).toFixed(0)}ms,peak=${a.peakAbs.toFixed(2)})`);
    }
    return summaries.join(', ');
  });

  // -------------------------------------------------------------------------
  // 2. jsfxrProceduralSfx: All 5 waveforms + adversarial extreme parameters
  // -------------------------------------------------------------------------
  await runCheck('2. jsfxr: all 5 waveforms + adversarial NaN/Inf/extreme filter stability', () => {
    const waves: readonly JsfxrWaveType[] = ['square', 'sawtooth', 'sine', 'noise', 'metallic'];
    const waveRms: number[] = [];

    for (const waveType of waves) {
      const synth = synthesizeSfxPcm({
        waveType,
        baseFreq: 0.45,
        envAttack: 0.02,
        envSustain: 0.14,
        envPunch: 0.35,
        envDecay: 0.18,
        envRelease: 0.08,
        freqRamp: -0.1,
        vibStrength: 0.15,
        vibSpeed: 0.4,
        duty: 0.35,
        dutyRamp: 0.12,
        lpfFreq: 0.72,
        lpfResonance: 0.45,
        hpfFreq: 0.08,
        soundVol: 0.6,
        seed: 0xbeef0001,
      });
      assertFiniteClampedPcm(synth.samples, `wave:${waveType}`);
      assert(synth.peakAbs > 0.02, `wave:${waveType} expected audible output`);
      waveRms.push(synth.rms);
    }

    // Adversarial NaN / Infinity / zero-envelope / max-resonance stress
    const hostile = synthesizeSfxPcm({
      waveType: 'metallic',
      envAttack: Number.NaN,
      envSustain: Number.POSITIVE_INFINITY,
      envDecay: -10,
      envRelease: 0,
      baseFreq: Number.NaN,
      freqRamp: 999,
      freqDramp: -999,
      lpfFreq: 0.0001,
      lpfRamp: 1.0,
      lpfResonance: 1.0,
      hpfFreq: 1.0,
      hpfRamp: 1.0,
      phaOffset: -1.0,
      phaRamp: 1.0,
      soundVol: 100.0,
      sampleRate: 22050,
      seed: Number.NaN,
    });
    assertFiniteClampedPcm(hostile.samples, 'adversarial');

    const zeroEnv = synthesizeSfxPcm({
      waveType: 'square',
      envAttack: 0,
      envSustain: 0,
      envDecay: 0,
      envRelease: 0,
      soundVol: 0.5,
    });
    assertFiniteClampedPcm(zeroEnv.samples, 'zeroEnv');

    // Mutation determinism
    const base = createPresetParams('forge_chime');
    const m1 = mutateSfxParams(base, 0.12, 777);
    const m2 = mutateSfxParams(base, 0.12, 777);
    const m3 = mutateSfxParams(base, 0.12, 778);
    assert(m1.baseFreq === m2.baseFreq && m1.duty === m2.duty, 'mutateSfxParams must be deterministic for same seed');
    assert(m1.baseFreq !== m3.baseFreq, 'mutateSfxParams must vary across distinct seeds');

    return `5 waveforms verified (avgRMS=${(waveRms.reduce((a, b) => a + b, 0) / waveRms.length).toFixed(3)}), hostile & zero-env buffers 100% finite/clamped`;
  });

  // -------------------------------------------------------------------------
  // 3. jsfxrProceduralSfx: Base58 round-trip, CRC integrity & headless WebAudio helper
  // -------------------------------------------------------------------------
  await runCheck('3. jsfxr: Base58 raw & preset round-trip, CRC rejection & headless/mock WebAudio', () => {
    // Raw Base58 edge cases
    const rawCases: readonly Uint8Array[] = [
      new Uint8Array([]),
      new Uint8Array([0, 0, 0]),
      new Uint8Array([0, 1, 255]),
      new Uint8Array([1, 0, 42, 128, 255, 0]),
    ];
    for (const raw of rawCases) {
      const enc = encodeBase58(raw);
      const dec = decodeBase58(enc);
      assert(dec.length === raw.length, `Base58 raw length mismatch for [${Array.from(raw).join(',')}]`);
      for (let i = 0; i < raw.length; i += 1) {
        assert(dec[i] === raw[i], `Base58 raw byte mismatch at ${i}`);
      }
    }

    let invalidCharThrew = false;
    try {
      decodeBase58('0OIlInvalid');
    } catch {
      invalidCharThrew = true;
    }
    assert(invalidCharThrew, 'decodeBase58 must reject ambiguous/invalid chars (0/O/I/l)');

    // Full preset Base58 round-trip for every Meraki preset
    const numericKeys: ReadonlyArray<Exclude<keyof JsfxrParams, 'waveType' | 'sampleRate' | 'seed'>> = [
      'envAttack',
      'envSustain',
      'envPunch',
      'envDecay',
      'envRelease',
      'baseFreq',
      'freqLimit',
      'freqRamp',
      'freqDramp',
      'vibStrength',
      'vibSpeed',
      'arpMod',
      'arpSpeed',
      'duty',
      'dutyRamp',
      'repeatSpeed',
      'phaOffset',
      'phaRamp',
      'lpfFreq',
      'lpfRamp',
      'lpfResonance',
      'hpfFreq',
      'hpfRamp',
      'soundVol',
    ];

    for (const presetId of MERAKI_SFX_PRESET_IDS) {
      const orig = createPresetParams(presetId);
      const b58 = encodeSfxPresetBase58(orig);
      assert(/^[1-9A-HJ-NP-Za-km-z]+$/.test(b58), `${presetId}: non-Base58 char in "${b58}"`);
      const decoded = decodeSfxPresetBase58(b58);
      assert(decoded.waveType === orig.waveType, `${presetId}: waveType mismatch`);
      assert(decoded.sampleRate === orig.sampleRate, `${presetId}: sampleRate mismatch`);
      assert(decoded.seed === orig.seed, `${presetId}: seed mismatch`);
      for (const k of numericKeys) {
        assertClose(decoded[k], orig[k], 5e-5, `${presetId}.${k}`);
      }
    }

    // Tampered checksum rejection
    const validEncoded = encodeSfxPresetBase58('kintsugi_weld');
    const lastChar = validEncoded[validEncoded.length - 1];
    const flippedChar = lastChar === '2' ? '3' : '2';
    const tampered = validEncoded.slice(0, -1) + flippedChar;
    let crcRejected = false;
    try {
      decodeSfxPresetBase58(tampered);
    } catch {
      crcRejected = true;
    }
    assert(crcRejected, 'Tampered Base58 preset must fail CRC-16 checksum');

    // Headless Node graceful no-op
    const headlessPlayer = new MerakiProceduralSfxPlayer();
    assert(headlessPlayer.playPreset('forge_chime') === false, 'Headless player must safely no-op returning false');
    headlessPlayer.dispose();

    // Mock WebAudio context integration & caching
    let startedCount = 0;
    const mockDest = {} as AudioNode;
    const mockCtx = {
      state: 'running',
      currentTime: 0,
      destination: mockDest,
      resume: async () => {},
      close: async () => {},
      createBuffer: (_channels: number, length: number, sampleRate: number) => {
        const ch0 = new Float32Array(length);
        return {
          length,
          sampleRate,
          numberOfChannels: 1,
          getChannelData: () => ch0,
        } as unknown as AudioBuffer;
      },
      createBufferSource: () => ({
        buffer: null as AudioBuffer | null,
        connect: () => {},
        start: () => {
          startedCount += 1;
        },
      }),
      createGain: () => ({
        gain: { setValueAtTime: () => {} },
        connect: () => {},
      }),
    } as unknown as AudioContext;

    const synthBuf = synthesizeSfxPcm('snap_click');
    const webBuf = toWebAudioBuffer(mockCtx, synthBuf);
    assert(webBuf.length === synthBuf.samples.length, 'toWebAudioBuffer sample count mismatch');

    const mockPlayer = new MerakiProceduralSfxPlayer({ audioContext: mockCtx });
    assert(mockPlayer.playPreset('snap_click') === true, 'Mock WebAudio playPreset should return true');
    assert(mockPlayer.playPreset('snap_click') === true, 'Second playPreset should hit cache');
    assert(mockPlayer.getCachedBufferCount() === 1, 'Expected exactly 1 cached AudioBuffer for repeated preset');
    assert(startedCount === 2, `Expected 2 AudioBufferSourceNode starts, got ${startedCount}`);
    mockPlayer.muted = true;
    assert(mockPlayer.playPreset('forge_chime') === false, 'Muted player must return false');
    mockPlayer.dispose();
    assert(mockPlayer.getCachedBufferCount() === 0, 'dispose() must clear AudioBuffer cache');

    return `6 presets Base58 round-tripped (<5e-5 err), CRC-16 tamper rejected, headless no-op & cached WebAudio OK`;
  });

  // -------------------------------------------------------------------------
  // 4. proceduralPbrNodes: Tileable primitives, blendMasks & flat/curved unit normals
  // -------------------------------------------------------------------------
  await runCheck('4. PBR Nodes: tileable primitives, all 8 blend modes & unit-length Sobel normals', () => {
    const size = 64;
    const total = size * size;

    const fbm = fbmNoise({ width: size, height: size, period: 4, octaves: 4, seed: 1001 });
    assertScalarFieldIn01(fbm, total, 'fbmNoise');
    const fbmSeam = computeSeamWrapRatio(fbm, size, size);
    assert(fbmSeam.uRatio < 2.5 && fbmSeam.vRatio < 2.5, `fbmNoise seam discontinuity: U=${fbmSeam.uRatio.toFixed(2)}, V=${fbmSeam.vRatio.toFixed(2)}`);

    const vor = voronoiCracks({ width: size, height: size, cells: 5, seed: 2002 });
    assertScalarFieldIn01(vor.edgeDistance, total, 'voronoi.edgeDistance');
    assertScalarFieldIn01(vor.cellId, total, 'voronoi.cellId');
    assertScalarFieldIn01(vor.crackMask, total, 'voronoi.crackMask');
    const vorSeam = computeSeamWrapRatio(vor.edgeDistance, size, size);
    assert(vorSeam.uRatio < 2.5 && vorSeam.vRatio < 2.5, `voronoi seam discontinuity: U=${vorSeam.uRatio.toFixed(2)}, V=${vorSeam.vRatio.toFixed(2)}`);

    const brushed = brushedAnisotropic({ width: size, height: size, direction: 'horizontal', seed: 3003 });
    assertScalarFieldIn01(brushed, total, 'brushedAnisotropic');

    const hex = hexGrid({ width: size, height: size, cols: 6, rows: 6, seed: 4004 });
    assertScalarFieldIn01(hex.edgeMask, total, 'hexGrid.edgeMask');
    assertScalarFieldIn01(hex.cellHeight, total, 'hexGrid.cellHeight');
    assertScalarFieldIn01(hex.cellId, total, 'hexGrid.cellId');
    const hexSeam = computeSeamWrapRatio(hex.cellHeight, size, size);
    assert(hexSeam.uRatio < 2.5 && hexSeam.vRatio < 2.5, `hexGrid seam discontinuity: U=${hexSeam.uRatio.toFixed(2)}, V=${hexSeam.vRatio.toFixed(2)}`);

    const weave = twillWeave({ width: size, height: size, tiles: 4, seed: 5005 });
    assertScalarFieldIn01(weave.height, total, 'twillWeave.height');
    assertScalarFieldIn01(weave.warpMask, total, 'twillWeave.warpMask');

    // All 8 blend modes
    const modes: readonly MaskBlendMode[] = ['mix', 'add', 'multiply', 'screen', 'max', 'min', 'subtract', 'overlay'];
    const maskA = new Float32Array([0.2, 0.5, 0.8, 1.0]);
    const maskB = new Float32Array([0.6, 0.5, 0.4, 0.9]);
    for (const mode of modes) {
      const blended = blendMasks(maskA, maskB, mode, 0.5);
      assertScalarFieldIn01(blended, 4, `blendMasks:${mode}`);
    }
    const mixCheck = blendMasks(new Float32Array([0.2]), new Float32Array([0.8]), 'mix', 0.5);
    assertClose(mixCheck[0], 0.5, 1e-6, 'blendMasks:mix(0.2,0.8,0.5)');

    // Flat heightmap -> exact (128, 128, 255, 255) outward +Z normal
    const flatHeight = new Float32Array(16 * 16).fill(0.5);
    const flatNormal = heightToNormalMap(flatHeight, 16, 16, 3.0);
    for (let i = 0; i < flatNormal.length; i += 4) {
      assert(
        flatNormal[i] === 128 &&
          flatNormal[i + 1] === 128 &&
          flatNormal[i + 2] === 255 &&
          flatNormal[i + 3] === 255,
        `Flat heightmap must emit (128,128,255,255), got (${flatNormal[i]},${flatNormal[i + 1]},${flatNormal[i + 2]},${flatNormal[i + 3]})`,
      );
    }

    // Sloped Voronoi heightmap -> strictly unit-length normals
    const vorNormal = heightToNormalMap(vor.edgeDistance, size, size, 3.5);
    assertUnitNormalsRgba(vorNormal, size, size, 'voronoiNormal');

    return `fbm/voronoi/brushed/hex/twill tileable (wrap ratios <2.5x), 8 blend modes & unit Sobel normals verified`;
  });

  // -------------------------------------------------------------------------
  // 5. proceduralPbrNodes: All 4 bespoke presets + DataTexture factory & disposal
  // -------------------------------------------------------------------------
  await runCheck('5. PBR Nodes: 4 bespoke presets channel parity, DataTexture factory & disposal', () => {
    const size = 64;
    const expectedRgbaBytes = size * size * 4;

    for (const presetId of PROCEDURAL_PBR_PRESET_IDS) {
      const a = bakeProceduralPbrPreset(presetId, { size });
      const b = bakeProceduralPbrPreset(presetId, { size });

      assert(a.albedo.length === expectedRgbaBytes, `${presetId}: albedo size mismatch`);
      assert(a.normal.length === expectedRgbaBytes, `${presetId}: normal size mismatch`);
      assert(a.roughness.length === expectedRgbaBytes, `${presetId}: roughness size mismatch`);
      assert(a.metallic.length === expectedRgbaBytes, `${presetId}: metallic size mismatch`);
      assert(a.emissive.length === expectedRgbaBytes, `${presetId}: emissive size mismatch`);
      assertUnitNormalsRgba(a.normal, size, size, `${presetId}.normal`);

      // Determinism check across albedo & normal
      for (let i = 0; i < expectedRgbaBytes; i += 1) {
        assert(a.albedo[i] === b.albedo[i], `${presetId}: non-deterministic albedo at ${i}`);
        assert(a.normal[i] === b.normal[i], `${presetId}: non-deterministic normal at ${i}`);
      }

      // Preset-specific physical sanity checks
      if (presetId === 'obsidian_kintsugi_gold') {
        let maxMetallic = 0;
        let goldEmissivePixels = 0;
        let obsidianPixels = 0;
        for (let i = 0; i < expectedRgbaBytes; i += 4) {
          if (a.metallic[i] > maxMetallic) maxMetallic = a.metallic[i];
          if (a.emissive[i] > 80 && a.emissive[i] > a.emissive[i + 2]) goldEmissivePixels += 1;
          if (a.albedo[i] < 35 && a.albedo[i + 1] < 40 && a.albedo[i + 2] < 55) obsidianPixels += 1;
        }
        assert(maxMetallic >= 210, `obsidian_kintsugi_gold: expected metallic gold veins >= 210, got ${maxMetallic}`);
        assert(goldEmissivePixels > 10, `obsidian_kintsugi_gold: expected gold emissive veins, got ${goldEmissivePixels}`);
        assert(obsidianPixels > size * size * 0.4, `obsidian_kintsugi_gold: expected dark obsidian plate majority`);
      } else if (presetId === 'brushed_titanium_cnc') {
        let sumMetal = 0;
        let maxEmissive = 0;
        for (let i = 0; i < expectedRgbaBytes; i += 4) {
          sumMetal += a.metallic[i];
          maxEmissive = Math.max(maxEmissive, a.emissive[i], a.emissive[i + 1], a.emissive[i + 2]);
        }
        assert(sumMetal / (size * size) > 200, 'brushed_titanium_cnc: expected high metallic mean > 200');
        assert(maxEmissive === 0, 'brushed_titanium_cnc: expected zero emissive');
      } else if (presetId === 'anodized_cyan_alloy') {
        let sumR = 0;
        let sumB = 0;
        let cyanEmissivePixels = 0;
        for (let i = 0; i < expectedRgbaBytes; i += 4) {
          sumR += a.albedo[i];
          sumB += a.albedo[i + 2];
          if (a.emissive[i + 2] > 40) cyanEmissivePixels += 1;
        }
        assert(sumB > sumR * 2.5, 'anodized_cyan_alloy: expected strong #0095ff cyan blue-channel dominance');
        assert(cyanEmissivePixels > 10, 'anodized_cyan_alloy: expected cyan seam emissive traces');
      }

      // Three.js DataTexture bundle & disposal lifecycle
      const bundle = createProceduralPbrTextureBundle(a, { maxAnisotropy: 8 });
      assert(bundle.albedoMap.isDataTexture === true, `${presetId}: albedoMap must be DataTexture`);
      assert(bundle.albedoMap.colorSpace === THREE.SRGBColorSpace, `${presetId}: albedoMap colorSpace must be sRGB`);
      assert(bundle.normalMap.colorSpace === THREE.NoColorSpace, `${presetId}: normalMap must be linear NoColorSpace`);
      assert(bundle.roughnessMap.wrapS === THREE.RepeatWrapping, `${presetId}: roughnessMap must tile`);
      assert(bundle.metallicMap.wrapT === THREE.RepeatWrapping, `${presetId}: metallicMap must tile`);

      const mat = bundle.createStandardMaterial();
      assert(mat.map === bundle.albedoMap && mat.normalMap === bundle.normalMap, `${presetId}: material maps unwired`);
      mat.dispose();

      let disposedTexEvents = 0;
      const onDispose = () => {
        disposedTexEvents += 1;
      };
      bundle.albedoMap.addEventListener('dispose', onDispose);
      bundle.normalMap.addEventListener('dispose', onDispose);
      bundle.roughnessMap.addEventListener('dispose', onDispose);
      bundle.metallicMap.addEventListener('dispose', onDispose);
      bundle.emissiveMap.addEventListener('dispose', onDispose);

      bundle.dispose();
      bundle.dispose(); // Idempotent double-dispose check
      assert(bundle.isDisposed === true, `${presetId}: bundle.isDisposed must be true`);
      assert(disposedTexEvents === 5, `${presetId}: expected 5 DataTexture dispose events, got ${disposedTexEvents}`);
    }

    return `4 bespoke presets (${PROCEDURAL_PBR_PRESET_IDS.join(', ')}) deterministic RGBA + DataTexture disposal OK`;
  });

  // -------------------------------------------------------------------------
  // 6. blueprintEdgesQa: EdgesGeometry overlay, reveal progression & disposal
  // -------------------------------------------------------------------------
  await runCheck('6. Blueprint Edges: EdgesGeometry extraction, staged reveal [0..1] & clean disposal', () => {
    const parent = new THREE.Group();
    const boxGeo = new THREE.BoxGeometry(1, 2, 1);
    const boxMesh = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial());
    boxMesh.position.set(0, 1, 0);
    parent.add(boxMesh);

    const overlay = buildBlueprintEdgesOverlay(parent, {
      thresholdAngleDeg: 15,
      style: 'obsidian_gold',
      includeConstructionBox: true,
      revealProgress: 0,
      sortMode: 'bottom_to_top',
    });

    assert(overlay.totalSegmentCount === 12, `Unit box must emit 12 edges, got ${overlay.totalSegmentCount}`);
    assert(overlay.lineSegments.isLineSegments === true, 'Expected THREE.LineSegments');
    assert(overlay.constructionBox !== null, 'Expected construction box wireframe');
    assert(
      overlay.lineSegments.material.color.getHexString() === BLUEPRINT_STYLES.obsidian_gold.lineHex.slice(1).toLowerCase(),
      'Expected obsidian_gold #d4af37 line color',
    );

    // Monotonic staged reveal with strictly even gl.LINES vertex counts
    let prevDrawCount = -1;
    for (const p of [0, 0.1, 0.25, 0.5, 0.75, 1.0]) {
      const clamped = overlay.setRevealProgress(p);
      assertClose(clamped, p, 1e-9, `reveal(${p})`);
      const count = overlay.lineSegments.geometry.drawRange.count;
      assert(count % 2 === 0, `drawRange.count must be even at p=${p}, got ${count}`);
      assert(count >= prevDrawCount, `drawRange.count must be monotonically non-decreasing at p=${p}`);
      prevDrawCount = count;
    }
    assert(overlay.lineSegments.geometry.drawRange.count === 24, 'At p=1.0 all 24 edge vertices must be active');
    assert(overlay.setRevealProgress(Number.NaN) === 0, 'NaN reveal must clamp to 0');
    assert(overlay.lineSegments.visible === false, 'At p=0 lineSegments must hide cleanly');

    // Threshold sensitivity check on SphereGeometry
    const sphereGeo = new THREE.SphereGeometry(1, 12, 8);
    const fineSphere = buildBlueprintEdgesOverlay(sphereGeo, { thresholdAngleDeg: 1, includeConstructionBox: false });
    const coarseSphere = buildBlueprintEdgesOverlay(sphereGeo, { thresholdAngleDeg: 60, includeConstructionBox: false });
    assert(
      fineSphere.totalSegmentCount > coarseSphere.totalSegmentCount,
      `Expected threshold 1° (${fineSphere.totalSegmentCount}) > threshold 60° (${coarseSphere.totalSegmentCount})`,
    );
    fineSphere.dispose();
    coarseSphere.dispose();
    sphereGeo.dispose();

    // Disposal & parent detachment verification
    parent.add(overlay.group);
    assert(overlay.group.parent === parent, 'Overlay should attach cleanly to parent');

    let disposeEvents = 0;
    const countDispose = () => {
      disposeEvents += 1;
    };
    overlay.lineSegments.geometry.addEventListener('dispose', countDispose);
    overlay.lineSegments.material.addEventListener('dispose', countDispose);
    overlay.constructionBox.geometry.addEventListener('dispose', countDispose);
    overlay.constructionBox.material.addEventListener('dispose', countDispose);

    overlay.dispose();
    overlay.dispose(); // Idempotent double-dispose
    assert(overlay.isDisposed === true, 'overlay.isDisposed must be true after dispose()');
    assert(overlay.group.parent === null, 'dispose() must detach overlay group from parent');
    assert(disposeEvents === 4, `Expected 4 GPU dispose events (edge+box geo/mat), got ${disposeEvents}`);

    boxGeo.dispose();
    (boxMesh.material as THREE.Material).dispose();

    return '12-edge box, monotonic even-vertex staged reveal [0..1], threshold filtering & 4-resource disposal verified';
  });

  // -------------------------------------------------------------------------
  // 7. blueprintEdgesQa: Framing coverage math, sweet spot self-heal, ortho & zero-alloc
  // -------------------------------------------------------------------------
  await runCheck('7. Framing QA: exact NDC fill %, clipping detection, 45–75% ideal distance & zero-alloc reuse', () => {
    const cam = new THREE.PerspectiveCamera(50, 1.0, 0.1, 100);
    const unitBox = new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5));

    // 7A. Empty box -> invalid_bounds FAIL
    const emptyRes = evaluateFramingCoverage(new THREE.Box3(), cam);
    assert(emptyRes.status === 'FAIL' && emptyRes.suggestedAction === 'invalid_bounds', 'Empty Box3 must return FAIL/invalid_bounds');

    // 7B. Too close -> clipped & dolly_out
    cam.position.set(0, 0, 0.8);
    cam.lookAt(0, 0, 0);
    const tooClose = evaluateFramingCoverage(unitBox, cam);
    assert(tooClose.clippedAny === true, 'Camera inside/too-close to cube must flag clipping');
    assert(tooClose.status === 'FAIL', 'Clipped framing must be FAIL');
    assert(tooClose.suggestedAction === 'dolly_out', `Expected dolly_out, got ${tooClose.suggestedAction}`);

    // 7C. Too far -> under-filled & dolly_in
    cam.position.set(0, 0, 22);
    cam.lookAt(0, 0, 0);
    const tooFar = evaluateFramingCoverage(unitBox, cam);
    assert(tooFar.clippedAny === false, 'Far cube must not clip');
    assert(tooFar.viewportFillPct < 20, `Expected <20% fill at 22m, got ${tooFar.viewportFillPct.toFixed(2)}%`);
    assert(tooFar.status === 'FAIL' && tooFar.suggestedAction === 'dolly_in', 'Far cube must return FAIL/dolly_in');

    // 7D. Behind camera -> clippedNear FAIL
    cam.position.set(0, 0, -5);
    cam.lookAt(0, 0, -10);
    const behind = evaluateFramingCoverage(unitBox, cam);
    assert(behind.clippedNear === true && behind.clippedAny === true && behind.status === 'FAIL', 'Behind-camera box must flag clippedNear/FAIL');

    // 7E. Exact closed-form self-healing distance check -> lands dead-on 60.0%
    cam.position.set(0, 0, tooFar.recommendedDistanceM);
    cam.lookAt(0, 0, 0);
    const ideal = evaluateFramingCoverage(unitBox, cam);
    assert(ideal.clippedAny === false, 'Ideal distance must not clip');
    assert(ideal.withinSweetSpot === true, 'Ideal distance must be within 45–75% sweet spot');
    assert(ideal.status === 'PASS' && ideal.suggestedAction === 'hold', `Expected PASS/hold, got ${ideal.status}/${ideal.suggestedAction}`);
    assertClose(ideal.viewportFillPct, 60.0, 0.05, 'Exact unit-cube fill at recommendedDistanceM');
    assertClose(ideal.distanceScaleFactor, 1.0, 1e-4, 'distanceScaleFactor at ideal distance');

    // 7F. Oblique 3/4 view on non-cubic robotic chassis (16:9 widescreen)
    const wideCam = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 200);
    const chassisBox = new THREE.Box3(new THREE.Vector3(-0.9, 0, -0.35), new THREE.Vector3(0.9, 0.9, 0.35));
    const chassisCenter = chassisBox.getCenter(new THREE.Vector3());
    const viewDir = new THREE.Vector3(1, 0.55, 1.15).normalize();
    wideCam.position.copy(chassisCenter).addScaledVector(viewDir, 12);
    wideCam.lookAt(chassisCenter);
    const obliqueBefore = evaluateFramingCoverage(chassisBox, wideCam);
    wideCam.position.copy(chassisCenter).addScaledVector(viewDir, obliqueBefore.recommendedDistanceM);
    wideCam.lookAt(chassisCenter);
    const obliqueAfter = evaluateFramingCoverage(chassisBox, wideCam);
    assert(
      obliqueAfter.status === 'PASS' &&
        obliqueAfter.withinSweetSpot &&
        !obliqueAfter.clippedAny &&
        obliqueAfter.viewportFillPct >= 45 &&
        obliqueAfter.viewportFillPct <= 75,
      `Oblique 3/4 self-heal expected 45–75% PASS, got ${obliqueAfter.viewportFillPct.toFixed(2)}% (${obliqueAfter.status})`,
    );

    // 7G. OrthographicCamera zoom recommendation check
    const orthoCam = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 50);
    orthoCam.position.set(0, 0, 10);
    orthoCam.lookAt(0, 0, 0);
    const orthoBefore = evaluateFramingCoverage(unitBox, orthoCam);
    assert(orthoBefore.recommendedOrthoZoom !== null && orthoBefore.recommendedOrthoZoom > 0, 'Ortho camera must compute recommendedOrthoZoom');
    orthoCam.zoom = orthoBefore.recommendedOrthoZoom;
    orthoCam.updateProjectionMatrix();
    const orthoAfter = evaluateFramingCoverage(unitBox, orthoCam);
    assert(orthoAfter.status === 'PASS', `Ortho self-heal expected PASS, got ${orthoAfter.status}`);
    assertClose(orthoAfter.viewportFillPct, 60.0, 0.1, 'Ortho ideal zoom fill %');

    // 7H. Zero-allocation reusable `out` object invariance across 2,000 repeated calls
    const reusable = createFramingCoverageReport();
    let lastFill = -1;
    for (let iter = 0; iter < 2000; iter += 1) {
      const ref = evaluateFramingCoverage(chassisBox, wideCam, undefined, reusable);
      assert(ref === reusable, 'evaluateFramingCoverage with `out` must return the exact same object reference');
      if (lastFill >= 0) {
        assert(ref.viewportFillPct === lastFill, 'Repeated framing evaluation must be strictly deterministic');
      }
      lastFill = ref.viewportFillPct;
    }

    // 7I. report.json serialization check & naming hygiene check
    const jsonReport = buildFramingQaJsonReport(obliqueAfter, 'gemmai_openarm_chassis');
    const serialized = JSON.stringify(jsonReport);
    assert(jsonReport.schema === 'meraki.framing_qa.v1' && jsonReport.pass === true, 'JSON QA report must pass');
    assert(serialized.includes('viewportFillPct') && serialized.includes('recommendedDistanceM'), 'Serialized report.json missing fields');

    return `unit-cube ideal=${ideal.viewportFillPct.toFixed(2)}%, oblique 3/4 ideal=${obliqueAfter.viewportFillPct.toFixed(2)}%, ortho=${orthoAfter.viewportFillPct.toFixed(2)}%, 2000x zero-alloc reuse OK`;
  });

  const failed = results.filter((r) => !r.passed);
  const passedCount = results.length - failed.length;
  console.log(`\nSummary: ${passedCount}/${results.length} checks PASSED.`);
  if (failed.length > 0) {
    console.error('Meraki frontier upgrades test suite FAILED:');
    for (const f of failed) {
      console.error(`  - ${f.name}: ${f.details}`);
    }
    const g = globalThis as { process?: { exitCode?: number } };
    if (g.process) {
      g.process.exitCode = 1;
    }
  }
  return { passed: passedCount, failed: failed.length };
}

runFrontierUpgradesSuite().catch((err: unknown) => {
  console.error('Fatal error in frontierUpgrades.test.ts:', err);
  const g = globalThis as { process?: { exitCode?: number } };
  if (g.process) {
    g.process.exitCode = 1;
  }
});
