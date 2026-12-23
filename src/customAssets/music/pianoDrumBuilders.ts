import * as THREE from 'three';
import {
  AssetInteractiveBridge,
  GeneratedAssetHandle,
  InstrumentOverlaySnapshot,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import {
  DrumPadId,
  instrumentAudio,
  midiToNoteName,
} from './instrumentAudio';
import {
  addBox,
  addCylinder,
  addTube,
  createCanvasTexture,
  createSheetMusicTexture,
  createWoodGrainTexture,
  safeMerge,
} from './instrumentShared';

// ──────────────────────────────────────────────────────────────────────────
// 1. ROSEWOOD UPRIGHT PIANO (upgraded from user's rosewood-upright-piano-3d.zip)
// ──────────────────────────────────────────────────────────────────────────
const PIANO_FINISHES = [
  { id: 'rosewood', label: 'Rosewood Lacquer', base: '#4a1811', grain: '#260a06', rough: 0.22, coat: 0.85 },
  { id: 'ebony', label: 'Concert Ebony', base: '#15171c', grain: '#090b0f', rough: 0.14, coat: 1.0 },
  { id: 'walnut', label: 'Warm Walnut', base: '#6b4226', grain: '#3c2110', rough: 0.34, coat: 0.45 },
];

export function buildUprightPianoAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const finishIdx = Math.max(0, Math.min(2, Math.round(recipe.geometryParams.finish ?? 0)));
  const finish = PIANO_FINISHES[finishIdx];
  const root = new THREE.Group();
  root.name = 'RosewoodUprightPiano';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const woodTex = createWoodGrainTexture(finish.base, finish.grain, recipe.seed);
  if (woodTex) track(woodTex);
  const woodMat = track(
    new THREE.MeshPhysicalMaterial({
      color: finish.base,
      ...(woodTex ? { map: woodTex } : {}),
      roughness: finish.rough,
      metalness: 0.05,
      clearcoat: finish.coat,
      clearcoatRoughness: 0.12,
    }),
  );
  const brassMat = track(
    new THREE.MeshStandardMaterial({ color: '#e5bf58', roughness: 0.18, metalness: 0.92 }),
  );
  const ironHarpMat = track(
    new THREE.MeshStandardMaterial({ color: '#c49d3e', roughness: 0.36, metalness: 0.8 }),
  );
  const copperStrMat = track(
    new THREE.MeshStandardMaterial({ color: '#c9783e', roughness: 0.28, metalness: 0.9 }),
  );
  const feltMat = track(
    new THREE.MeshStandardMaterial({ color: '#9f1d24', roughness: 0.92, metalness: 0.0 }),
  );
  const soundboardMat = track(
    new THREE.MeshStandardMaterial({ color: '#c8a36c', roughness: 0.65, metalness: 0.02 }),
  );
  const whiteKeyMat = track(
    new THREE.MeshPhysicalMaterial({ color: '#faf9f2', roughness: 0.18, clearcoat: 0.7 }),
  );
  const blackKeyMat = track(
    new THREE.MeshStandardMaterial({ color: '#17191f', roughness: 0.28, metalness: 0.08 }),
  );

  const W = 1.48;
  const H = 1.21;
  const D = 0.34;
  const Y_KEY = 0.72;
  const keybedDepth = 0.28;

  const woodGeos: THREE.BufferGeometry[] = [];
  const brassGeos: THREE.BufferGeometry[] = [];
  const harpGeos: THREE.BufferGeometry[] = [];
  const strGeos: THREE.BufferGeometry[] = [];
  const feltGeos: THREE.BufferGeometry[] = [];
  const sbGeos: THREE.BufferGeometry[] = [];

  // Rear cabinet core & vertical side panels
  addBox(woodGeos, W, H, D * 0.45, 0, H * 0.5, -D * 0.28); // back frame
  addBox(woodGeos, 0.06, H, D, -W * 0.5 + 0.03, H * 0.5, 0); // left side cheek
  addBox(woodGeos, 0.06, H, D, W * 0.5 - 0.03, H * 0.5, 0); // right side cheek
  addBox(woodGeos, W + 0.04, 0.045, D + 0.05, 0, H - 0.022, 0.01); // top lid crown
  addBox(woodGeos, W, 0.1, D * 0.85, 0, 0.05, 0); // toe kick plinth
  // Lower kneeboard
  addBox(woodGeos, W - 0.12, Y_KEY - 0.14, 0.035, 0, (Y_KEY + 0.06) * 0.5, D * 0.38);

  // Keybed shelf, cheek blocks & turned console legs with brass caster cups
  addBox(woodGeos, W + 0.02, 0.08, keybedDepth, 0, Y_KEY - 0.02, D * 0.5 + keybedDepth * 0.5 - 0.06);
  addBox(woodGeos, 0.09, 0.16, keybedDepth, -W * 0.5 + 0.045, Y_KEY + 0.07, D * 0.5 + keybedDepth * 0.5 - 0.06);
  addBox(woodGeos, 0.09, 0.16, keybedDepth, W * 0.5 - 0.045, Y_KEY + 0.07, D * 0.5 + keybedDepth * 0.5 - 0.06);
  for (const sx of [-1, 1]) {
    const lx = sx * (W * 0.5 - 0.07);
    const lz = D * 0.5 + keybedDepth - 0.1;
    addBox(woodGeos, 0.065, Y_KEY - 0.06, 0.065, lx, (Y_KEY - 0.06) * 0.5 + 0.03, lz);
    addCylinder(brassGeos, 0.036, 0.042, 0.03, 12, lx, 0.015, lz);
    // Rear brass casters
    addCylinder(brassGeos, 0.028, 0.028, 0.03, 10, lx, 0.015, -D * 0.35, 0, 0, Math.PI / 2);
  }
  // 3 iconic brass foot pedals (Soft, Sostenuto, Sustain)
  for (const px of [-0.14, 0, 0.14]) {
    addBox(brassGeos, 0.038, 0.016, 0.15, px, 0.09, D * 0.5 + 0.04);
    addCylinder(brassGeos, 0.012, 0.012, 0.09, 8, px, 0.08, D * 0.44);
  }
  // Recessed dark keyslip / fallboard backing behind keys so no see-through gap appears
  addBox(woodGeos, W - 0.14, 0.11, 0.04, 0, Y_KEY + 0.055, D * 0.5 + 0.008);
  // Red wool keybed strip nestled right along back edge of white keys
  addBox(feltGeos, W - 0.2, 0.012, 0.016, 0, Y_KEY + 0.049, D * 0.5 + 0.018);
  // Brass fallboard lid hinges
  for (const hx of [-0.46, 0, 0.46]) {
    addBox(brassGeos, 0.05, 0.012, 0.018, hx, Y_KEY + 0.112, D * 0.5 - 0.004);
  }

  // Removable front panel (slides forward +Z on Explode to reveal strings & cast-iron harp!)
  const frontPanelGroup = new THREE.Group();
  frontPanelGroup.name = 'PianoFrontPanel';
  const fpGeos: THREE.BufferGeometry[] = [];
  addBox(fpGeos, W - 0.12, H - Y_KEY - 0.14, 0.032, 0, Y_KEY + 0.1 + (H - Y_KEY - 0.14) * 0.5, D * 0.42);
  // Music desk rail
  addBox(fpGeos, 0.72, 0.024, 0.07, 0, Y_KEY + 0.145, D * 0.47);
  const fpMerged = safeMerge(fpGeos);
  if (fpMerged) {
    const fpm = new THREE.Mesh(track(fpMerged), woodMat);
    fpm.castShadow = true;
    fpm.receiveShadow = true;
    frontPanelGroup.add(fpm);
  }
  // Printed sheet music resting on music desk
  const sheetTex = createSheetMusicTexture();
  if (sheetTex) track(sheetTex);
  const sheetMat = track(
    new THREE.MeshStandardMaterial({
      color: '#faf5e6',
      ...(sheetTex ? { map: sheetTex } : {}),
      roughness: 0.85,
    }),
  );
  const sheetMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.26, 0.004)), sheetMat);
  sheetMesh.position.set(0, Y_KEY + 0.27, D * 0.465);
  sheetMesh.rotation.x = -0.16;
  sheetMesh.receiveShadow = true;
  frontPanelGroup.add(sheetMesh);
  root.add(frontPanelGroup);

  // Internal acoustic anatomy: spruce soundboard, gold cast-iron harp, 44 overstrung strings & animated hammers
  addBox(sbGeos, W - 0.14, H - 0.18, 0.018, 0, H * 0.52, -0.02);
  addBox(harpGeos, W - 0.16, 0.08, 0.03, 0, H - 0.16, 0.02); // pinblock bar
  addBox(harpGeos, 0.04, H - 0.28, 0.028, -0.32, H * 0.5, 0.015, 0, 0, -0.16);
  addBox(harpGeos, 0.04, H - 0.28, 0.028, 0.24, H * 0.5, 0.015, 0, 0, -0.16);
  const steelStrMat = track(
    new THREE.MeshStandardMaterial({ color: '#dce4ee', roughness: 0.22, metalness: 0.94 }),
  );
  const steelStrGeos: THREE.BufferGeometry[] = [];
  // 16 thick copper-wound overstrung bass strings angled right-down
  for (let i = 0; i < 16; i++) {
    const x0 = -0.58 + i * 0.028;
    addCylinder(strGeos, 0.0028, 0.0028, H - 0.28, 5, x0 + 0.1, H * 0.52, 0.043, 0, 0, -0.34);
  }
  // 28 crisp steel treble strings crossing beneath bass
  for (let i = 0; i < 28; i++) {
    const x0 = -0.14 + i * 0.027;
    addCylinder(steelStrGeos, 0.0014, 0.0014, H - 0.28, 5, x0 + 0.02, H * 0.52, 0.031, 0, 0, -0.06);
  }
  // Hammer rail & 52 animated wool felt hammers linked to white keys!
  addBox(feltGeos, W - 0.22, 0.026, 0.038, 0, Y_KEY + 0.255, 0.095);
  const hammerGeo = track(new THREE.BoxGeometry(0.014, 0.032, 0.038));
  hammerGeo.translate(0, 0.018, -0.014);
  const hammerHeadMat = track(
    new THREE.MeshStandardMaterial({ color: '#f3eee2', roughness: 0.92, metalness: 0.0 }),
  );
  const hammerInst = new THREE.InstancedMesh(hammerGeo, hammerHeadMat, 52);
  hammerInst.name = 'PianoHammers';
  // Brass tuning pins (double row)
  for (let i = 0; i < 26; i++) {
    addCylinder(brassGeos, 0.0032, 0.0032, 0.028, 6, -0.6 + i * 0.048, H - 0.145, 0.046, Math.PI / 2, 0, 0);
    addCylinder(brassGeos, 0.0032, 0.0032, 0.028, 6, -0.58 + i * 0.048, H - 0.175, 0.046, Math.PI / 2, 0, 0);
  }

  // Merge static buckets
  const addMerged = (geos: THREE.BufferGeometry[], mat: THREE.Material, name: string, shadow = false) => {
    const mGeo = safeMerge(geos);
    if (!mGeo) return;
    const mesh = new THREE.Mesh(track(mGeo), mat);
    mesh.name = name;
    if (shadow) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    root.add(mesh);
  };
  addMerged(woodGeos, woodMat, 'PianoCabinet', true);
  addMerged(brassGeos, brassMat, 'PianoBrassHardware', true);
  addMerged(harpGeos, ironHarpMat, 'CastIronHarpPlate', true);
  addMerged(strGeos, copperStrMat, 'PianoBassStrings');
  addMerged(steelStrGeos, steelStrMat, 'PianoTrebleStrings');
  addMerged(feltGeos, feltMat, 'PianoHammerRail', true);
  addMerged(sbGeos, soundboardMat, 'SpruceSoundboard', true);
  root.add(hammerInst);

  // Full 88-Key Playable Upright Piano Keyboard (A0=21 .. C8=108: 52 white + 36 black keys)
  // Using 2 InstancedMeshes keeps all 88 real keys at just 2 draw calls!
  const kbGroup = new THREE.Group();
  kbGroup.name = 'PianoKeyboard';
  const kbZ = D * 0.5 + 0.105;
  kbGroup.position.set(0, Y_KEY + 0.036, kbZ);

  const isBlackSemitone = (midi: number) => {
    const s = midi % 12;
    return s === 1 || s === 3 || s === 6 || s === 8 || s === 10;
  };
  const whiteMidis: number[] = [];
  const blackEntries: Array<{ midi: number; x: number }> = [];
  const whitePitch = 0.0242; // 52 * 0.0242 = 1.258m (snug inside ±0.65m cheek blocks!)
  const whiteW = whitePitch - 0.0018;
  const whiteH = 0.024;
  const whiteL = 0.165;
  const blackW = 0.0132;
  const blackH = 0.028;
  const blackL = 0.102;
  const totalWidth = 52 * whitePitch;
  const startX = -totalWidth * 0.5 + whitePitch * 0.5;

  let wIdx = 0;
  for (let midi = 21; midi <= 108; midi++) {
    if (!isBlackSemitone(midi)) {
      whiteMidis.push(midi);
      wIdx++;
    } else {
      // Black key sits cleanly between previous white key and next white key
      const prevWhiteX = startX + (wIdx - 1) * whitePitch;
      blackEntries.push({ midi, x: prevWhiteX + whitePitch * 0.5 });
    }
  }

  const whiteGeo = track(new THREE.BoxGeometry(whiteW, whiteH, whiteL));
  const blackGeo = track(new THREE.BoxGeometry(blackW, blackH, blackL));

  const whiteInst = new THREE.InstancedMesh(whiteGeo, whiteKeyMat, whiteMidis.length);
  whiteInst.name = 'PianoWhiteKeys';
  whiteInst.userData.pianoKeyGroup = 'white';
  whiteInst.castShadow = true;
  whiteInst.receiveShadow = true;

  const blackInst = new THREE.InstancedMesh(blackGeo, blackKeyMat, blackEntries.length);
  blackInst.name = 'PianoBlackKeys';
  blackInst.userData.pianoKeyGroup = 'black';
  blackInst.castShadow = true;
  blackInst.receiveShadow = true;

  const keyDips = new Map<number, number>();
  const dummyMat = new THREE.Matrix4();
  const hammerQuat = new THREE.Quaternion();
  const hammerPos = new THREE.Vector3();
  const hammerScale = new THREE.Vector3(1, 1, 1);
  const hammerEuler = new THREE.Euler();
  const updateKeyboardMatrices = (computeSpheres = false) => {
    for (let i = 0; i < whiteMidis.length; i++) {
      const midi = whiteMidis[i];
      const dip = keyDips.get(midi) ?? 0;
      dummyMat.makeTranslation(startX + i * whitePitch, -dip * 0.011, 0);
      whiteInst.setMatrixAt(i, dummyMat);
      // Swing corresponding internal hammer toward the strings when key is pressed
      hammerPos.set(startX + i * whitePitch, Y_KEY + 0.19, 0.088);
      hammerEuler.set(-dip * 0.48, 0, 0);
      hammerQuat.setFromEuler(hammerEuler);
      dummyMat.compose(hammerPos, hammerQuat, hammerScale);
      hammerInst.setMatrixAt(i, dummyMat);
    }
    whiteInst.instanceMatrix.needsUpdate = true;
    hammerInst.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < blackEntries.length; i++) {
      const b = blackEntries[i];
      const dip = keyDips.get(b.midi) ?? 0;
      dummyMat.makeTranslation(b.x, 0.018 - dip * 0.01, -0.032);
      blackInst.setMatrixAt(i, dummyMat);
    }
    blackInst.instanceMatrix.needsUpdate = true;

    if (computeSpheres) {
      whiteInst.computeBoundingSphere();
      blackInst.computeBoundingSphere();
      hammerInst.computeBoundingSphere();
    }
  };
  updateKeyboardMatrices(true);

  kbGroup.add(whiteInst);
  kbGroup.add(blackInst);
  root.add(kbGroup);

  let lastNote = 'Ready · Full 88 Keys (A0–C8)';
  let sustainOn = true;
  let lastChordIdx = 0;
  const playMidi = (midi: number) => {
    if (midi < 21 || midi > 108) return;
    instrumentAudio.playPianoNote(midi, sustainOn ? 0.9 : 0.72);
    keyDips.set(midi, 1);
    lastNote = `Played ${midiToNoteName(midi)} (${midi})`;
  };

  const getOverlayState = (): InstrumentOverlaySnapshot => ({
    kind: 'instrument',
    instrumentId: 'upright_piano',
    title: 'Rosewood Upright Piano',
    subtitle: `${finish.label} · Full 88 Keys (A0–C8) + Harp`,
    primaryMode: sustainOn ? 'Sustain ON' : 'Dry',
    lastEvent: lastNote,
    autoPlaying: false,
    quickButtons: [
      { id: 'c4', label: 'C4', action: 'note', payload: '60' },
      { id: 'e4', label: 'E4', action: 'note', payload: '64' },
      { id: 'g4', label: 'G4', action: 'note', payload: '67' },
      { id: 'a4', label: 'A4', action: 'note', payload: '69' },
      { id: 'c5', label: 'C5', action: 'note', payload: '72' },
      { id: 'd5', label: 'D5', action: 'note', payload: '74' },
      { id: 'e5', label: 'E5', action: 'note', payload: '76' },
      { id: 'c6', label: 'C6', action: 'note', payload: '84' },
    ],
    secondaryButtons: [
      { id: 'chord', label: 'Play Chord', action: 'chord' },
      { id: 'sustain', label: sustainOn ? 'Sustain: ON' : 'Sustain: OFF', action: 'toggle_sustain' },
    ],
    hintText: 'Click any of the 88 keys or drag Explode for harp & hammers',
  });

  const interactiveBridge: AssetInteractiveBridge = {
    getState: getOverlayState,
    dispatchAction: (action, payload) => {
      if (action === 'note' && payload) {
        playMidi(Number(payload));
        return { toast: lastNote };
      }
      if (action === 'chord') {
        const chords = [
          [60, 64, 67, 72],
          [65, 69, 72, 77],
          [67, 71, 74, 79],
          [69, 72, 76, 81],
        ];
        const ch = chords[lastChordIdx % chords.length];
        lastChordIdx++;
        ch.forEach((m) => playMidi(m));
        lastNote = `Chord: ${ch.map(midiToNoteName).join(' ')}`;
        return { toast: lastNote };
      }
      if (action === 'toggle_sustain') {
        sustainOn = !sustainOn;
        lastNote = sustainOn ? 'Sustain pedal down' : 'Sustain pedal released';
        return { toast: lastNote };
      }
      return undefined;
    },
    handlePointerHit: (hit) => {
      const grp = hit.object.userData?.pianoKeyGroup;
      const instId = hit.instanceId;
      if (grp === 'white' && typeof instId === 'number' && whiteMidis[instId] !== undefined) {
        playMidi(whiteMidis[instId]);
        return { handled: true, toast: lastNote };
      }
      if (grp === 'black' && typeof instId === 'number' && blackEntries[instId] !== undefined) {
        playMidi(blackEntries[instId].midi);
        return { handled: true, toast: lastNote };
      }
      return { handled: false };
    },
  };

  const vrmAnchors: VrmAnchor[] = [
    { id: 'piano_hand_l', role: 'hand_grip_l', vrmBone: 'leftHand', label: 'Bass Keys', gripPose: 'pinch', position: [-0.24, Y_KEY + 0.08, kbZ + 0.04], rotationEuler: [0, 0, 0] },
    { id: 'piano_hand_r', role: 'hand_grip_r', vrmBone: 'rightHand', label: 'Treble Keys', gripPose: 'pinch', position: [0.24, Y_KEY + 0.08, kbZ + 0.04], rotationEuler: [0, 0, 0] },
    { id: 'piano_bench_sit', role: 'sit_bone', vrmBone: 'hips', label: 'Pianist Seat', gripPose: 'seated', position: [0, 0.5, kbZ + 0.45], rotationEuler: [0, Math.PI, 0] },
  ];

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt, _elapsed, explodeM) => {
      frontPanelGroup.position.z = explodeM * 0.65;
      let dirty = false;
      keyDips.forEach((val, midi) => {
        const next = Math.max(0, val - dt * 5.2);
        if (next === 0) keyDips.delete(midi);
        else keyDips.set(midi, next);
        dirty = true;
      });
      if (dirty) updateKeyboardMatrices();
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

// ──────────────────────────────────────────────────────────────────────────
// 2. STAGE ACOUSTIC DRUM KIT (upgraded from user's drums-3d.zip)
// ──────────────────────────────────────────────────────────────────────────
const DRUM_FINISHES = [
  { id: 'cherry', label: 'Cherry Lacquer', shell: '#8d1c24' },
  { id: 'midnight', label: 'Midnight Navy', shell: '#1c2b4a' },
  { id: 'arctic', label: 'Arctic White', shell: '#e6e8ec' },
];

export function buildDrumKitAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const finishIdx = Math.max(0, Math.min(2, Math.round(recipe.geometryParams.finish ?? 0)));
  const finish = DRUM_FINISHES[finishIdx];
  const root = new THREE.Group();
  root.name = 'AcousticDrumKit';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const shellMat = track(
    new THREE.MeshPhysicalMaterial({ color: finish.shell, roughness: 0.22, metalness: 0.14, clearcoat: 0.9 }),
  );
  const chromeMat = track(
    new THREE.MeshStandardMaterial({ color: '#d4dce6', roughness: 0.14, metalness: 0.95 }),
  );
  const headMat = track(
    new THREE.MeshStandardMaterial({ color: '#f3efe4', roughness: 0.62, metalness: 0.04 }),
  );
  const cymbalMat = track(
    new THREE.MeshStandardMaterial({ color: '#d6b05c', roughness: 0.2, metalness: 0.92 }),
  );
  const darkMat = track(
    new THREE.MeshStandardMaterial({ color: '#1b1f27', roughness: 0.72, metalness: 0.18 }),
  );

  // Kick front logo canvas
  const kickTex = createCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#181a20';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d4b05c';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MERAKI', w / 2, h / 2 - 6);
    ctx.fillStyle = '#d4b05c';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('STAGE CUSTOM', w / 2, h / 2 + 24);
  });
  if (kickTex) track(kickTex);
  const kickFrontMat = track(
    new THREE.MeshStandardMaterial({
      color: '#181a20',
      ...(kickTex ? { map: kickTex } : {}),
      roughness: 0.4,
      metalness: 0.1,
    }),
  );

  const chromeGeos: THREE.BufferGeometry[] = [];
  const darkGeos: THREE.BufferGeometry[] = [];
  const addTripodStand = (x: number, z: number, height: number) => {
    addCylinder(chromeGeos, 0.011, 0.013, height, 8, x, height * 0.5, z);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3;
      addTube(
        chromeGeos,
        [
          new THREE.Vector3(x, 0.18, z),
          new THREE.Vector3(x + Math.cos(a) * 0.22, 0.018, z + Math.sin(a) * 0.22),
        ],
        0.009,
        6,
        6,
      );
      addCylinder(darkGeos, 0.014, 0.016, 0.02, 8, x + Math.cos(a) * 0.22, 0.01, z + Math.sin(a) * 0.22);
    }
  };

  const padMeshes = new Map<DrumPadId, { group: THREE.Object3D; bounce: number; basePos: THREE.Vector3; isCymbal?: boolean }>();

  const registerPad = (id: DrumPadId, group: THREE.Group, isCymbal = false) => {
    group.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) c.userData.drumPad = id;
    });
    root.add(group);
    padMeshes.set(id, { group, bounce: 0, basePos: group.position.clone(), isCymbal });
  };

  // Helper: authentic curved bronze cymbal LatheGeometry with raised bell
  const buildCymbalGeo = (radius: number, bellR: number, archH: number) => {
    const pts: THREE.Vector2[] = [];
    pts.push(new THREE.Vector2(0.004, archH * 1.45));
    pts.push(new THREE.Vector2(bellR * 0.65, archH * 1.38));
    pts.push(new THREE.Vector2(bellR, archH * 0.72));
    pts.push(new THREE.Vector2(radius * 0.55, archH * 0.34));
    pts.push(new THREE.Vector2(radius, 0));
    pts.push(new THREE.Vector2(radius, -0.003));
    pts.push(new THREE.Vector2(radius * 0.55, archH * 0.34 - 0.003));
    pts.push(new THREE.Vector2(bellR, archH * 0.72 - 0.003));
    pts.push(new THREE.Vector2(bellR * 0.65, archH * 1.38 - 0.003));
    pts.push(new THREE.Vector2(0.004, archH * 1.45 - 0.003));
    return track(new THREE.LatheGeometry(pts, 28));
  };

  // Helper: chrome tension lugs around a cylindrical drum shell
  const addDrumLugs = (target: THREE.Group, r: number, h: number, count: number, axis: 'y' | 'z') => {
    const lugGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const cx = Math.cos(a) * (r + 0.008);
      const cy = Math.sin(a) * (r + 0.008);
      if (axis === 'y') {
        addBox(lugGeos, 0.012, Math.min(0.04, h * 0.3), 0.014, cx, h * 0.3, cy, 0, -a, 0);
        addCylinder(lugGeos, 0.0025, 0.0025, h * 0.24, 5, cx, h * 0.42, cy);
      } else {
        addBox(lugGeos, 0.014, 0.016, 0.036, cx, cy, 0.16, 0, 0, a);
        addBox(lugGeos, 0.014, 0.016, 0.036, cx, cy, -0.16, 0, 0, a);
        addCylinder(lugGeos, 0.0028, 0.0028, 0.06, 5, cx, cy, 0.19, Math.PI / 2, 0, 0);
        addCylinder(lugGeos, 0.0028, 0.0028, 0.06, 5, cx, cy, -0.19, Math.PI / 2, 0, 0);
      }
    }
    const merged = safeMerge(lugGeos);
    if (merged) target.add(new THREE.Mesh(track(merged), chromeMat));
  };

  // 1. 22" Kick Drum (radius 0.28m, hoop outer radius 0.301m → seated flush at y = 0.302!)
  const kickGroup = new THREE.Group();
  kickGroup.position.set(0, 0.302, 0);
  const kickShell = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.28, 0.44, 28)), shellMat);
  kickShell.rotation.x = Math.PI / 2;
  kickShell.castShadow = true;
  kickShell.receiveShadow = true;
  kickGroup.add(kickShell);
  const kickFront = new THREE.Mesh(track(new THREE.CircleGeometry(0.27, 28)), kickFrontMat);
  kickFront.position.z = 0.222;
  kickGroup.add(kickFront);
  const kickBack = new THREE.Mesh(track(new THREE.CircleGeometry(0.27, 28)), headMat);
  kickBack.rotation.y = Math.PI;
  kickBack.position.z = -0.222;
  kickGroup.add(kickBack);
  for (const hz of [-0.215, 0.215]) {
    const hoop = new THREE.Mesh(track(new THREE.TorusGeometry(0.285, 0.016, 8, 28)), chromeMat);
    hoop.position.z = hz;
    kickGroup.add(hoop);
  }
  addDrumLugs(kickGroup, 0.28, 0.44, 8, 'z');
  for (const sx of [-1, 1]) {
    addTube(chromeGeos, [new THREE.Vector3(sx * 0.28, 0.22, 0.08), new THREE.Vector3(sx * 0.36, 0.012, 0.16)], 0.008, 6, 6);
  }
  // Kick beater pedal on -Z
  addBox(darkGeos, 0.09, 0.014, 0.22, 0, 0.007, -0.32);
  addCylinder(chromeGeos, 0.005, 0.005, 0.26, 6, 0, 0.15, -0.25);
  registerPad('kick', kickGroup);

  // Helper to build a shell drum with chrome hoops & tension lugs
  const makeShellDrum = (r: number, h: number, pos: THREE.Vector3, isChromeShell = false, lugCount = 6): THREE.Group => {
    const g = new THREE.Group();
    g.position.copy(pos);
    const sh = new THREE.Mesh(track(new THREE.CylinderGeometry(r, r, h, 24)), isChromeShell ? chromeMat : shellMat);
    sh.castShadow = true;
    sh.receiveShadow = true;
    g.add(sh);
    const hd = new THREE.Mesh(track(new THREE.CircleGeometry(r * 0.96, 24)), headMat);
    hd.rotation.x = -Math.PI / 2;
    hd.position.y = h * 0.5 + 0.002;
    hd.receiveShadow = true;
    g.add(hd);
    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(r + 0.005, 0.009, 6, 24)), chromeMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = h * 0.5;
    g.add(rim);
    const botRim = new THREE.Mesh(track(new THREE.TorusGeometry(r + 0.005, 0.008, 6, 24)), chromeMat);
    botRim.rotation.x = Math.PI / 2;
    botRim.position.y = -h * 0.5;
    g.add(botRim);
    addDrumLugs(g, r, h, lugCount, 'y');
    return g;
  };

  // 2. 14" Snare Drum + basket cradle arms connecting stand to shell
  addTripodStand(-0.4, -0.26, 0.58);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    addTube(
      chromeGeos,
      [
        new THREE.Vector3(-0.4, 0.54, -0.26),
        new THREE.Vector3(-0.4 + Math.cos(a) * 0.186, 0.59, -0.26 + Math.sin(a) * 0.186),
      ],
      0.006,
      6,
      6,
    );
  }
  registerPad('snare', makeShellDrum(0.18, 0.13, new THREE.Vector3(-0.4, 0.65, -0.26), true, 8));

  // 3. High & Mid Rack Toms on dual mount stem
  addCylinder(chromeGeos, 0.014, 0.014, 0.26, 8, 0, 0.68, 0);
  addTube(chromeGeos, [new THREE.Vector3(0, 0.78, 0), new THREE.Vector3(-0.18, 0.8, 0.04)], 0.009, 6, 6);
  addTube(chromeGeos, [new THREE.Vector3(0, 0.78, 0), new THREE.Vector3(0.18, 0.78, 0.04)], 0.009, 6, 6);
  const tomHi = makeShellDrum(0.145, 0.19, new THREE.Vector3(-0.18, 0.82, 0.04), false, 6);
  tomHi.rotation.x = -0.24;
  registerPad('tom_high', tomHi);
  const tomMid = makeShellDrum(0.165, 0.21, new THREE.Vector3(0.18, 0.8, 0.04), false, 6);
  tomMid.rotation.x = -0.22;
  registerPad('tom_mid', tomMid);

  // 4. 16" Floor Tom + 3 steel legs & shell-mounted brackets!
  registerPad('tom_floor', makeShellDrum(0.21, 0.36, new THREE.Vector3(0.46, 0.44, -0.24), false, 8));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const lx = 0.46 + Math.cos(a) * 0.228;
    const lz = -0.24 + Math.sin(a) * 0.228;
    addCylinder(chromeGeos, 0.007, 0.007, 0.44, 6, lx, 0.22, lz);
    // Leg bracket bolted flush to shell
    addBox(chromeGeos, 0.026, 0.038, 0.026, 0.46 + Math.cos(a) * 0.215, 0.38, -0.24 + Math.sin(a) * 0.215, 0, -a, 0);
    addCylinder(darkGeos, 0.012, 0.014, 0.018, 8, lx, 0.009, lz);
  }

  // 5. Hi-Hat, Crash & Ride Cymbals with curved LatheGeometry profiles, bells, felts & wingnuts
  addTripodStand(-0.68, -0.14, 0.9);
  addCylinder(chromeGeos, 0.004, 0.004, 0.16, 8, -0.68, 0.98, -0.14); // hi-hat pull rod
  addCylinder(chromeGeos, 0.012, 0.012, 0.018, 10, -0.68, 0.928, -0.14); // clutch nut
  const hhGroup = new THREE.Group();
  hhGroup.position.set(-0.68, 0.9, -0.14);
  const hhGeo = buildCymbalGeo(0.175, 0.036, 0.018);
  const hhTop = new THREE.Mesh(hhGeo, cymbalMat);
  hhTop.position.y = 0.008;
  hhTop.castShadow = true;
  hhGroup.add(hhTop);
  const hhBot = new THREE.Mesh(hhGeo, cymbalMat);
  hhBot.rotation.x = Math.PI;
  hhBot.position.y = -0.008;
  hhGroup.add(hhBot);
  registerPad('hihat_closed', hhGroup, true);

  addTripodStand(-0.56, 0.26, 1.2);
  addCylinder(chromeGeos, 0.009, 0.009, 0.035, 8, -0.56, 1.205, 0.26); // tilter sleeve
  const crashGroup = new THREE.Group();
  crashGroup.position.set(-0.56, 1.2, 0.26);
  const crashDish = new THREE.Mesh(buildCymbalGeo(0.225, 0.045, 0.024), cymbalMat);
  crashDish.rotation.x = 0.2;
  crashDish.castShadow = true;
  crashGroup.add(crashDish);
  const crashFelt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 10)), darkMat);
  crashFelt.rotation.x = 0.2;
  crashFelt.position.set(0, 0.038, 0.008);
  crashGroup.add(crashFelt);
  registerPad('crash', crashGroup, true);

  addTripodStand(0.62, 0.14, 1.08);
  addCylinder(chromeGeos, 0.009, 0.009, 0.035, 8, 0.62, 1.085, 0.14); // tilter sleeve
  const rideGroup = new THREE.Group();
  rideGroup.position.set(0.62, 1.08, 0.14);
  const rideDish = new THREE.Mesh(buildCymbalGeo(0.26, 0.056, 0.026), cymbalMat);
  rideDish.rotation.x = 0.14;
  rideDish.castShadow = true;
  rideGroup.add(rideDish);
  const rideFelt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.015, 0.012, 10)), darkMat);
  rideFelt.rotation.x = 0.14;
  rideFelt.position.set(0, 0.04, 0.006);
  rideGroup.add(rideFelt);
  registerPad('ride', rideGroup, true);

  // Merge chrome hardware & rubber tips
  const chromeGeo = safeMerge(chromeGeos);
  if (chromeGeo) {
    const m = new THREE.Mesh(track(chromeGeo), chromeMat);
    m.name = 'DrumChromeHardware';
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
  }
  const darkGeo = safeMerge(darkGeos);
  if (darkGeo) root.add(new THREE.Mesh(track(darkGeo), darkMat));

  let autoGroove = false;
  let grooveTimer = 0;
  let stepIdx = 0;
  let lastEvent = `${finish.label} kit ready`;

  const triggerPad = (pad: DrumPadId) => {
    instrumentAudio.playDrum(pad);
    const visualId: DrumPadId = pad === 'hihat_open' ? 'hihat_closed' : pad;
    const entry = padMeshes.get(visualId);
    if (entry) entry.bounce = 1;
    lastEvent = `Hit ${pad.replace('_', ' ').toUpperCase()}`;
  };

  const getOverlayState = (): InstrumentOverlaySnapshot => ({
    kind: 'instrument',
    instrumentId: 'drum_kit',
    title: 'Stage Acoustic Drum Kit',
    subtitle: `${finish.label} · 5-Piece + Brass Cymbals`,
    primaryMode: autoGroove ? 'Groove ON' : 'Manual',
    lastEvent,
    autoPlaying: autoGroove,
    quickButtons: [
      { id: 'kick', label: 'Kick', action: 'pad', payload: 'kick' },
      { id: 'snare', label: 'Snare', action: 'pad', payload: 'snare' },
      { id: 'hhc', label: 'Hi-Hat', action: 'pad', payload: 'hihat_closed' },
      { id: 'hho', label: 'Open HH', action: 'pad', payload: 'hihat_open' },
      { id: 'th', label: 'Hi Tom', action: 'pad', payload: 'tom_high' },
      { id: 'tm', label: 'Mid Tom', action: 'pad', payload: 'tom_mid' },
      { id: 'tf', label: 'Floor', action: 'pad', payload: 'tom_floor' },
      { id: 'crash', label: 'Crash', action: 'pad', payload: 'crash' },
    ],
    secondaryButtons: [
      { id: 'ride', label: 'Ride Bell', action: 'pad', payload: 'ride' },
      { id: 'groove', label: autoGroove ? 'Stop Groove' : 'Play Groove', action: 'toggle_groove' },
    ],
    hintText: 'Click any drum or cymbal in 3D or use Play Groove',
  });

  const interactiveBridge: AssetInteractiveBridge = {
    getState: getOverlayState,
    dispatchAction: (action, payload) => {
      if (action === 'pad' && payload) {
        triggerPad(payload as DrumPadId);
        return { toast: lastEvent };
      }
      if (action === 'toggle_groove') {
        autoGroove = !autoGroove;
        grooveTimer = 0;
        stepIdx = 0;
        lastEvent = autoGroove ? 'Playing rock groove (116 BPM)' : 'Groove stopped';
        return { toast: lastEvent };
      }
      return undefined;
    },
    handlePointerHit: (hit) => {
      const pad = hit.object.userData?.drumPad as DrumPadId | undefined;
      if (pad) {
        triggerPad(pad);
        return { handled: true, toast: lastEvent };
      }
      return { handled: false };
    },
  };

  const vrmAnchors: VrmAnchor[] = [
    { id: 'drum_stick_l', role: 'hand_grip_l', vrmBone: 'leftHand', label: 'Snare Strike', gripPose: 'power_grip', position: [-0.4, 0.78, -0.26], rotationEuler: [0, 0, 0] },
    { id: 'drum_stick_r', role: 'hand_grip_r', vrmBone: 'rightHand', label: 'Hi-Hat / Ride', gripPose: 'power_grip', position: [0.32, 0.94, 0.08], rotationEuler: [0, 0, 0] },
    { id: 'drum_throne_sit', role: 'sit_bone', vrmBone: 'hips', label: 'Drummer Throne', gripPose: 'seated', position: [0, 0.54, -0.78], rotationEuler: [0, 0, 0] },
  ];

  const pattern: DrumPadId[][] = [
    ['kick', 'hihat_closed'],
    ['hihat_closed'],
    ['snare', 'hihat_closed'],
    ['hihat_closed'],
    ['kick', 'hihat_closed'],
    ['kick', 'hihat_closed'],
    ['snare', 'hihat_closed'],
    ['hihat_open'],
  ];

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt, elapsed, explodeM) => {
      if (autoGroove) {
        grooveTimer += dt;
        if (grooveTimer >= 0.258) {
          grooveTimer = 0;
          pattern[stepIdx % pattern.length].forEach(triggerPad);
          stepIdx++;
        }
      }
      padMeshes.forEach((p, id) => {
        p.bounce = Math.max(0, p.bounce - dt * 5.6);
        const expOffset = id === 'crash' || id === 'ride' ? explodeM * 0.28 : id === 'kick' ? 0 : explodeM * 0.14;
        if (p.isCymbal) {
          p.group.rotation.z = Math.sin(elapsed * 22) * p.bounce * 0.14;
          p.group.position.y = p.basePos.y + expOffset;
        } else {
          p.group.position.y = p.basePos.y + expOffset - (id === 'kick' ? 0 : p.bounce * 0.022);
          p.group.scale.setScalar(1 + p.bounce * 0.03);
        }
      });
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
