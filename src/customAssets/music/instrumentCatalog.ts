import { makeCustomRecipe } from '../recipeHelper';
import { CustomParametricAssetDefinition } from '../types';
import {
  buildSaxophoneAsset,
  buildTurntableAsset,
  buildViolinAsset,
} from './bonusInstrumentsBuilders';
import {
  buildGuitarAsset,
  buildLaserHarpAsset,
  buildXylophoneAsset,
} from './guitarHarpXyloBuilders';
import {
  buildDrumKitAsset,
  buildUprightPianoAsset,
} from './pianoDrumBuilders';

export const MUSIC_INSTRUMENT_ASSET_IDS = [
  'inst_upright_piano_v1',
  'inst_drum_kit_v1',
  'inst_electric_guitar_v1',
  'inst_laser_harp_v1',
  'inst_xylophone_v1',
  'inst_violin_v1',
  'inst_saxophone_v1',
  'inst_dj_turntable_v1',
] as const;

export const MUSIC_INSTRUMENT_CUSTOM_ASSETS: CustomParametricAssetDefinition[] = [
  {
    id: 'inst_upright_piano_v1',
    shortLabel: 'Upright Piano',
    name: 'Rosewood Upright Piano (Playable)',
    category: 'Instruments & Synth',
    description:
      'Upgraded rosewood upright console piano with full 88-key (A0–C8) playable keyboard (52 white + 36 black instanced keys), 3 brass foot pedals, music desk with sheet music, removable front panel exposing the cast-iron gold harp plate, copper-wound strings, tuning pins & felt hammers, plus live harmonic Web Audio playback.',
    generate: buildUprightPianoAsset,
    generateThreeModuleBody: () => `
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.21, 0.34), new THREE.MeshPhysicalMaterial({ color: '#4a1811', roughness: 0.22, clearcoat: 0.85 }));
  body.position.y = 0.605;
  root.add(body);
  const keys = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 0.28), new THREE.MeshStandardMaterial({ color: '#faf9f2', roughness: 0.18 }));
  keys.position.set(0, 0.72, 0.25);
  root.add(keys);
  const update = () => {};`,
    presets: [
      {
        id: 'piano_rosewood',
        label: 'Rosewood Lacquer',
        recipe: makeCustomRecipe({
          customAssetId: 'inst_upright_piano_v1',
          presetId: 'piano_rosewood',
          name: 'Rosewood Upright Piano',
          seed: 7101,
          geometryParams: { finish: 0 },
          baseColor: '#4a1811',
          accentColor: '#e5bf58',
          roughness: 0.22,
          metalness: 0.06,
          colliderStrategy: 'obb',
          massKg: 215,
          foleyProfile: 'hollow_wood',
          baseFreqHz: 262,
        }),
      },
      {
        id: 'piano_ebony',
        label: 'Concert Ebony Gloss',
        recipe: makeCustomRecipe({
          customAssetId: 'inst_upright_piano_v1',
          presetId: 'piano_ebony',
          name: 'Concert Ebony Upright Piano',
          seed: 7102,
          geometryParams: { finish: 1 },
          baseColor: '#15171c',
          accentColor: '#e5bf58',
          roughness: 0.14,
          metalness: 0.08,
          colliderStrategy: 'obb',
          massKg: 225,
          foleyProfile: 'hollow_wood',
          baseFreqHz: 262,
        }),
      },
      {
        id: 'piano_walnut',
        label: 'Warm Walnut Satin',
        recipe: makeCustomRecipe({
          customAssetId: 'inst_upright_piano_v1',
          presetId: 'piano_walnut',
          name: 'Warm Walnut Upright Piano',
          seed: 7103,
          geometryParams: { finish: 2 },
          baseColor: '#6b4226',
          accentColor: '#d4af37',
          roughness: 0.34,
          metalness: 0.04,
          colliderStrategy: 'obb',
          massKg: 210,
          foleyProfile: 'hollow_wood',
          baseFreqHz: 262,
        }),
      },
    ],
    sliders: [
      {
        key: 'finish',
        label: 'Cabinet Finish',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: 'Rosewood' },
          { value: 1, label: 'Ebony' },
          { value: 2, label: 'Walnut' },
        ],
      },
    ],
  },
  {
    id: 'inst_drum_kit_v1',
    shortLabel: 'Acoustic Drums',
    name: 'Stage Acoustic Drum Kit (Playable)',
    category: 'Instruments & Synth',
    description:
      '5-piece acoustic drum kit featuring 22" bass kick drum with pedal & custom logo head, 14" chrome snare, high & mid rack toms, 16" floor tom, hi-hat, crash, and ride cymbals on tripod chrome stands. Click any drum/cymbal or hit Play Groove for live Web Audio percussion.',
    generate: buildDrumKitAsset,
    generateThreeModuleBody: () => `
  const kick = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.44, 24), new THREE.MeshPhysicalMaterial({ color: '#8d1c24', roughness: 0.22, clearcoat: 0.9 }));
  kick.rotation.x = Math.PI / 2;
  kick.position.y = 0.295;
  root.add(kick);
  const update = () => {};`,
    presets: [
      {
        id: 'drums_cherry',
        label: 'Cherry Lacquer Rock Kit',
        recipe: makeCustomRecipe({
          customAssetId: 'inst_drum_kit_v1',
          presetId: 'drums_cherry',
          name: 'Cherry Acoustic Drum Kit',
          seed: 7201,
          geometryParams: { finish: 0 },
          baseColor: '#8d1c24',
          accentColor: '#d4dce6',
          roughness: 0.22,
          metalness: 0.14,
          colliderStrategy: 'obb',
          massKg: 48,
          foleyProfile: 'metal_clang',
          baseFreqHz: 110,
        }),
      },
      {
        id: 'drums_midnight',
        label: 'Midnight Navy Jazz Kit',
        recipe: makeCustomRecipe({
          customAssetId: 'inst_drum_kit_v1',
          presetId: 'drums_midnight',
          name: 'Midnight Jazz Drum Kit',
          seed: 7202,
          geometryParams: { finish: 1 },
          baseColor: '#1c2b4a',
          accentColor: '#d6b05c',
          roughness: 0.24,
          metalness: 0.16,
          colliderStrategy: 'obb',
          massKg: 44,
          foleyProfile: 'metal_clang',
          baseFreqHz: 120,
        }),
      },
      {
        id: 'drums_arctic',
        label: 'Arctic White Stage Kit',
        recipe: makeCustomRecipe({
          customAssetId: 'inst_drum_kit_v1',
          presetId: 'drums_arctic',
          name: 'Arctic Stage Drum Kit',
          seed: 7203,
          geometryParams: { finish: 2 },
          baseColor: '#e6e8ec',
          accentColor: '#d4dce6',
          roughness: 0.2,
          metalness: 0.12,
          colliderStrategy: 'obb',
          massKg: 46,
          foleyProfile: 'metal_clang',
          baseFreqHz: 115,
        }),
      },
    ],
    sliders: [
      {
        key: 'finish',
        label: 'Shell Lacquer',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: 'Cherry' },
          { value: 1, label: 'Midnight' },
          { value: 2, label: 'Arctic' },
        ],
      },
    ],
  },
  {
    id: 'inst_electric_guitar_v1',
    shortLabel: '6-String Guitar',
    name: '6-String Guitar & Stand (Playable)',
    category: 'Instruments & Synth',
    description:
      'Sculpted double-cutaway electric & true-soundhole spruce dreadnought acoustic guitar resting on a steel A-frame stand. Includes pickups, tremolo bridge, whammy bar, 22-fret neck with inlays, 6 chrome tuners, vibrating clickable strings, chord strummer, and 4 Web Audio amp tones.',
    generate: buildGuitarAsset,
    generateThreeModuleBody: () => `
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.048), new THREE.MeshPhysicalMaterial({ color: '#9e3e1c', roughness: 0.18, clearcoat: 0.9 }));
  body.position.y = 0.28;
  root.add(body);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.025), new THREE.MeshStandardMaterial({ color: '#c8a274', roughness: 0.45 }));
  neck.position.y = 0.72;
  root.add(neck);
  const update = () => {};`,
    presets: [
      {
        id: 'guitar_sunburst',
        label: 'Sunburst Electric',
        recipe: makeCustomRecipe({
          customAssetId: 'inst_electric_guitar_v1',
          presetId: 'guitar_sunburst',
          name: 'Sunburst Electric Guitar',
          seed: 7301,
          geometryParams: { style: 0 },
          baseColor: '#9e3e1c',
          accentColor: '#dce4ee',
          roughness: 0.18,
          metalness: 0.08,
          colliderStrategy: 'obb',
          massKg: 4.4,
          foleyProfile: 'hollow_wood',
          baseFreqHz: 196,
        }),
      },
      {
        id: 'guitar_cyber',
        label: 'Neon Cyber Electric',
        recipe: makeCustomRecipe({
          customAssetId: 'inst_electric_guitar_v1',
          presetId: 'guitar_cyber',
          name: 'Neon Cyber Electric Guitar',
          seed: 7302,
          geometryParams: { style: 1 },
          baseColor: '#151923',
          accentColor: '#00d9ff',
          roughness: 0.18,
          metalness: 0.3,
          colliderStrategy: 'obb',
          massKg: 4.2,
          foleyProfile: 'metal_clang',
          baseFreqHz: 220,
        }),
      },
      {
        id: 'guitar_acoustic',
        label: 'Spruce Dreadnought Acoustic',
        recipe: makeCustomRecipe({
          customAssetId: 'inst_electric_guitar_v1',
          presetId: 'guitar_acoustic',
          name: 'Spruce Dreadnought Guitar',
          seed: 7303,
          geometryParams: { style: 2 },
          baseColor: '#b87c44',
          accentColor: '#4b2316',
          roughness: 0.36,
          metalness: 0.04,
          colliderStrategy: 'obb',
          massKg: 3.1,
          foleyProfile: 'hollow_wood',
          baseFreqHz: 165,
        }),
      },
    ],
    sliders: [
      {
        key: 'style',
        label: 'Guitar Body Style',
        min: 0,
        max: 2,
        step: 1,
        options: [
          { value: 0, label: 'Sunburst' },
          { value: 1, label: 'Cyber Neon' },
          { value: 2, label: 'Acoustic' },
        ],
      },
    ],
  },
  {
    id: 'inst_laser_harp_v1',
    shortLabel: 'Laser Harp',
    name: 'Celestial Laser Harp (Playable)',
    category: 'Instruments & Synth',
    description:
      'Futuristic curved anodized graphite & chrome harp projecting 12 glowing volumetric optical laser strings. Preserves all 4 scales (Celestial Major, Cyber Minor, Japanese Hirajoshi, Synthwave Neo), 3 timbres (Laser, Acoustic, Synth), 5 glow colors, and stereo-delay Auto-Arpeggiator.',
    generate: buildLaserHarpAsset,
    generateThreeModuleBody: () => `
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.08, 0.34), new THREE.MeshStandardMaterial({ color: '#1a2130', metalness: 0.88, roughness: 0.26 }));
  base.position.y = 0.04;
  root.add(base);
  const update = () => {};`,
    presets: [
      {
        id: 'harp_cyan',
        label: 'Celestial Cyan',
        recipe: makeCustomRecipe({
          customAssetId: 'inst_laser_harp_v1',
          presetId: 'harp_cyan',
          name: 'Celestial Cyan Laser Harp',
          seed: 7401,
          geometryParams: { colorIndex: 0, scaleIndex: 0 },
          baseColor: '#1a2130',
          accentColor: '#38bdf8',
          roughness: 0.26,
          metalness: 0.88,
          colliderStrategy: 'obb',
          massKg: 26,
          foleyProfile: 'metal_clang',
          baseFreqHz: 523,
        }),
      },
      {
        id: 'harp_purple',
        label: 'Synthwave Violet',
        recipe: makeCustomRecipe({
          customAssetId: 'inst_laser_harp_v1',
          presetId: 'harp_purple',
          name: 'Synthwave Violet Laser Harp',
          seed: 7402,
          geometryParams: { colorIndex: 1, scaleIndex: 3 },
          baseColor: '#1a2130',
          accentColor: '#a855f7',
          roughness: 0.26,
          metalness: 0.88,
          colliderStrategy: 'obb',
          massKg: 26,
          foleyProfile: 'metal_clang',
          baseFreqHz: 440,
        }),
      },
      {
        id: 'harp_rose',
        label: 'Hirajoshi Rose',
        recipe: makeCustomRecipe({
          customAssetId: 'inst_laser_harp_v1',
          presetId: 'harp_rose',
          name: 'Hirajoshi Rose Laser Harp',
          seed: 7403,
          geometryParams: { colorIndex: 2, scaleIndex: 2 },
          baseColor: '#1a2130',
          accentColor: '#f43f5e',
          roughness: 0.26,
          metalness: 0.88,
          colliderStrategy: 'obb',
          massKg: 26,
          foleyProfile: 'metal_clang',
          baseFreqHz: 494,
        }),
      },
    ],
    sliders: [
      {
        key: 'colorIndex',
        label: 'Laser Color',
        min: 0,
        max: 4,
        step: 1,
        options: [
          { value: 0, label: 'Cyan' },
          { value: 1, label: 'Purple' },
          { value: 2, label: 'Rose' },
          { value: 3, label: 'Emerald' },
          { value: 4, label: 'Amber' },
        ],
      },
      {
        key: 'scaleIndex',
        label: 'Musical Scale',
        min: 0,
        max: 3,
        step: 1,
        options: [
          { value: 0, label: 'Celestial' },
          { value: 1, label: 'Cyber Min' },
          { value: 2, label: 'Hirajoshi' },
          { value: 3, label: 'Synthwave' },
        ],
      },
    ],
  },
  {
    id: 'inst_xylophone_v1',
    shortLabel: 'Xylophone',
    name: 'Concert Rainbow Xylophone (Playable)',
    category: 'Instruments & Synth',
    description:
      'Trapezoidal hardwood resonator box with 8 vibrant rainbow keys (C5–C6), tubular brass Helmholtz resonators, brass pin rivets, resting mallets, bouncy mallet-strike animations, and live Web Audio marimba/xylophone synthesis.',
    generate: buildXylophoneAsset,
    generateThreeModuleBody: () => `
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.18, 0.32), new THREE.MeshStandardMaterial({ color: '#75492c', roughness: 0.45 }));
  frame.position.y = 0.09;
  root.add(frame);
  const update = () => {};`,
    presets: [
      {
        id: 'xylo_concert',
        label: 'Rainbow Concert C5–C6',
        recipe: makeCustomRecipe({
          customAssetId: 'inst_xylophone_v1',
          presetId: 'xylo_concert',
          name: 'Concert Rainbow Xylophone',
          seed: 7501,
          geometryParams: {},
          baseColor: '#75492c',
          accentColor: '#d8b454',
          roughness: 0.42,
          metalness: 0.06,
          colliderStrategy: 'obb',
          massKg: 6.4,
          foleyProfile: 'hollow_wood',
          baseFreqHz: 523,
        }),
      },
    ],
    sliders: [],
  },
  {
    id: 'inst_violin_v1',
    shortLabel: 'Violin & Bow',
    name: 'Orchestral Violin & Bow (Playable)',
    category: 'Instruments & Synth',
    description:
      'Glossy amber-varnished waisted violin body with true carved CW f-hole apertures, ebony fingerboard, chinrest, tailpiece, scroll headstock with tuning pegs, maple bridge, resting pernambuco bow, and bowed vibrato Web Audio strings (G3–E5).',
    generate: buildViolinAsset,
    generateThreeModuleBody: () => `
  const v = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.38, 0.05), new THREE.MeshPhysicalMaterial({ color: '#9c451a', roughness: 0.2, clearcoat: 0.95 }));
  v.position.y = 0.26;
  root.add(v);
  const update = () => {};`,
    presets: [
      {
        id: 'violin_amber',
        label: 'Amber Spruce & Bow',
        recipe: makeCustomRecipe({
          customAssetId: 'inst_violin_v1',
          presetId: 'violin_amber',
          name: 'Orchestral Amber Violin',
          seed: 7601,
          geometryParams: {},
          baseColor: '#9c451a',
          accentColor: '#e0c091',
          roughness: 0.2,
          metalness: 0.06,
          colliderStrategy: 'obb',
          massKg: 1.4,
          foleyProfile: 'hollow_wood',
          baseFreqHz: 440,
        }),
      },
    ],
    sliders: [],
  },
  {
    id: 'inst_saxophone_v1',
    shortLabel: 'Tenor Sax',
    name: 'Jazz Tenor Brass Saxophone (Playable)',
    category: 'Instruments & Synth',
    description:
      'Golden-lacquered conical brass tenor saxophone with swept U-bow, flared bell, S-neck crook, ebonite mouthpiece, mother-of-pearl key touchpieces, tripod stand, and warm formant-filtered Web Audio reed notes.',
    generate: buildSaxophoneAsset,
    generateThreeModuleBody: () => `
  const s = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.03, 0.65, 16), new THREE.MeshPhysicalMaterial({ color: '#dfb14b', metalness: 0.96, roughness: 0.14 }));
  s.position.y = 0.45;
  root.add(s);
  const update = () => {};`,
    presets: [
      {
        id: 'sax_brass',
        label: 'Gold Lacquer Tenor',
        recipe: makeCustomRecipe({
          customAssetId: 'inst_saxophone_v1',
          presetId: 'sax_brass',
          name: 'Jazz Tenor Brass Saxophone',
          seed: 7701,
          geometryParams: {},
          baseColor: '#dfb14b',
          accentColor: '#f3f1ea',
          roughness: 0.14,
          metalness: 0.96,
          colliderStrategy: 'obb',
          massKg: 4.8,
          foleyProfile: 'metal_clang',
          baseFreqHz: 294,
        }),
      },
    ],
    sliders: [],
  },
  {
    id: 'inst_dj_turntable_v1',
    shortLabel: 'DJ Turntable',
    name: 'Studio DJ Turntable (Interactive)',
    category: 'Instruments & Synth',
    description:
      'Direct-drive anodized aluminum turntable with spinning 12" black vinyl record, custom procedural sleeve label, curved S-shaped chrome tonearm, pitch fader slot, clickable Start/Stop switch, 33/45 RPM toggle, and vinyl scratch synth.',
    generate: buildTurntableAsset,
    generateThreeModuleBody: () => `
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.056, 0.36), new THREE.MeshStandardMaterial({ color: '#c4cbd4', metalness: 0.72, roughness: 0.34 }));
  deck.position.y = 0.044;
  root.add(deck);
  const update = () => {};`,
    presets: [
      {
        id: 'tt_silver',
        label: 'Anodized Silver Direct-Drive',
        recipe: makeCustomRecipe({
          customAssetId: 'inst_dj_turntable_v1',
          presetId: 'tt_silver',
          name: 'Studio DJ Turntable',
          seed: 7801,
          geometryParams: {},
          baseColor: '#c4cbd4',
          accentColor: '#22d3ee',
          roughness: 0.34,
          metalness: 0.72,
          colliderStrategy: 'obb',
          massKg: 11.2,
          foleyProfile: 'metal_clang',
          baseFreqHz: 180,
        }),
      },
    ],
    sliders: [],
  },
];
