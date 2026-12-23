import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import {
  buildKeytarKeybedParts,
  buildKeytarNeckRibbonParts,
  createKeytarTextures,
} from './keytarKeybedDeck';
import { makeCustomRecipe } from './recipeHelper';

/**
 * ∞ MERAKI Cyber-Blade Keytar Synth — Complete 5-tier explodeable stage instrument.
 * Combines a carved chamfered chassis tub with true keybed aperture, internal DSP PCB + 18650 cells,
 * articulated fulcrum keybed, angled performance neck + capacitive pitch ribbon, sculpted top bezel,
 * OLED scope, 4 knurled rotary knobs + LED collars, RGB velocity pads, and woven stage strap.
 */
export const KEYTAR_SYNTH_COMPLETE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'keytar_synth_v2',
  shortLabel: 'Cyber-Blade Keytar',
  name: '∞ MERAKI Cyber-Blade Keytar Synth',
  category: 'Instruments & Synth',
  description:
    'Complete 5-tier parametric performance keytar with carved chassis tub, emerald DSP PCB & lithium pack, articulated fulcrum keybed, angled pitch-ribbon neck, OLED oscilloscope, 4 rotary encoders, RGB chord pads, and rear MIDI/USB-C I/O.',
  sliders: [
    { key: 'keyCount', label: 'Key Count', min: 25, max: 49, step: 1, unit: 'keys' },
    { key: 'bodyStyle', label: 'Silhouette (0=Blade 1=AX 2=Retro 3=Split)', min: 0, max: 3, step: 1, unit: '' },
    { key: 'neckLength', label: 'Neck Reach', min: 0.26, max: 0.44, step: 0.01, unit: 'm' },
    { key: 'neckCantDeg', label: 'Neck Cant', min: -10, max: 16, step: 1, unit: '°' },
    { key: 'padCount', label: 'RGB Chord Pads', min: 4, max: 8, step: 2, unit: 'pads' },
    { key: 'finishPreset', label: 'Finish (0=Carbon 1=Crimson 2=Teal 3=Walnut)', min: 0, max: 3, step: 1, unit: '' },
    { key: 'accentHue', label: 'LED Accent Hue', min: 0, max: 360, step: 5, unit: '°' },
    { key: 'standTiltDeg', label: 'Display Stand Tilt', min: 15, max: 68, step: 1, unit: '°' },
  ],
  presets: [
    {
      id: 'keytar_gemmai_cyber',
      label: 'Gemmai ∞ Cyber-Blade',
      recipe: makeCustomRecipe({
        customAssetId: 'keytar_synth_v2',
        presetId: 'keytar_gemmai_cyber',
        name: 'Gemmai ∞ Cyber-Blade Keytar',
        seed: 8001,
        geometryParams: { keyCount: 37, bodyStyle: 0, neckLength: 0.35, neckCantDeg: 8, padCount: 8, finishPreset: 0, accentHue: 192, standTiltDeg: 42 },
        materialPreset: 'carbon_kintsugi',
        baseColor: '#161b26',
        accentColor: '#38f2ff',
        massKg: 4.1,
        foleyProfile: 'hollow_wood',
      }),
    },
    {
      id: 'keytar_ax_stage',
      label: 'AX-Pro Stage Crimson',
      recipe: makeCustomRecipe({
        customAssetId: 'keytar_synth_v2',
        presetId: 'keytar_ax_stage',
        name: 'AX-Pro Stage Crimson Keytar',
        seed: 8002,
        geometryParams: { keyCount: 49, bodyStyle: 1, neckLength: 0.40, neckCantDeg: 10, padCount: 8, finishPreset: 1, accentHue: 38, standTiltDeg: 46 },
        materialPreset: 'thin_film_chrome',
        baseColor: '#8f1226',
        accentColor: '#fbbf24',
        massKg: 4.8,
        foleyProfile: 'hollow_wood',
      }),
    },
    {
      id: 'keytar_retro_shs',
      label: '1987 SHS Retro Wedge',
      recipe: makeCustomRecipe({
        customAssetId: 'keytar_synth_v2',
        presetId: 'keytar_retro_shs',
        name: '1987 SHS Retro Wedge Keytar',
        seed: 8003,
        geometryParams: { keyCount: 32, bodyStyle: 2, neckLength: 0.29, neckCantDeg: 2, padCount: 4, finishPreset: 2, accentHue: 332, standTiltDeg: 38 },
        materialPreset: 'brushed_metal',
        baseColor: '#0e7470',
        accentColor: '#ff4d8d',
        massKg: 3.4,
        foleyProfile: 'hollow_wood',
      }),
    },
    {
      id: 'keytar_vortex_split',
      label: 'Vortex Split-Tail Walnut',
      recipe: makeCustomRecipe({
        customAssetId: 'keytar_synth_v2',
        presetId: 'keytar_vortex_split',
        name: 'Vortex Split-Tail Walnut Keytar',
        seed: 8004,
        geometryParams: { keyCount: 37, bodyStyle: 3, neckLength: 0.36, neckCantDeg: 12, padCount: 8, finishPreset: 3, accentHue: 45, standTiltDeg: 44 },
        materialPreset: 'velvet_sheen',
        baseColor: '#5c3b24',
        accentColor: '#f5b041',
        massKg: 4.3,
        foleyProfile: 'hollow_wood',
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const keyCount = Math.round(gp.keyCount ?? 37);
    const bodyStyle = Math.round(gp.bodyStyle ?? 0);
    const neckLength = gp.neckLength ?? 0.35;
    const neckCantDeg = gp.neckCantDeg ?? 8;
    const padCount = Math.round(gp.padCount ?? 8);
    const finishPreset = Math.round(gp.finishPreset ?? 0);
    const accentHue = gp.accentHue ?? 192;
    const standTiltDeg = gp.standTiltDeg ?? 42;

    const disposables: Array<{ dispose: () => void }> = [];
    const accentColor = new THREE.Color().setHSL((accentHue % 360) / 360, 0.92, 0.56);
    const tex = createKeytarTextures(recipe.seed, accentColor.getHex(), keyCount, disposables);
    const keybed = buildKeytarKeybedParts(keyCount, padCount, 1.0);
    const neck = buildKeytarNeckRibbonParts(neckLength, neckCantDeg);

    const kw = keybed.keybedWidth;
    const halfW = kw * 0.5;

    // 1. Sculpted Outer Body Silhouette with TRUE Keybed Aperture Cutout (CCW outer, CW hole!)
    const outerShape = new THREE.Shape();
    if (bodyStyle === 0) {
      // Cyber-Blade aggressive faceted body
      outerShape.moveTo(-halfW - 0.055, -0.092);
      outerShape.lineTo(halfW + 0.045, -0.098);
      outerShape.lineTo(halfW + 0.165, -0.025);
      outerShape.lineTo(halfW + 0.115, 0.135);
      outerShape.lineTo(halfW - 0.04, 0.158);
      outerShape.lineTo(-halfW - 0.03, 0.145);
      outerShape.lineTo(-halfW - 0.085, 0.072);
      outerShape.lineTo(-halfW - 0.085, -0.032);
      outerShape.closePath();
    } else if (bodyStyle === 1) {
      // AX-Pro Stage sweeping blade
      outerShape.moveTo(-halfW - 0.05, -0.088);
      outerShape.lineTo(halfW + 0.07, -0.092);
      outerShape.quadraticCurveTo(halfW + 0.19, -0.04, halfW + 0.21, 0.08);
      outerShape.quadraticCurveTo(halfW + 0.14, 0.165, halfW - 0.02, 0.162);
      outerShape.lineTo(-halfW - 0.04, 0.148);
      outerShape.lineTo(-halfW - 0.075, 0.05);
      outerShape.closePath();
    } else if (bodyStyle === 2) {
      // 1987 SHS Retro Wedge
      outerShape.moveTo(-halfW - 0.045, -0.09);
      outerShape.lineTo(halfW + 0.055, -0.09);
      outerShape.lineTo(halfW + 0.085, 0.138);
      outerShape.lineTo(-halfW - 0.065, 0.138);
      outerShape.closePath();
    } else {
      // Vortex Split-Tail V-Wing
      outerShape.moveTo(-halfW - 0.055, -0.09);
      outerShape.lineTo(halfW + 0.05, -0.096);
      outerShape.lineTo(halfW + 0.19, -0.068);
      outerShape.lineTo(halfW + 0.105, 0.028);
      outerShape.lineTo(halfW + 0.185, 0.145);
      outerShape.lineTo(halfW + 0.01, 0.155);
      outerShape.lineTo(-halfW - 0.05, 0.142);
      outerShape.lineTo(-halfW - 0.08, 0.04);
      outerShape.closePath();
    }

    // Lower solid chassis tub (plan-view extruded in X/-Z, rotated X by -PI/2 -> det = +1)
    const tubGeo = new THREE.ExtrudeGeometry(outerShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 2,
      curveSegments: 16,
    });
    tubGeo.rotateX(-Math.PI / 2);
    tubGeo.translate(0, -0.018, 0);

    // Top sculpted bezel WITH true rectangular CW keybed hole cutout!
    const bezelShape = outerShape.clone();
    const hole = new THREE.Path();
    const hw = halfW + 0.008;
    // Planar shape maps (x2d = +X, y2d = -Z) after rotateX(-PI/2)
    // Keybed spans Z in [-0.068, +0.074], so y2d in [-0.074, +0.068]
    hole.moveTo(-hw, -0.074);
    hole.lineTo(-hw, 0.068);
    hole.lineTo(hw, 0.068);
    hole.lineTo(hw, -0.074);
    hole.closePath();
    bezelShape.holes.push(hole);

    const bezelGeo = new THREE.ExtrudeGeometry(bezelShape, {
      depth: 0.026,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 2,
      curveSegments: 16,
    });
    bezelGeo.rotateX(-Math.PI / 2);
    bezelGeo.translate(0, 0.006, 0);

    // Edge-Blade Accent Trim, Rear I/O Port Panel (MIDI DIN, USB-C, 1/4" TRS), & Strap Pins
    const trimParts: THREE.BufferGeometry[] = [];
    const glowParts: THREE.BufferGeometry[] = [];

    // Illuminated cyber edge-blade strip along upper rear edge
    const edgeBlade = makeChamferedBoxGeo(kw + 0.08, 0.008, 0.010, 0.002, 1);
    edgeBlade.translate(0.01, 0.036, -0.145);
    glowParts.push(edgeBlade);

    // Rear I/O recessed aluminum jack plate + MIDI / TRS / USB ports
    const ioPlate = makeChamferedBoxGeo(0.115, 0.024, 0.008, 0.002, 1);
    ioPlate.translate(halfW - 0.04, 0.008, -0.152);
    trimParts.push(ioPlate);
    for (let j = 0; j < 4; j++) {
      const jack = new THREE.CylinderGeometry(0.0065, 0.0065, 0.012, 10);
      jack.rotateX(Math.PI / 2);
      jack.translate(halfW - 0.075 + j * 0.024, 0.008, -0.156);
      trimParts.push(jack);
    }
    // Tail Schaller strap lock button
    const tailPin = new THREE.CylinderGeometry(0.008, 0.010, 0.024, 12);
    tailPin.rotateZ(Math.PI / 2);
    tailPin.translate(halfW + 0.145, 0.008, -0.02);
    trimParts.push(tailPin);

    // Studio A-frame folding display cradle under the instrument so it sits grounded cleanly
    const standParts: THREE.BufferGeometry[] = [];
    for (const sgn of [-1, 1]) {
      const foot = makeChamferedBoxGeo(0.028, 0.018, 0.29, 0.004, 1);
      foot.translate(sgn * 0.18, 0.009, 0.0);
      standParts.push(foot);

      const post = makeChamferedBoxGeo(0.022, 0.24, 0.024, 0.003, 1);
      post.rotateX(-0.22);
      post.translate(sgn * 0.18, 0.12, -0.055);
      standParts.push(post);

      const hook = makeChamferedBoxGeo(0.022, 0.052, 0.075, 0.003, 1);
      hook.translate(sgn * 0.18, 0.078, 0.088);
      standParts.push(hook);
    }
    const crossBar = makeChamferedBoxGeo(0.38, 0.020, 0.020, 0.003, 1);
    crossBar.translate(0, 0.095, -0.05);
    standParts.push(crossBar);

    const trimGeo = mergeStaticGeometries(trimParts);
    const edgeGlowGeo = mergeStaticGeometries(glowParts);
    const standGeo = mergeStaticGeometries(standParts);

    // Finish presets
    const bodyColors = [0x151a24, 0x8b1224, 0x0e7470, 0x5c3b24];
    const bodyRough = [0.24, 0.14, 0.28, 0.34];
    const bodyMetal = [0.62, 0.38, 0.42, 0.18];

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: bodyColors[finishPreset] ?? 0x151a24,
      roughness: bodyRough[finishPreset] ?? 0.24,
      metalness: bodyMetal[finishPreset] ?? 0.55,
      clearcoat: finishPreset === 1 ? 0.92 : 0.65,
      clearcoatRoughness: 0.12,
      bumpMap: finishPreset === 0 ? (tex.carbonBump ?? null) : null,
      bumpScale: finishPreset === 0 ? 0.0025 : 0,
    });
    const chassisDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, metalness: 0.78, roughness: 0.32 });
    const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xf4f5f0, roughness: 0.14, metalness: 0.02, clearcoat: 0.7 });
    const blackMat = new THREE.MeshPhysicalMaterial({ color: 0x14161c, roughness: 0.22, metalness: 0.08, clearcoat: 0.4 });
    const siliconeMat = new THREE.MeshStandardMaterial({ color: 0x9bd7d4, roughness: 0.55, metalness: 0.05 });
    const pcbMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.pcbMap ?? null, roughness: 0.36, metalness: 0.35 });
    const batteryMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.3, metalness: 0.4 });
    const ledMat = new THREE.MeshStandardMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 1.35, roughness: 0.2 });
    const padMat = new THREE.MeshStandardMaterial({ color: 0x262b38, emissive: accentColor, emissiveIntensity: 0.55, roughness: 0.35 });
    const oledMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.oledMap ?? null, emissive: 0x38f2ff, emissiveMap: tex.oledMap ?? null, emissiveIntensity: 0.8, roughness: 0.14 });
    const standMat = new THREE.MeshStandardMaterial({ color: 0x242a34, metalness: 0.8, roughness: 0.34 });

    const cursorGeo = makeChamferedBoxGeo(0.014, 0.008, 0.018, 0.002, 1);

    disposables.push(
      tubGeo, bezelGeo, trimGeo, edgeGlowGeo, standGeo, cursorGeo,
      keybed.frameGeo, keybed.whiteKeysGeo, keybed.blackKeysGeo, keybed.siliconeGeo,
      keybed.pcbGeo, keybed.batteryGeo, keybed.knobBodyGeo, keybed.knobRingGeo,
      keybed.padGeo, keybed.oledFrameGeo, keybed.oledScreenGeo,
      neck.shellGeo, neck.trimGeo, neck.ribbonGlowGeo, neck.modWheelGeo,
      bodyMat, chassisDarkMat, whiteMat, blackMat, siliconeMat, pcbMat,
      batteryMat, ledMat, padMat, oledMat, standMat,
    );

    const root = new THREE.Group();
    root.name = 'keytar_synth_v2_root';

    const standGroup = new THREE.Group();
    standGroup.name = 'keytar_studio_stand';
    const standMesh = new THREE.Mesh(standGeo, standMat);
    standMesh.castShadow = true;
    standMesh.receiveShadow = true;
    standGroup.add(standMesh);
    root.add(standGroup);

    // Tilted Instrument Pivot resting cleanly in the A-frame cradle
    const bodyPivot = new THREE.Group();
    bodyPivot.name = 'keytar_instrument_pivot';
    bodyPivot.position.set(0.06, 0.165, 0.02);
    bodyPivot.rotation.x = THREE.MathUtils.degToRad(standTiltDeg);
    root.add(bodyPivot);

    // Tier 1: Lower Chassis Tub
    const tierTub = new THREE.Group();
    tierTub.name = 'keytar_chassis_tub';
    const tubMesh = new THREE.Mesh(tubGeo, chassisDarkMat);
    tubMesh.castShadow = true;
    tubMesh.receiveShadow = true;
    tierTub.add(tubMesh);

    // Tier 2: Internal DSP PCB & 18650 Battery Pack
    const tierPcb = new THREE.Group();
    tierPcb.name = 'keytar_dsp_electronics';
    tierPcb.add(new THREE.Mesh(keybed.pcbGeo, pcbMat), new THREE.Mesh(keybed.batteryGeo, batteryMat));

    // Tier 3: Fulcrum Keybed Assembly
    const tierKeybed = new THREE.Group();
    tierKeybed.name = 'keytar_keybed_assembly';
    const wMesh = new THREE.Mesh(keybed.whiteKeysGeo, whiteMat);
    const bMesh = new THREE.Mesh(keybed.blackKeysGeo, blackMat);
    wMesh.castShadow = true;
    bMesh.castShadow = true;
    tierKeybed.add(
      new THREE.Mesh(keybed.frameGeo, chassisDarkMat),
      wMesh,
      bMesh,
      new THREE.Mesh(keybed.siliconeGeo, siliconeMat),
    );
    const animKeys: THREE.Mesh[] = [];
    for (const kp of keybed.animatedKeyPositions) {
      const kGeo = makeChamferedBoxGeo(kp.w, 0.017, kp.l, 0.0022, 1);
      disposables.push(kGeo);
      const km = new THREE.Mesh(kGeo, whiteMat);
      km.position.set(kp.x, kp.y, kp.z);
      km.castShadow = true;
      tierKeybed.add(km);
      animKeys.push(km);
    }

    // Tier 4: Sculpted Top Bezel & Left-Hand Performance Neck
    const tierBezelNeck = new THREE.Group();
    tierBezelNeck.name = 'keytar_bezel_and_neck';
    const bezelMesh = new THREE.Mesh(bezelGeo, bodyMat);
    bezelMesh.castShadow = true;
    bezelMesh.receiveShadow = true;
    tierBezelNeck.add(bezelMesh, new THREE.Mesh(trimGeo, chassisDarkMat));

    const neckGroup = new THREE.Group();
    neckGroup.name = 'keytar_neck_assembly';
    neckGroup.position.set(-halfW - 0.068, 0.012, -0.025);
    const neckShellMesh = new THREE.Mesh(neck.shellGeo, bodyMat);
    neckShellMesh.castShadow = true;
    neckGroup.add(
      neckShellMesh,
      new THREE.Mesh(neck.trimGeo, chassisDarkMat),
      new THREE.Mesh(neck.ribbonGlowGeo, ledMat),
    );
    const cursorMesh = new THREE.Mesh(cursorGeo, ledMat);
    cursorMesh.position.copy(neck.cursorBasePos);
    neckGroup.add(cursorMesh);

    const modWheel = new THREE.Mesh(neck.modWheelGeo, chassisDarkMat);
    modWheel.name = 'keytar_mod_wheel';
    const cantRad = THREE.MathUtils.degToRad(neckCantDeg);
    modWheel.position.set(-neckLength * 0.14, 0.018, 0.022).applyAxisAngle(new THREE.Vector3(0, 1, 0), cantRad);
    neckGroup.add(modWheel);
    tierBezelNeck.add(neckGroup);

    // Tier 5: Control Deck (OLED Scope, 4 Knurled Knobs, RGB Pads & Edge-Blade Glow)
    const tierControls = new THREE.Group();
    tierControls.name = 'keytar_control_deck';
    tierControls.add(
      new THREE.Mesh(edgeGlowGeo, ledMat),
      new THREE.Mesh(keybed.knobBodyGeo, chassisDarkMat),
      new THREE.Mesh(keybed.knobRingGeo, ledMat),
      new THREE.Mesh(keybed.padGeo, padMat),
      new THREE.Mesh(keybed.oledFrameGeo, chassisDarkMat),
      new THREE.Mesh(keybed.oledScreenGeo, oledMat),
    );

    bodyPivot.add(tierTub, tierPcb, tierKeybed, tierBezelNeck, tierControls);

    return {
      root,
      needsContinuousLoop: true,
      update(_dt, elapsed, explodeM) {
        tierTub.position.y = -explodeM * 0.45;
        tierPcb.position.y = explodeM * 0.15;
        tierKeybed.position.y = explodeM * 0.55;
        tierBezelNeck.position.y = explodeM * 1.05;
        tierControls.position.y = explodeM * 1.55;

        // Live demo riff key-presses + glowing ribbon cursor sweep
        animKeys.forEach((km, idx) => {
          const phase = Math.sin(elapsed * 4.5 - idx * 1.45);
          const press = phase > 0.52 ? (phase - 0.52) / 0.48 : 0;
          km.rotation.x = press * 0.095;
          km.position.y = keybed.animatedKeyPositions[idx].y - press * 0.004;
        });
        const slide = Math.sin(elapsed * 2.1) * neckLength * 0.22;
        cursorMesh.position.set(
          neck.cursorBasePos.x + Math.cos(cantRad) * slide,
          neck.cursorBasePos.y,
          neck.cursorBasePos.z - Math.sin(cantRad) * slide,
        );
        modWheel.rotation.z = Math.sin(elapsed * 1.7) * 0.55;
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const gp = recipe.geometryParams;
    const whiteCount = Math.max(15, Math.min(29, Math.round((gp.keyCount ?? 37) * 0.595)));
    const kw = whiteCount * 0.0225;
    const neckLen = gp.neckLength ?? 0.35;
    return `
  const kw = ${kw.toFixed(3)};
  const body = new THREE.Mesh(new THREE.BoxGeometry(kw + 0.18, 0.048, 0.25), primaryMat);
  body.position.set(0.02, 0.16, 0);
  body.rotation.x = ${THREE.MathUtils.degToRad(gp.standTiltDeg ?? 42).toFixed(3)};
  root.add(body);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(${neckLen.toFixed(3)}, 0.042, 0.072), secondaryMat);
  neck.position.set(${(-kw * 0.5 - neckLen * 0.5 - 0.06).toFixed(3)}, 0.17, -0.02);
  neck.rotation.x = body.rotation.x;
  root.add(neck);
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(${(neckLen * 0.55).toFixed(3)}, 0.008, 0.018), accentMat);
  ribbon.position.set(${(-kw * 0.5 - neckLen * 0.44 - 0.06).toFixed(3)}, 0.195, -0.01);
  ribbon.rotation.x = body.rotation.x;
  root.add(ribbon);`;
  },
};
