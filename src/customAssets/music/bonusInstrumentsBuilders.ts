import * as THREE from 'three';
import {
  AssetInteractiveBridge,
  GeneratedAssetHandle,
  InstrumentOverlaySnapshot,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import {
  instrumentAudio,
  SAX_NOTES,
  VIOLIN_STRINGS,
} from './instrumentAudio';
import {
  addBox,
  addCylinder,
  addTube,
  createCanvasTexture,
  createVinylGrooveTexture,
  createWoodGrainTexture,
  safeMerge,
} from './instrumentShared';

// ──────────────────────────────────────────────────────────────────────────
// 1. ORCHESTRAL VIOLIN & BOW (bonus Musician studio instrument)
// ──────────────────────────────────────────────────────────────────────────
export function buildViolinAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'OrchestralViolin';
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const woodTex = createWoodGrainTexture('#8a3c16', '#4a1d08', recipe.seed);
  if (woodTex) track(woodTex);
  const varnishMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#9c451a',
      ...(woodTex ? { map: woodTex } : {}),
      roughness: 0.2,
      clearcoat: 0.95,
    }),
  );
  const ebonyMat = track(new THREE.MeshStandardMaterial({ color: '#16161a', roughness: 0.34, metalness: 0.08 }));
  const mapleMat = track(new THREE.MeshStandardMaterial({ color: '#e0c091', roughness: 0.52 }));
  const metalMat = track(new THREE.MeshStandardMaterial({ color: '#d8e0eb', roughness: 0.2, metalness: 0.92 }));
  const standMat = track(new THREE.MeshStandardMaterial({ color: '#1c212b', roughness: 0.56, metalness: 0.5 }));

  // Display cradle stand grounded at y = 0
  const standGeos: THREE.BufferGeometry[] = [];
  addBox(standGeos, 0.22, 0.022, 0.2, 0, 0.011, 0);
  addCylinder(standGeos, 0.01, 0.012, 0.38, 10, 0, 0.2, -0.05);
  addBox(standGeos, 0.14, 0.018, 0.06, 0, 0.07, 0.03);
  const sMerged = safeMerge(standGeos);
  if (sMerged) root.add(new THREE.Mesh(track(sMerged), standMat));

  const violin = new THREE.Group();
  violin.position.set(0, 0.08, 0.03);
  violin.rotation.x = -0.14;

  // Classic waisted violin hourglass body with true CW f-hole cutouts
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(0, 0);
  bodyShape.bezierCurveTo(0.11, 0.0, 0.115, 0.1, 0.095, 0.14);
  bodyShape.bezierCurveTo(0.055, 0.18, 0.055, 0.22, 0.085, 0.26);
  bodyShape.bezierCurveTo(0.09, 0.33, 0.045, 0.36, 0, 0.36);
  bodyShape.bezierCurveTo(-0.045, 0.36, -0.09, 0.33, -0.085, 0.26);
  bodyShape.bezierCurveTo(-0.055, 0.22, -0.055, 0.18, -0.095, 0.14);
  bodyShape.bezierCurveTo(-0.115, 0.1, -0.11, 0.0, 0, 0);

  for (const sx of [-1, 1]) {
    const fHole = new THREE.Path();
    fHole.absellipse(sx * 0.046, 0.165, 0.006, 0.042, 0, Math.PI * 2, true, sx * 0.18);
    bodyShape.holes.push(fHole);
  }

  const bodyGeo = track(
    new THREE.ExtrudeGeometry(bodyShape, {
      depth: 0.038,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 3,
      curveSegments: 16,
    }),
  );
  bodyGeo.translate(0, 0, -0.019);
  const bodyMesh = new THREE.Mesh(bodyGeo, varnishMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  violin.add(bodyMesh);

  // Ebony fingerboard, tailpiece, chinrest, neck & scroll pegs
  const ebonyGeos: THREE.BufferGeometry[] = [];
  const fz = 0.028;
  addBox(ebonyGeos, 0.028, 0.26, 0.008, 0, 0.4, fz + 0.004); // fingerboard
  addBox(ebonyGeos, 0.032, 0.11, 0.007, 0, 0.075, fz + 0.004); // tailpiece
  addCylinder(ebonyGeos, 0.036, 0.036, 0.016, 14, -0.046, 0.038, fz + 0.005); // chinrest
  // Scroll curl + 4 wooden tuning pegs
  const scroll = new THREE.TorusGeometry(0.018, 0.009, 8, 16, Math.PI * 1.6);
  scroll.rotateY(Math.PI / 2);
  scroll.translate(0, 0.62, 0.006);
  ebonyGeos.push(scroll);
  for (let p = 0; p < 4; p++) {
    addCylinder(ebonyGeos, 0.004, 0.004, 0.042, 6, p % 2 === 0 ? -0.018 : 0.018, 0.54 + p * 0.015, 0.008, 0, 0, Math.PI / 2);
  }
  const eMerged = safeMerge(ebonyGeos);
  if (eMerged) violin.add(new THREE.Mesh(track(eMerged), ebonyMat));

  // Maple neck & bridge
  const mapleGeos: THREE.BufferGeometry[] = [];
  addBox(mapleGeos, 0.024, 0.22, 0.018, 0, 0.45, 0.006);
  addBox(mapleGeos, 0.042, 0.028, 0.005, 0, 0.17, fz + 0.012);
  const mMerged = safeMerge(mapleGeos);
  if (mMerged) violin.add(new THREE.Mesh(track(mMerged), mapleMat));

  // 4 playable strings (G-D-A-E)
  const stringStates: Array<{ mesh: THREE.Mesh; baseX: number; amp: number }> = [];
  VIOLIN_STRINGS.forEach((s, i) => {
    const sx = -0.009 + i * 0.006;
    const sm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0009, 0.0009, 0.46, 6)), metalMat);
    sm.position.set(sx, 0.31, fz + 0.018);
    sm.userData.violinStrIdx = i;
    violin.add(sm);
    stringStates.push({ mesh: sm, baseX: sx, amp: 0 });
  });

  // Dark interior cavity plate inside violin body so f-holes never punch straight through!
  const cavMat = track(new THREE.MeshStandardMaterial({ color: '#1a0f0a', roughness: 0.96, metalness: 0.0 }));
  for (const sx of [-1, 1]) {
    const fBack = new THREE.Mesh(track(new THREE.PlaneGeometry(0.022, 0.094)), cavMat);
    fBack.position.set(sx * 0.046, 0.165, -0.012);
    violin.add(fBack);
  }

  // Sculpted bow with ebony frog, pearl eye, brass screw & tip wedge resting across cradle
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0.14, 0.28, 0.06);
  bowGroup.rotation.z = 0.08;
  const bowStick = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0036, 0.0046, 0.64, 8)), varnishMat);
  bowGroup.add(bowStick);
  const bowHair = new THREE.Mesh(track(new THREE.BoxGeometry(0.002, 0.54, 0.005)), mapleMat);
  bowHair.position.set(-0.012, 0.01, 0);
  bowGroup.add(bowHair);
  const frog = new THREE.Mesh(track(new THREE.BoxGeometry(0.016, 0.046, 0.01)), ebonyMat);
  frog.position.set(-0.006, -0.265, 0);
  bowGroup.add(frog);
  const bowScrew = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0038, 0.0038, 0.016, 8)), metalMat);
  bowScrew.position.set(0, -0.328, 0);
  bowGroup.add(bowScrew);
  const bowTip = new THREE.Mesh(track(new THREE.BoxGeometry(0.014, 0.022, 0.008)), ebonyMat);
  bowTip.position.set(-0.006, 0.305, 0);
  bowGroup.add(bowTip);
  violin.add(bowGroup);

  root.add(violin);

  let lastEvent = 'Strings G · D · A · E ready';
  let bowSweep = 0;
  let pendingTimer: ReturnType<typeof setTimeout> | null = null;

  const playString = (idx: number) => {
    const s = VIOLIN_STRINGS[idx];
    if (!s) return;
    instrumentAudio.playViolinNote(s.freq);
    stringStates[idx].amp = 1;
    bowSweep = 1;
    lastEvent = `Bowed ${s.note}`;
  };

  const getOverlayState = (): InstrumentOverlaySnapshot => ({
    kind: 'instrument',
    instrumentId: 'violin',
    title: 'Orchestral Violin & Bow',
    subtitle: 'Arched Spruce · True f-Holes · Vibrato Synth',
    primaryMode: 'Bowed',
    lastEvent,
    autoPlaying: false,
    quickButtons: VIOLIN_STRINGS.map((s, i) => ({ id: s.id, label: s.note, action: 'str', payload: String(i) })),
    secondaryButtons: [{ id: 'arp', label: 'Open Strings', action: 'arpeggio' }],
    hintText: 'Click G/D/A/E strings in 3D or play notes above',
  });

  const interactiveBridge: AssetInteractiveBridge = {
    getState: getOverlayState,
    dispatchAction: (action, payload) => {
      if (action === 'str' && payload !== undefined) {
        playString(Number(payload));
        return { toast: lastEvent };
      }
      if (action === 'arpeggio') {
        playString(0);
        if (pendingTimer) clearTimeout(pendingTimer);
        pendingTimer = setTimeout(() => {
          pendingTimer = null;
          playString(2);
        }, 260);
        lastEvent = 'Played G3 + A4 double stop';
        return { toast: lastEvent };
      }
      return undefined;
    },
    handlePointerHit: (hit) => {
      const idx = hit.object.userData?.violinStrIdx;
      if (typeof idx === 'number') {
        playString(idx);
        return { handled: true, toast: lastEvent };
      }
      return { handled: false };
    },
  };

  const vrmAnchors: VrmAnchor[] = [
    { id: 'violin_neck_l', role: 'hand_grip_l', vrmBone: 'leftHand', label: 'Neck Hold', gripPose: 'pinch', position: [0, 0.56, 0.04], rotationEuler: [0, 0, Math.PI / 2] },
    { id: 'violin_bow_r', role: 'hand_grip_r', vrmBone: 'rightHand', label: 'Bow Frog', gripPose: 'pinch', position: [0.14, 0.04, 0.08], rotationEuler: [0, 0, 0] },
  ];

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt, elapsed, explodeM) => {
      bowSweep = Math.max(0, bowSweep - dt * 2.2);
      bowGroup.position.x = 0.14 - bowSweep * 0.11 + explodeM * 0.35;
      stringStates.forEach((s, i) => {
        s.amp = Math.max(0, s.amp - dt * 2.4);
        s.mesh.position.x = s.baseX + Math.sin(elapsed * (64 + i * 13)) * s.amp * 0.003;
      });
    },
    dispose: () => {
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        pendingTimer = null;
      }
      disposables.forEach((d) => d.dispose());
    },
  };
}

