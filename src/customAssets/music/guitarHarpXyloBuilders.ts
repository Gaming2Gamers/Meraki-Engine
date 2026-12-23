import * as THREE from 'three';
import {
  AssetInteractiveBridge,
  GeneratedAssetHandle,
  InstrumentOverlaySnapshot,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import {
  GUITAR_CHORDS,
  GUITAR_OPEN_STRINGS,
  HARP_SCALE_NAMES,
  HARP_SCALES,
  HarpScaleName,
  instrumentAudio,
  midiToNoteName,
  XYLOPHONE_NOTES,
} from './instrumentAudio';
import {
  addBox,
  addCylinder,
  addTube,
  createWoodGrainTexture,
  safeMerge,
} from './instrumentShared';

// ──────────────────────────────────────────────────────────────────────────
// 1. 6-STRING GUITAR ON A-FRAME STAND (upgraded from user's 3d-guitar.zip)
// ──────────────────────────────────────────────────────────────────────────
const GUITAR_STYLES = [
  { id: 'sunburst', label: 'Sunburst Electric', bodyHex: '#9e3e1c', guardHex: '#f5f1e6', neckHex: '#c8a274', isAcoustic: false },
  { id: 'cyber', label: 'Neon Cyber Electric', bodyHex: '#151923', guardHex: '#00d9ff', neckHex: '#252936', isAcoustic: false },
  { id: 'acoustic', label: 'Spruce Dreadnought', bodyHex: '#b87c44', guardHex: '#4b2316', neckHex: '#633d25', isAcoustic: true },
];

export function buildGuitarAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const styleIdx = Math.max(0, Math.min(2, Math.round(recipe.geometryParams.style ?? 0)));
  const style = GUITAR_STYLES[styleIdx];
  const root = new THREE.Group();
  root.name = 'SixStringGuitar';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const bodyTex = createWoodGrainTexture(style.bodyHex, '#2d1208', recipe.seed);
  if (bodyTex) track(bodyTex);
  const bodyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: style.bodyHex,
      ...(bodyTex ? { map: bodyTex } : {}),
      roughness: style.isAcoustic ? 0.34 : 0.16,
      metalness: style.id === 'cyber' ? 0.32 : 0.06,
      clearcoat: style.isAcoustic ? 0.45 : 0.95,
    }),
  );
  const guardMat = track(
    new THREE.MeshStandardMaterial({
      color: style.guardHex,
      ...(style.id === 'cyber' ? { emissive: new THREE.Color('#00d9ff'), emissiveIntensity: 0.7 } : {}),
      roughness: 0.28,
      metalness: style.id === 'cyber' ? 0.4 : 0.08,
    }),
  );
  const neckMat = track(new THREE.MeshStandardMaterial({ color: style.neckHex, roughness: 0.45, metalness: 0.04 }));
  const fretBoardMat = track(new THREE.MeshStandardMaterial({ color: '#3b2418', roughness: 0.52 }));
  const chromeMat = track(new THREE.MeshStandardMaterial({ color: '#dce4ee', roughness: 0.14, metalness: 0.96 }));
  const standMat = track(new THREE.MeshStandardMaterial({ color: '#1b1f27', roughness: 0.58, metalness: 0.55 }));
  const stringMat = track(new THREE.MeshStandardMaterial({ color: '#e5ebf2', roughness: 0.18, metalness: 0.94 }));

  // Folding A-frame steel guitar stand resting cleanly at y = 0
  const standGeos: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    addTube(standGeos, [new THREE.Vector3(sx * 0.14, 0.01, -0.14), new THREE.Vector3(sx * 0.08, 0.36, 0.02)], 0.01, 8, 6);
    addTube(standGeos, [new THREE.Vector3(sx * 0.14, 0.01, 0.18), new THREE.Vector3(sx * 0.08, 0.36, 0.02)], 0.01, 8, 6);
    addBox(standGeos, 0.024, 0.024, 0.08, sx * 0.11, 0.07, 0.12);
  }
  addCylinder(standGeos, 0.01, 0.01, 0.22, 8, 0, 0.06, 0.11, 0, 0, Math.PI / 2);
  const standMerged = safeMerge(standGeos);
  if (standMerged) {
    const sm = new THREE.Mesh(track(standMerged), standMat);
    sm.name = 'GuitarStand';
    sm.castShadow = true;
    root.add(sm);
  }

  // Tilted guitar assembly sitting cleanly in the A-frame cradle
  const guitar = new THREE.Group();
  guitar.name = 'GuitarBodyAssembly';
  guitar.position.set(0, 0.06, 0.05);
  guitar.rotation.x = -0.12;

  // Sculpted double-cutaway / dreadnought body shape
  const bodyShape = new THREE.Shape();
  if (style.isAcoustic) {
    bodyShape.moveTo(0, 0);
    bodyShape.bezierCurveTo(0.22, 0.0, 0.21, 0.18, 0.14, 0.24);
    bodyShape.bezierCurveTo(0.11, 0.28, 0.17, 0.36, 0.15, 0.44);
    bodyShape.bezierCurveTo(0.12, 0.49, 0.05, 0.49, 0.04, 0.47);
    bodyShape.lineTo(-0.04, 0.47);
    bodyShape.bezierCurveTo(-0.05, 0.49, -0.12, 0.49, -0.15, 0.44);
    bodyShape.bezierCurveTo(-0.17, 0.36, -0.11, 0.28, -0.14, 0.24);
    bodyShape.bezierCurveTo(-0.21, 0.18, -0.22, 0.0, 0, 0);
    // True CW acoustic soundhole aperture!
    const hole = new THREE.Path();
    hole.absarc(0, 0.34, 0.052, 0, Math.PI * 2, true);
    bodyShape.holes.push(hole);
  } else {
    bodyShape.moveTo(0, 0);
    bodyShape.bezierCurveTo(0.19, 0.0, 0.18, 0.15, 0.12, 0.22);
    bodyShape.bezierCurveTo(0.10, 0.26, 0.15, 0.34, 0.14, 0.44); // upper treble horn
    bodyShape.bezierCurveTo(0.11, 0.47, 0.07, 0.42, 0.04, 0.41);
    bodyShape.lineTo(-0.04, 0.41);
    bodyShape.bezierCurveTo(-0.08, 0.43, -0.12, 0.50, -0.15, 0.48); // lower bass horn
    bodyShape.bezierCurveTo(-0.18, 0.36, -0.11, 0.27, -0.12, 0.22);
    bodyShape.bezierCurveTo(-0.18, 0.15, -0.19, 0.0, 0, 0);
  }
  const bDepth = style.isAcoustic ? 0.095 : 0.044;
  const bodyGeo = track(
    new THREE.ExtrudeGeometry(bodyShape, {
      depth: bDepth,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.007,
      bevelSegments: 3,
      curveSegments: 16,
    }),
  );
  bodyGeo.translate(0, 0, -bDepth * 0.5);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  guitar.add(bodyMesh);

  const frontZ = bDepth * 0.5 + 0.009;
  const chromeGeos: THREE.BufferGeometry[] = [];
  const guardGeos: THREE.BufferGeometry[] = [];

  if (style.isAcoustic) {
    // Dark soundbox interior cavity backing behind soundhole so you never see straight through!
    const cavityMat = track(new THREE.MeshStandardMaterial({ color: '#1b110c', roughness: 0.96, metalness: 0.0 }));
    const cavity = new THREE.Mesh(track(new THREE.CircleGeometry(0.064, 24)), cavityMat);
    cavity.position.set(0, 0.34, -bDepth * 0.36);
    guitar.add(cavity);
    // Concentric soundhole rosette inlay ring
    const rosette = new THREE.Mesh(track(new THREE.RingGeometry(0.053, 0.064, 28)), guardMat);
    rosette.position.set(0, 0.34, frontZ + 0.001);
    guitar.add(rosette);
    // Teardrop dark tortoiseshell pickguard
    addBox(guardGeos, 0.075, 0.12, 0.003, 0.078, 0.29, frontZ + 0.001, 0, 0, -0.2);
    // True rosewood acoustic bridge + bone saddle + 6 bridge pins (fixes guardGeos bug!)
    const bridgeMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.145, 0.032, 0.012)), fretBoardMat);
    bridgeMesh.position.set(0, 0.14, frontZ + 0.006);
    guitar.add(bridgeMesh);
    const saddleMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.078, 0.004, 0.014)), track(new THREE.MeshStandardMaterial({ color: '#f3efe2', roughness: 0.35 })));
    saddleMesh.position.set(0, 0.146, frontZ + 0.01);
    guitar.add(saddleMesh);
    for (let p = 0; p < 6; p++) {
      addCylinder(chromeGeos, 0.0024, 0.0024, 0.008, 8, -0.02 + p * 0.008, 0.132, frontZ + 0.012, Math.PI / 2, 0, 0);
    }
  } else {
    // Curved Strat-style pickguard contour + 3 pickups with pole pieces + tremolo + whammy + knobs
    const pgShape = new THREE.Shape();
    pgShape.moveTo(-0.075, 0.14);
    pgShape.quadraticCurveTo(0.02, 0.10, 0.095, 0.16);
    pgShape.quadraticCurveTo(0.13, 0.24, 0.085, 0.37);
    pgShape.quadraticCurveTo(0.03, 0.40, -0.055, 0.38);
    pgShape.quadraticCurveTo(-0.09, 0.27, -0.075, 0.14);
    const pgGeo = track(new THREE.ExtrudeGeometry(pgShape, { depth: 0.0035, bevelEnabled: false, curveSegments: 14 }));
    pgGeo.translate(0, 0, frontZ);
    guitar.add(new THREE.Mesh(pgGeo, guardMat));

    for (let p = 0; p < 3; p++) {
      const py = 0.2 + p * 0.068;
      const tilt = p === 0 ? -0.14 : 0;
      addBox(chromeGeos, 0.068, 0.016, 0.009, 0, py, frontZ + 0.006, 0, 0, tilt);
      for (let pole = 0; pole < 6; pole++) {
        const px = -0.02 + pole * 0.008;
        addCylinder(chromeGeos, 0.002, 0.002, 0.013, 6, px, py + Math.sin(tilt) * px, frontZ + 0.009, Math.PI / 2, 0, 0);
      }
    }
    // Tremolo bridge + whammy bar
    addBox(chromeGeos, 0.088, 0.036, 0.012, 0, 0.13, frontZ + 0.006);
    addTube(chromeGeos, [new THREE.Vector3(0.044, 0.125, frontZ + 0.012), new THREE.Vector3(0.08, 0.09, frontZ + 0.045), new THREE.Vector3(0.11, 0.04, frontZ + 0.042)], 0.0032, 10, 6);
    // 3 knurled control knobs
    for (let k = 0; k < 3; k++) {
      addCylinder(chromeGeos, 0.011, 0.012, 0.014, 12, 0.092 + (k === 0 ? -0.008 : 0.012), 0.11 + k * 0.044, frontZ + 0.008, Math.PI / 2, 0, 0);
    }
  }

  // Neck + 22-fret fingerboard + pearl dot inlays + headstock + 6 tuning capstans & buttons
  const neckGeo = track(new THREE.BoxGeometry(0.048, 0.44, 0.022));
  const neckMesh = new THREE.Mesh(neckGeo, neckMat);
  neckMesh.position.set(0, 0.62, bDepth * 0.5 - 0.002);
  guitar.add(neckMesh);

  const fbGeo = track(new THREE.BoxGeometry(0.05, 0.46, 0.008));
  const fbMesh = new THREE.Mesh(fbGeo, fretBoardMat);
  fbMesh.position.set(0, 0.61, frontZ + 0.003);
  guitar.add(fbMesh);

  // Frets & pearloid inlays
  for (let f = 1; f <= 18; f++) {
    const fy = 0.41 + (f / 18) * 0.42;
    addBox(chromeGeos, 0.048, 0.002, 0.004, 0, fy, frontZ + 0.008);
  }
  for (const fy of [0.51, 0.57, 0.63, 0.69, 0.77]) {
    addCylinder(chromeGeos, 0.0038, 0.0038, 0.004, 8, 0, fy, frontZ + 0.007, Math.PI / 2, 0, 0);
  }

  // Headstock + 6 tuning posts & clover buttons
  const head = new THREE.Mesh(track(new THREE.BoxGeometry(0.072, 0.16, 0.018)), neckMat);
  head.position.set(0.008, 0.91, bDepth * 0.5 - 0.004);
  guitar.add(head);
  for (let t = 0; t < 6; t++) {
    const ty = 0.855 + t * 0.022;
    const isLeft = style.isAcoustic ? t < 3 : true;
    const postX = isLeft ? -0.016 : 0.032;
    const btnX = isLeft ? -0.044 : 0.06;
    const postY = style.isAcoustic ? 0.86 + (t % 3) * 0.036 : ty;
    addCylinder(chromeGeos, 0.0042, 0.0042, 0.018, 8, postX, postY, bDepth * 0.5 + 0.01, Math.PI / 2, 0, 0);
    addCylinder(chromeGeos, 0.0026, 0.0026, 0.024, 6, (postX + btnX) * 0.5, postY, bDepth * 0.5 - 0.003, 0, 0, Math.PI / 2);
    addBox(chromeGeos, 0.006, 0.014, 0.012, btnX, postY, bDepth * 0.5 - 0.003);
  }

  const guardMerged = safeMerge(guardGeos);
  if (guardMerged) guitar.add(new THREE.Mesh(track(guardMerged), guardMat));
  const chromeMerged = safeMerge(chromeGeos);
  if (chromeMerged) guitar.add(new THREE.Mesh(track(chromeMerged), chromeMat));

  // 6 clickable vibrating strings
  const stringMeshes: Array<{ mesh: THREE.Mesh; baseX: number; amp: number }> = [];
  GUITAR_OPEN_STRINGS.forEach((s, i) => {
    const sx = -0.02 + i * 0.008;
    const rad = 0.0008 + (5 - i) * 0.00028;
    const sMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(rad, rad, 0.72, 6)), stringMat);
    sMesh.position.set(sx, 0.49, frontZ + 0.012);
    sMesh.userData.guitarStringIndex = i;
    guitar.add(sMesh);
    stringMeshes.push({ mesh: sMesh, baseX: sx, amp: 0 });
  });

  root.add(guitar);

  let tone: 'clean' | 'overdrive' | 'metal' | 'ambient' = style.id === 'cyber' ? 'overdrive' : 'clean';
  let lastEvent = `${style.label} · ${tone.toUpperCase()} tone`;

  const strumChord = (chordId: string) => {
    const chord = GUITAR_CHORDS.find((c) => c.id === chordId) ?? GUITAR_CHORDS[0];
    chord.freqs.forEach((f, idx) => instrumentAudio.playGuitarNote(f, tone, idx * 0.04));
    stringMeshes.forEach((s) => (s.amp = 1));
    lastEvent = `Strummed ${chord.name} (${tone})`;
  };

  const getOverlayState = (): InstrumentOverlaySnapshot => ({
    kind: 'instrument',
    instrumentId: 'electric_guitar',
    title: style.label,
    subtitle: `6-String · ${tone.toUpperCase()} Amp Tone`,
    primaryMode: tone.toUpperCase(),
    lastEvent,
    autoPlaying: false,
    quickButtons: GUITAR_CHORDS.map((c) => ({ id: c.id, label: c.name, action: 'chord', payload: c.id })),
    secondaryButtons: (['clean', 'overdrive', 'metal', 'ambient'] as const).map((t) => ({
      id: t,
      label: t.charAt(0).toUpperCase() + t.slice(1),
      action: 'tone',
      payload: t,
    })),
    hintText: 'Click strings in 3D or strum chords above',
  });

  const interactiveBridge: AssetInteractiveBridge = {
    getState: getOverlayState,
    dispatchAction: (action, payload) => {
      if (action === 'chord' && payload) {
        strumChord(payload);
        return { toast: lastEvent };
      }
      if (action === 'tone' && payload) {
        tone = payload as typeof tone;
        lastEvent = `Amp tone → ${tone.toUpperCase()}`;
        return { toast: lastEvent };
      }
      return undefined;
    },
    handlePointerHit: (hit) => {
      const idx = hit.object.userData?.guitarStringIndex;
      if (typeof idx === 'number' && GUITAR_OPEN_STRINGS[idx]) {
        const s = GUITAR_OPEN_STRINGS[idx];
        instrumentAudio.playGuitarNote(s.freq, tone);
        stringMeshes[idx].amp = 1;
        lastEvent = `Plucked ${s.note} (${tone})`;
        return { handled: true, toast: lastEvent };
      }
      return { handled: false };
    },
  };

  const vrmAnchors: VrmAnchor[] = [
    { id: 'guitar_fret_l', role: 'hand_grip_l', vrmBone: 'leftHand', label: 'Fretboard Grip', gripPose: 'pinch', position: [-0.02, 0.72, 0.08], rotationEuler: [0, 0, Math.PI / 2] },
    { id: 'guitar_strum_r', role: 'hand_grip_r', vrmBone: 'rightHand', label: 'Strum Pick Zone', gripPose: 'pinch', position: [0.02, 0.28, 0.14], rotationEuler: [0, 0, 0] },
  ];

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt, elapsed, explodeM) => {
      guitar.position.y = 0.06 + explodeM * 0.25;
      guitar.position.z = 0.05 + explodeM * 0.15;
      stringMeshes.forEach((s, i) => {
        s.amp = Math.max(0, s.amp - dt * 2.8);
        s.mesh.position.x = s.baseX + Math.sin(elapsed * (70 + i * 11)) * s.amp * 0.004;
      });
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

// ──────────────────────────────────────────────────────────────────────────
// 2. CELESTIAL LASER HARP (upgraded from user's 3d-laser-harp.zip)
// ──────────────────────────────────────────────────────────────────────────
const HARP_COLORS = ['#38bdf8', '#a855f7', '#f43f5e', '#10b981', '#f59e0b'];

export function buildLaserHarpAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const colorIdx = Math.max(0, Math.min(4, Math.round(recipe.geometryParams.colorIndex ?? 0)));
  let activeHex = HARP_COLORS[colorIdx];
  let scaleName: HarpScaleName = HARP_SCALE_NAMES[Math.max(0, Math.min(3, Math.round(recipe.geometryParams.scaleIndex ?? 0)))];
  let timbre: 'laser' | 'acoustic' | 'synth' = 'laser';
  let autoPlay = false;

  const root = new THREE.Group();
  root.name = 'CelestialLaserHarp';
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const bodyMat = track(new THREE.MeshStandardMaterial({ color: '#1a2130', roughness: 0.26, metalness: 0.88 }));
  const chromeMat = track(new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.12, metalness: 0.96 }));
  const beamMat = track(
    new THREE.MeshStandardMaterial({
      color: activeHex,
      emissive: new THREE.Color(activeHex),
      emissiveIntensity: 2.2,
      roughness: 0.15,
      transparent: true,
      opacity: 0.85,
    }),
  );

  // Curved matte-graphite & chrome frame + emitter pedestal grounded at y = 0
  const frameGeos: THREE.BufferGeometry[] = [];
  const chromeGeos: THREE.BufferGeometry[] = [];
  addBox(frameGeos, 1.06, 0.08, 0.34, 0, 0.04, 0); // heavy pedestal plinth
  addBox(chromeGeos, 1.08, 0.018, 0.36, 0, 0.085, 0); // chrome trim ring
  // Swept vertical pillar (left) + harmonic arch neck + angled back soundbox
  addTube(frameGeos, [new THREE.Vector3(-0.46, 0.08, 0), new THREE.Vector3(-0.5, 0.85, 0), new THREE.Vector3(-0.44, 1.52, 0)], 0.042, 24, 12);
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.44, 1.52, 0),
    new THREE.Vector3(-0.1, 1.38, 0),
    new THREE.Vector3(0.24, 1.12, 0),
    new THREE.Vector3(0.48, 0.94, 0),
  ]);
  frameGeos.push(new THREE.TubeGeometry(archCurve, 28, 0.036, 12, false));
  addTube(frameGeos, [new THREE.Vector3(0.48, 0.94, 0), new THREE.Vector3(0.44, 0.44, 0), new THREE.Vector3(0.42, 0.08, 0)], 0.042, 18, 12);
  // Chrome decorative collars
  addCylinder(chromeGeos, 0.052, 0.052, 0.04, 14, -0.44, 1.52, 0);
  addCylinder(chromeGeos, 0.048, 0.048, 0.04, 14, 0.48, 0.94, 0);

  // Sample exact arch heights so every laser beam connects cleanly between lower emitter & upper arch nozzle!
  const archSamples = archCurve.getPoints(96);
  const sampleArchY = (targetX: number) => {
    let best = archSamples[0];
    let bestD = Infinity;
    for (const pt of archSamples) {
      const d = Math.abs(pt.x - targetX);
      if (d < bestD) {
        bestD = d;
        best = pt;
      }
    }
    return best.y;
  };

  // 12 optical emitter laser beams + lower lens bezels & upper chrome receiver nozzles
  const laserStrings: Array<{ mesh: THREE.Mesh; pulse: number; baseX: number }> = [];
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const x = -0.34 + t * 0.68;
    const topY = sampleArchY(x) - 0.024;
    const botY = 0.095;
    const h = Math.max(0.2, topY - botY);
    addCylinder(chromeGeos, 0.011, 0.014, 0.022, 10, x, botY, 0); // pedestal optical emitter bezel
    addCylinder(chromeGeos, 0.011, 0.009, 0.024, 10, x, topY, 0); // arch optical sensor nozzle
    const beam = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0046, 0.0046, h, 8)), beamMat);
    beam.position.set(x, botY + h * 0.5, 0);
    beam.userData.harpStringIdx = i;
    root.add(beam);
    laserStrings.push({ mesh: beam, pulse: 0, baseX: x });
  }

  const frameMerged = safeMerge(frameGeos);
  if (frameMerged) {
    const fm = new THREE.Mesh(track(frameMerged), bodyMat);
    fm.name = 'HarpArchFrame';
    fm.castShadow = true;
    fm.receiveShadow = true;
    root.add(fm);
  }
  const chromeMerged = safeMerge(chromeGeos);
  if (chromeMerged) root.add(new THREE.Mesh(track(chromeMerged), chromeMat));

  let arpTimer = 0;
  let arpIdx = 0;
  let lastEvent = `${scaleName} · ${timbre.toUpperCase()}`;

  const pluckIndex = (idx: number) => {
    const notes = HARP_SCALES[scaleName];
    const midi = notes[idx % notes.length];
    instrumentAudio.playHarpNote(midi, timbre);
    if (laserStrings[idx]) laserStrings[idx].pulse = 1;
    lastEvent = `Plucked ${midiToNoteName(midi)} (${timbre})`;
  };

  const getOverlayState = (): InstrumentOverlaySnapshot => ({
    kind: 'instrument',
    instrumentId: 'laser_harp',
    title: 'Celestial Laser Harp',
    subtitle: `${scaleName} · ${timbre.toUpperCase()} Beams`,
    primaryMode: autoPlay ? 'Arpeggio ON' : 'Manual',
    lastEvent,
    autoPlaying: autoPlay,
    quickButtons: HARP_SCALES[scaleName].slice(0, 8).map((midi, i) => ({
      id: `h_${i}`,
      label: midiToNoteName(midi),
      action: 'pluck',
      payload: String(i),
    })),
    secondaryButtons: [
      { id: 'arp', label: autoPlay ? 'Stop Arp' : 'Auto Arp', action: 'toggle_arp' },
      { id: 'scale', label: 'Next Scale', action: 'cycle_scale' },
      { id: 'timbre', label: `Timbre: ${timbre}`, action: 'cycle_timbre' },
      { id: 'color', label: 'Beam Color', action: 'cycle_color' },
    ],
    hintText: 'Click any glowing laser beam to pluck or enable Auto Arp',
  });

  const interactiveBridge: AssetInteractiveBridge = {
    getState: getOverlayState,
    dispatchAction: (action, payload) => {
      if (action === 'pluck' && payload !== undefined) {
        pluckIndex(Number(payload));
        return { toast: lastEvent };
      }
      if (action === 'toggle_arp') {
        autoPlay = !autoPlay;
        arpTimer = 0;
        lastEvent = autoPlay ? `Auto-arpeggio playing (${scaleName})` : 'Arpeggio paused';
        return { toast: lastEvent };
      }
      if (action === 'cycle_scale') {
        const nextIdx = (HARP_SCALE_NAMES.indexOf(scaleName) + 1) % HARP_SCALE_NAMES.length;
        scaleName = HARP_SCALE_NAMES[nextIdx];
        lastEvent = `Scale → ${scaleName}`;
        return { toast: lastEvent };
      }
      if (action === 'cycle_timbre') {
        const list: Array<'laser' | 'acoustic' | 'synth'> = ['laser', 'acoustic', 'synth'];
        timbre = list[(list.indexOf(timbre) + 1) % list.length];
        lastEvent = `Timbre → ${timbre.toUpperCase()}`;
        return { toast: lastEvent };
      }
      if (action === 'cycle_color') {
        const nextIdx = (HARP_COLORS.indexOf(activeHex) + 1) % HARP_COLORS.length;
        activeHex = HARP_COLORS[nextIdx];
        beamMat.color.set(activeHex);
        beamMat.emissive.set(activeHex);
        lastEvent = `Beam color updated`;
        return { toast: lastEvent };
      }
      return undefined;
    },
    handlePointerHit: (hit) => {
      const idx = hit.object.userData?.harpStringIdx;
      if (typeof idx === 'number') {
        pluckIndex(idx);
        return { handled: true, toast: lastEvent };
      }
      return { handled: false };
    },
  };

  const vrmAnchors: VrmAnchor[] = [
    { id: 'harp_hand_l', role: 'hand_grip_l', vrmBone: 'leftHand', label: 'Bass Laser Beams', gripPose: 'pinch', position: [-0.22, 0.88, 0.14], rotationEuler: [0, 0, 0] },
    { id: 'harp_hand_r', role: 'hand_grip_r', vrmBone: 'rightHand', label: 'Treble Laser Beams', gripPose: 'pinch', position: [0.18, 0.82, 0.14], rotationEuler: [0, 0, 0] },
  ];

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt, elapsed, explodeM) => {
      if (autoPlay) {
        arpTimer += dt;
        if (arpTimer >= 0.24) {
          arpTimer = 0;
          pluckIndex(arpIdx % 12);
          arpIdx++;
        }
      }
      laserStrings.forEach((s, i) => {
        s.pulse = Math.max(0, s.pulse - dt * 3.0);
        const wobble = Math.sin(elapsed * 48 + i) * s.pulse * 0.012;
        s.mesh.position.x = s.baseX + wobble;
        s.mesh.position.z = explodeM * 0.12 * (i % 2 === 0 ? 1 : -1);
        s.mesh.scale.set(1 + s.pulse * 1.4, 1, 1 + s.pulse * 1.4);
      });
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

// ──────────────────────────────────────────────────────────────────────────
// 3. CONCERT RAINBOW XYLOPHONE (upgraded from user's xylophone-3d.zip)
// ──────────────────────────────────────────────────────────────────────────
export function buildXylophoneAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'ConcertXylophone';
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const woodTex = createWoodGrainTexture('#6e4427', '#3c210e', recipe.seed);
  if (woodTex) track(woodTex);
  const frameMat = track(
    new THREE.MeshStandardMaterial({
      color: '#75492c',
      ...(woodTex ? { map: woodTex } : {}),
      roughness: 0.45,
      metalness: 0.05,
    }),
  );
  const brassMat = track(new THREE.MeshStandardMaterial({ color: '#d8b454', roughness: 0.22, metalness: 0.9 }));
  const malletMat = track(new THREE.MeshStandardMaterial({ color: '#2b3340', roughness: 0.6 }));

  const frameGeos: THREE.BufferGeometry[] = [];
  const brassGeos: THREE.BufferGeometry[] = [];
  // Grounded hardwood resonator frame rails + dark felt cushions supporting bars cleanly (no floating gap!)
  addBox(frameGeos, 0.88, 0.04, 0.042, 0, 0.16, 0.1, 0, 0.08, 0); // front rail
  addBox(frameGeos, 0.88, 0.04, 0.042, 0, 0.16, -0.1, 0, -0.08, 0); // back rail
  addBox(frameGeos, 0.045, 0.18, 0.34, -0.44, 0.09, 0); // left end cheek
  addBox(frameGeos, 0.045, 0.18, 0.22, 0.44, 0.09, 0); // right end cheek
  const feltGeos: THREE.BufferGeometry[] = [];
  addBox(feltGeos, 0.84, 0.011, 0.022, 0, 0.1845, 0.1, 0, 0.08, 0);
  addBox(feltGeos, 0.84, 0.011, 0.022, 0, 0.1845, -0.1, 0, -0.08, 0);
  const feltMerged = safeMerge(feltGeos);
  if (feltMerged) root.add(new THREE.Mesh(track(feltMerged), malletMat));

  // 8 vibrant rainbow hardwood keys + brass Helmholtz resonator tubes
  const bars: Array<{ mesh: THREE.Mesh; mat: THREE.MeshPhysicalMaterial; baseY: number; dip: number }> = [];
  XYLOPHONE_NOTES.forEach((n, i) => {
    const t = i / (XYLOPHONE_NOTES.length - 1);
    const x = -0.34 + t * 0.68;
    const barLen = 0.36 - t * 0.15;
    const mat = track(
      new THREE.MeshPhysicalMaterial({
        color: n.color,
        emissive: new THREE.Color(n.color),
        emissiveIntensity: 0.04,
        roughness: 0.28,
        clearcoat: 0.72,
      }),
    );
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.068, 0.022, barLen)), mat);
    bar.position.set(x, 0.2, 0);
    bar.castShadow = true;
    bar.receiveShadow = true;
    bar.userData.xyloIdx = i;
    root.add(bar);
    bars.push({ mesh: bar, mat, baseY: 0.2, dip: 0 });

    // Brass Helmholtz resonator tube underneath each note!
    const tubeH = 0.14 - t * 0.065;
    addCylinder(brassGeos, 0.018, 0.018, tubeH, 12, x, 0.16 - tubeH * 0.5, 0);
    // Brass pin rivets on bar ends
    addCylinder(brassGeos, 0.004, 0.004, 0.03, 8, x, 0.205, barLen * 0.28);
    addCylinder(brassGeos, 0.004, 0.004, 0.03, 8, x, 0.205, -barLen * 0.28);
  });

  // Pair of resting birch/rubber mallets perched across bars with exact mathematically centered balls!
  const malletGeos: THREE.BufferGeometry[] = [];
  const m1x = -0.22;
  const m1z = 0.04;
  const m1ry = 0.4;
  const m2x = 0.14;
  const m2z = 0.02;
  const m2ry = -0.5;
  addCylinder(malletGeos, 0.005, 0.005, 0.28, 8, m1x, 0.228, m1z, 0, m1ry, Math.PI / 2);
  addCylinder(malletGeos, 0.005, 0.005, 0.28, 8, m2x, 0.228, m2z, 0, m2ry, Math.PI / 2);
  const ball1 = new THREE.SphereGeometry(0.018, 12, 10);
  ball1.translate(m1x + Math.cos(m1ry) * 0.14, 0.228, m1z - Math.sin(m1ry) * 0.14);
  const ball2 = new THREE.SphereGeometry(0.018, 12, 10);
  ball2.translate(m2x - Math.cos(m2ry) * 0.14, 0.228, m2z + Math.sin(m2ry) * 0.14);
  malletGeos.push(ball1, ball2);

  const fMerged = safeMerge(frameGeos);
  if (fMerged) {
    const fm = new THREE.Mesh(track(fMerged), frameMat);
    fm.name = 'XylophoneFrame';
    fm.castShadow = true;
    root.add(fm);
  }
  const bMerged = safeMerge(brassGeos);
  if (bMerged) root.add(new THREE.Mesh(track(bMerged), brassMat));
  const mMerged = safeMerge(malletGeos);
  if (mMerged) root.add(new THREE.Mesh(track(mMerged), malletMat));

  let playingScale = false;
  let scaleTimer = 0;
  let scaleIdx = 0;
  let lastEvent = 'Tap keys 1–8 or click bars';

  const strikeBar = (idx: number) => {
    const n = XYLOPHONE_NOTES[idx];
    if (!n) return;
    instrumentAudio.playXylophoneNote(n.freq);
    bars[idx].dip = 1;
    lastEvent = `Struck ${n.note} (${n.label})`;
  };

  const getOverlayState = (): InstrumentOverlaySnapshot => ({
    kind: 'instrument',
    instrumentId: 'xylophone',
    title: 'Concert Rainbow Xylophone',
    subtitle: '8 Hardwood Bars · Brass Resonators',
    primaryMode: playingScale ? 'Scale ON' : 'Manual',
    lastEvent,
    autoPlaying: playingScale,
    quickButtons: XYLOPHONE_NOTES.map((n, i) => ({
      id: n.id,
      label: n.label,
      action: 'bar',
      payload: String(i),
    })),
    secondaryButtons: [
      { id: 'scale', label: playingScale ? 'Stop Scale' : 'Play Scale', action: 'toggle_scale' },
    ],
    hintText: 'Click colored bars in 3D or press buttons C–C′',
  });

  const interactiveBridge: AssetInteractiveBridge = {
    getState: getOverlayState,
    dispatchAction: (action, payload) => {
      if (action === 'bar' && payload !== undefined) {
        strikeBar(Number(payload));
        return { toast: lastEvent };
      }
      if (action === 'toggle_scale') {
        playingScale = !playingScale;
        scaleTimer = 0;
        scaleIdx = 0;
        lastEvent = playingScale ? 'Playing C Major scale' : 'Scale stopped';
        return { toast: lastEvent };
      }
      return undefined;
    },
    handlePointerHit: (hit) => {
      const idx = hit.object.userData?.xyloIdx;
      if (typeof idx === 'number') {
        strikeBar(idx);
        return { handled: true, toast: lastEvent };
      }
      return { handled: false };
    },
  };

  const vrmAnchors: VrmAnchor[] = [
    { id: 'xylo_mallet_l', role: 'hand_grip_l', vrmBone: 'leftHand', label: 'Left Mallet', gripPose: 'power_grip', position: [-0.22, 0.24, 0.04], rotationEuler: [0, 0, 0] },
    { id: 'xylo_mallet_r', role: 'hand_grip_r', vrmBone: 'rightHand', label: 'Right Mallet', gripPose: 'power_grip', position: [0.14, 0.24, 0.02], rotationEuler: [0, 0, 0] },
  ];

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt, _elapsed, explodeM) => {
      if (playingScale) {
        scaleTimer += dt;
        if (scaleTimer >= 0.26) {
          scaleTimer = 0;
          strikeBar(scaleIdx % XYLOPHONE_NOTES.length);
          scaleIdx++;
        }
      }
      bars.forEach((b, i) => {
        b.dip = Math.max(0, b.dip - dt * 4.5);
        b.mesh.position.y = b.baseY - b.dip * 0.016 + explodeM * 0.24 * (0.4 + (i % 2) * 0.6);
        b.mat.emissiveIntensity = 0.04 + b.dip * 1.6;
      });
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