// ──────────────────────────────────────────────────────────────────────────
// 2. JAZZ TENOR BRASS SAXOPHONE (bonus Musician studio instrument)
// ──────────────────────────────────────────────────────────────────────────
export function buildSaxophoneAsset(
  _recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'JazzTenorSaxophone';
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const brassMat = track(new THREE.MeshPhysicalMaterial({ color: '#dfb14b', roughness: 0.14, metalness: 0.96, clearcoat: 0.7 }));
  const pearlMat = track(new THREE.MeshPhysicalMaterial({ color: '#f3f1ea', roughness: 0.2, metalness: 0.1, clearcoat: 0.9 }));
  const eboniteMat = track(new THREE.MeshStandardMaterial({ color: '#17191f', roughness: 0.34, metalness: 0.1 }));
  const standMat = track(new THREE.MeshStandardMaterial({ color: '#222732', roughness: 0.52, metalness: 0.6 }));

  const standGeos: THREE.BufferGeometry[] = [];
  const brassGeos: THREE.BufferGeometry[] = [];
  const pearlGeos: THREE.BufferGeometry[] = [];
  const eboniteGeos: THREE.BufferGeometry[] = [];

  // Metallic dark-steel tripod sax stand grounded at y = 0 (properly uses standMat!)
  addCylinder(standGeos, 0.014, 0.016, 0.36, 10, 0, 0.18, 0);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    addTube(standGeos, [new THREE.Vector3(0, 0.14, 0), new THREE.Vector3(Math.cos(a) * 0.2, 0.014, Math.sin(a) * 0.2)], 0.01, 6, 6);
    addCylinder(eboniteGeos, 0.014, 0.016, 0.016, 8, Math.cos(a) * 0.2, 0.008, Math.sin(a) * 0.2);
  }
  const stMerged = safeMerge(standGeos);
  if (stMerged) {
    const sm = new THREE.Mesh(track(stMerged), standMat);
    sm.name = 'SaxTripodStand';
    sm.castShadow = true;
    root.add(sm);
  }

  // Separate saxGroup so only the instrument breathes/pulses on notes (never the floor stand!)
  const saxGroup = new THREE.Group();
  saxGroup.name = 'SaxInstrumentGroup';

  // Swept golden brass conical body, U-bow & S-neck
  addTube(
    brassGeos,
    [
      new THREE.Vector3(0.0, 0.78, -0.02),
      new THREE.Vector3(0.0, 0.36, -0.02),
      new THREE.Vector3(0.045, 0.23, -0.01),
      new THREE.Vector3(0.115, 0.28, 0.01),
      new THREE.Vector3(0.125, 0.48, 0.02),
    ],
    0.028,
    36,
    12,
  );
  // True thick-walled flared brass bell via LatheGeometry (never single-sided/invisible inside!)
  const bellPts = [
    new THREE.Vector2(0.028, 0.0),
    new THREE.Vector2(0.036, 0.06),
    new THREE.Vector2(0.052, 0.13),
    new THREE.Vector2(0.078, 0.19),
    new THREE.Vector2(0.082, 0.198),
    new THREE.Vector2(0.074, 0.198),
    new THREE.Vector2(0.071, 0.188),
    new THREE.Vector2(0.047, 0.128),
    new THREE.Vector2(0.031, 0.06),
    new THREE.Vector2(0.024, 0.0),
  ];
  const bellGeo = new THREE.LatheGeometry(bellPts, 28);
  bellGeo.translate(0.126, 0.47, 0.02);
  brassGeos.push(bellGeo);

  // Curved S-neck crook + octave key + neck cork sleeve
  addTube(
    brassGeos,
    [
      new THREE.Vector3(0.0, 0.78, -0.02),
      new THREE.Vector3(-0.01, 0.9, -0.01),
      new THREE.Vector3(-0.08, 0.92, 0.02),
      new THREE.Vector3(-0.15, 0.87, 0.05),
    ],
    0.014,
    18,
    10,
  );
  // Cork sleeve & thumb hook
  const corkMat = track(new THREE.MeshStandardMaterial({ color: '#c89e64', roughness: 0.88, metalness: 0.0 }));
  const cork = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0145, 0.0145, 0.032, 12)), corkMat);
  cork.position.set(-0.148, 0.872, 0.048);
  cork.rotation.z = 1.15;
  saxGroup.add(cork);
  addBox(brassGeos, 0.024, 0.016, 0.018, 0.028, 0.48, -0.036); // right thumb hook
  // Black ebonite mouthpiece + brass ligature
  addCylinder(eboniteGeos, 0.012, 0.014, 0.068, 10, -0.175, 0.855, 0.06, 0, 0, 1.15);
  addCylinder(brassGeos, 0.0148, 0.0148, 0.016, 12, -0.16, 0.865, 0.055, 0, 0, 1.15);

  // Keywork linkage rod + 8 brass key cups + mother-of-pearl touchpieces
  addCylinder(brassGeos, 0.0035, 0.0035, 0.38, 6, -0.034, 0.54, 0.01);
  for (let i = 0; i < 8; i++) {
    const ky = 0.38 + i * 0.044;
    addCylinder(brassGeos, 0.0115, 0.0115, 0.006, 12, -0.034, ky, 0.015, 0, 0, Math.PI / 2);
    addCylinder(pearlGeos, 0.009, 0.009, 0.008, 12, -0.038, ky, 0.016, 0, 0, Math.PI / 2);
  }

  const bMerged = safeMerge(brassGeos);
  if (bMerged) {
    const bm = new THREE.Mesh(track(bMerged), brassMat);
    bm.name = 'SaxBrassBody';
    bm.castShadow = true;
    bm.receiveShadow = true;
    bm.userData.saxHit = true;
    saxGroup.add(bm);
  }
  const pMerged = safeMerge(pearlGeos);
  if (pMerged) saxGroup.add(new THREE.Mesh(track(pMerged), pearlMat));
  const dMerged = safeMerge(eboniteGeos);
  if (dMerged) saxGroup.add(new THREE.Mesh(track(dMerged), eboniteMat));
  root.add(saxGroup);

  let lastEvent = 'Bb Jazz Tenor ready';
  let pulse = 0;
  let noteStep = 0;

  const playNote = (idx: number) => {
    const n = SAX_NOTES[idx % SAX_NOTES.length];
    instrumentAudio.playSaxNote(n.freq);
    pulse = 1;
    lastEvent = `Played ${n.note}`;
  };

  const getOverlayState = (): InstrumentOverlaySnapshot => ({
    kind: 'instrument',
    instrumentId: 'saxophone',
    title: 'Jazz Tenor Saxophone',
    subtitle: 'Gold Lacquer Brass · Pearl Keywork',
    primaryMode: 'Bb Tenor',
    lastEvent,
    autoPlaying: false,
    quickButtons: SAX_NOTES.map((n, i) => ({ id: n.id, label: n.label, action: 'sax', payload: String(i) })),
    secondaryButtons: [{ id: 'riff', label: 'Play Riff', action: 'riff' }],
    hintText: 'Click the brass body or tap notes to blow a solo',
  });

  const interactiveBridge: AssetInteractiveBridge = {
    getState: getOverlayState,
    dispatchAction: (action, payload) => {
      if (action === 'sax' && payload !== undefined) {
        playNote(Number(payload));
        return { toast: lastEvent };
      }
      if (action === 'riff') {
        playNote(noteStep++);
        return { toast: lastEvent };
      }
      return undefined;
    },
    handlePointerHit: (hit) => {
      if (hit.object.userData?.saxHit) {
        playNote(noteStep++);
        return { handled: true, toast: lastEvent };
      }
      return { handled: false };
    },
  };

  const vrmAnchors: VrmAnchor[] = [
    { id: 'sax_keys_l', role: 'hand_grip_l', vrmBone: 'leftHand', label: 'Upper Pearl Keys', gripPose: 'pinch', position: [-0.04, 0.62, 0.02], rotationEuler: [0, 0, 0] },
    { id: 'sax_keys_r', role: 'hand_grip_r', vrmBone: 'rightHand', label: 'Lower Pearl Keys', gripPose: 'pinch', position: [-0.04, 0.44, 0.02], rotationEuler: [0, 0, 0] },
  ];

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt, _elapsed, explodeM) => {
      pulse = Math.max(0, pulse - dt * 4);
      saxGroup.scale.setScalar(1 + pulse * 0.032);
      saxGroup.position.y = explodeM * 0.14;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

// ──────────────────────────────────────────────────────────────────────────
// 3. STUDIO DJ TURNTABLE (bonus Musician studio instrument)
// ──────────────────────────────────────────────────────────────────────────
export function buildTurntableAsset(
  _recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'StudioDjTurntable';
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const deckMat = track(new THREE.MeshStandardMaterial({ color: '#c4cbd4', roughness: 0.34, metalness: 0.72 }));
  const darkMat = track(new THREE.MeshStandardMaterial({ color: '#171a22', roughness: 0.56, metalness: 0.25 }));
  const vinylTex = createVinylGrooveTexture(42);
  if (vinylTex) track(vinylTex);
  const vinylMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      ...(vinylTex ? { map: vinylTex } : { color: '#0c0d11' }),
      roughness: 0.22,
      metalness: 0.26,
      clearcoat: 0.92,
      clearcoatRoughness: 0.14,
    }),
  );
  const chromeMat = track(new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.14, metalness: 0.95 }));
  const ledMat = track(new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: new THREE.Color('#22d3ee'), emissiveIntensity: 2.0 }));

  const labelTex = createCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e59a38';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#131720';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e59a38';
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('MERAKI', w / 2, h / 2 - 30);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('SIDE A · 33 RPM', w / 2, h / 2 + 44);
    ctx.fillStyle = '#090b10';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 12, 0, Math.PI * 2);
    ctx.fill();
  });
  if (labelTex) track(labelTex);
  const labelMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      ...(labelTex ? { map: labelTex } : {}),
      roughness: 0.45,
    }),
  );

  // Chassis base + 4 vibration-isolating feet grounded at y = 0
  const deckGeos: THREE.BufferGeometry[] = [];
  const darkGeos: THREE.BufferGeometry[] = [];
  addBox(deckGeos, 0.46, 0.056, 0.36, 0, 0.044, 0);
  for (const sx of [-0.19, 0.19]) {
    for (const sz of [-0.14, 0.14]) {
      addCylinder(darkGeos, 0.024, 0.028, 0.018, 12, sx, 0.009, sz);
    }
  }
  // Pitch fader recessed channel + slider cap
  addBox(darkGeos, 0.028, 0.008, 0.14, 0.185, 0.072, 0.04);
  const dMerged = safeMerge(deckGeos);
  if (dMerged) {
    const dm = new THREE.Mesh(track(dMerged), deckMat);
    dm.name = 'TurntableChassis';
    dm.castShadow = true;
    dm.receiveShadow = true;
    root.add(dm);
  }
  const drkMerged = safeMerge(darkGeos);
  if (drkMerged) root.add(new THREE.Mesh(track(drkMerged), darkMat));
  const faderKnob = new THREE.Mesh(track(new THREE.BoxGeometry(0.022, 0.014, 0.016)), chromeMat);
  faderKnob.position.set(0.185, 0.079, 0.04);
  root.add(faderKnob);

  // Spinning platter + strobe dots ring + 12" microgroove vinyl record group
  const platterGroup = new THREE.Group();
  platterGroup.name = 'VinylPlatterGroup';
  platterGroup.position.set(-0.048, 0.082, 0);
  const platter = new THREE.Mesh(track(new THREE.CylinderGeometry(0.155, 0.16, 0.022, 36)), chromeMat);
  platter.receiveShadow = true;
  platterGroup.add(platter);
  const strobeDotGeo = track(new THREE.BoxGeometry(0.004, 0.004, 0.004));
  const strobeInst = new THREE.InstancedMesh(strobeDotGeo, darkMat, 36);
  const sMat = new THREE.Matrix4();
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    sMat.makeTranslation(Math.cos(a) * 0.1585, 0.002, Math.sin(a) * 0.1585);
    strobeInst.setMatrixAt(i, sMat);
  }
  strobeInst.instanceMatrix.needsUpdate = true;
  strobeInst.computeBoundingSphere();
  platterGroup.add(strobeInst);
  const vinyl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.148, 0.148, 0.004, 40)), vinylMat);
  vinyl.position.y = 0.013;
  vinyl.receiveShadow = true;
  vinyl.userData.ttPart = 'vinyl';
  platterGroup.add(vinyl);
  const label = new THREE.Mesh(track(new THREE.CircleGeometry(0.05, 24)), labelMat);
  label.rotation.x = -Math.PI / 2;
  label.position.y = 0.016;
  platterGroup.add(label);
  const spindle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.004, 0.004, 0.024, 10)), chromeMat);
  spindle.position.y = 0.02;
  platterGroup.add(spindle);
  root.add(platterGroup);

  // S-shaped chrome tonearm pivot + counterweight + headshell + cartridge + stylus
  const armPivot = new THREE.Group();
  armPivot.position.set(0.145, 0.098, -0.11);
  const armBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.036, 0.028, 16)), darkMat);
  armPivot.add(armBase);
  const armGeos: THREE.BufferGeometry[] = [];
  addTube(armGeos, [new THREE.Vector3(0, 0.018, -0.042), new THREE.Vector3(0, 0.018, 0), new THREE.Vector3(-0.02, 0.018, 0.08), new THREE.Vector3(-0.04, 0.016, 0.15), new THREE.Vector3(-0.08, 0.012, 0.2)], 0.0045, 20, 8);
  const am = safeMerge(armGeos);
  if (am) armPivot.add(new THREE.Mesh(track(am), chromeMat));
  // Counterweight cylinder behind gimbal
  const cwt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.014, 0.014, 0.022, 14)), darkMat);
  cwt.rotation.x = Math.PI / 2;
  cwt.position.set(0, 0.018, -0.038);
  armPivot.add(cwt);
  // Headshell, phono cartridge & diamond stylus resting at tip
  const headshell = new THREE.Mesh(track(new THREE.BoxGeometry(0.016, 0.007, 0.032)), darkMat);
  headshell.position.set(-0.086, 0.009, 0.212);
  headshell.rotation.y = 0.34;
  armPivot.add(headshell);
  const stylus = new THREE.Mesh(track(new THREE.BoxGeometry(0.008, 0.008, 0.016)), ledMat);
  stylus.position.set(-0.09, 0.003, 0.218);
  stylus.rotation.y = 0.34;
  armPivot.add(stylus);
  root.add(armPivot);

  // Start/Stop button & Cue LED
  const startBtn = new THREE.Mesh(track(new THREE.BoxGeometry(0.042, 0.012, 0.03)), chromeMat);
  startBtn.position.set(-0.185, 0.078, 0.135);
  startBtn.userData.ttPart = 'start';
  root.add(startBtn);
  const strobeLed = new THREE.Mesh(track(new THREE.SphereGeometry(0.006, 8, 8)), ledMat);
  strobeLed.position.set(-0.185, 0.076, 0.105);
  root.add(strobeLed);

  let spinning = true;
  let rpm45 = false;
  let lastEvent = 'Spinning · 33 RPM';

  const getOverlayState = (): InstrumentOverlaySnapshot => ({
    kind: 'instrument',
    instrumentId: 'dj_turntable',
    title: 'Studio DJ Turntable',
    subtitle: `Direct-Drive · ${rpm45 ? '45' : '33'} RPM Vinyl`,
    primaryMode: spinning ? 'PLAYING' : 'STOPPED',
    lastEvent,
    autoPlaying: spinning,
    quickButtons: [
      { id: 'toggle', label: spinning ? 'Stop' : 'Start', action: 'toggle' },
      { id: 'rpm', label: rpm45 ? '33 RPM' : '45 RPM', action: 'rpm' },
      { id: 'scratch', label: 'Scratch!', action: 'scratch' },
    ],
    secondaryButtons: [],
    hintText: 'Click Start/Stop or click vinyl to scratch',
  });

  const interactiveBridge: AssetInteractiveBridge = {
    getState: getOverlayState,
    dispatchAction: (action) => {
      if (action === 'toggle') {
        spinning = !spinning;
        lastEvent = spinning ? `Spinning · ${rpm45 ? '45' : '33'} RPM` : 'Platter stopped';
        return { toast: lastEvent };
      }
      if (action === 'rpm') {
        rpm45 = !rpm45;
        lastEvent = `Speed → ${rpm45 ? '45' : '33'} RPM`;
        return { toast: lastEvent };
      }
      if (action === 'scratch') {
        instrumentAudio.playTurntableScratch();
        platterGroup.rotation.y -= 0.7;
        lastEvent = 'Vinyl scratch!';
        return { toast: lastEvent };
      }
      return undefined;
    },
    handlePointerHit: (hit) => {
      if (hit.object.userData?.ttPart === 'start') {
        spinning = !spinning;
        lastEvent = spinning ? 'Platter started' : 'Platter stopped';
        return { handled: true, toast: lastEvent };
      }
      if (hit.object.userData?.ttPart === 'vinyl') {
        instrumentAudio.playTurntableScratch();
        platterGroup.rotation.y -= 0.7;
        lastEvent = 'Vinyl scratch!';
        return { handled: true, toast: lastEvent };
      }
      return { handled: false };
    },
  };

  const vrmAnchors: VrmAnchor[] = [
    { id: 'tt_scratch_l', role: 'hand_grip_l', vrmBone: 'leftHand', label: 'Vinyl Cue', gripPose: 'open_palm', position: [-0.08, 0.12, 0.08], rotationEuler: [0, 0, 0] },
    { id: 'tt_fader_r', role: 'hand_grip_r', vrmBone: 'rightHand', label: 'Pitch Fader', gripPose: 'pinch', position: [0.185, 0.1, 0.04], rotationEuler: [0, 0, 0] },
  ];

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt, _elapsed, explodeM) => {
      if (spinning) {
        const omega = ((rpm45 ? 45 : 33.3) / 60) * Math.PI * 2;
        platterGroup.rotation.y -= omega * dt;
      }
      platterGroup.position.y = 0.082 + explodeM * 0.28;
      armPivot.rotation.y = THREE.MathUtils.damp(armPivot.rotation.y, spinning ? 0.22 : -0.18, 6.5, dt);
      faderKnob.position.z = THREE.MathUtils.damp(faderKnob.position.z, rpm45 ? 0.005 : 0.065, 8.0, dt);
      ledMat.emissiveIntensity = spinning ? 2.2 : 0.4;
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
