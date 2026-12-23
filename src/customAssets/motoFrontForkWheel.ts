import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeCustomRecipe } from './recipeHelper';
import { makeBoltedFlangeRingGeo, makeChamferedBoxGeo, makeHydraulicHoseGeo } from './heavyEquipmentMath';
import { createVtolAvionicsTexture } from './vtolFuselageWing';

export interface MotoWheelParts {
  tireRubberGeo: THREE.BufferGeometry;
  rimSpokesGeo: THREE.BufferGeometry;
  brakeDiscSteelGeo: THREE.BufferGeometry;
  hubCarrierGeo: THREE.BufferGeometry;
}

/**
 * Reusable Motorcycle Wheel, LatheGeometry Profiled Tire (Slick / Dual-Sport / Knobby) & Dual 330mm Wave Brake Rotors.
 */
export function buildMotoWheelBrakeParts(opts: {
  outerRadius: number;
  tireWidth: number;
  rimRatio?: number; // ~0.72 for 17" sport, ~0.68 for ADV/MX
  treadMode: number; // 0=Sport Slick, 1=ADV Dual-Sport, 2=MX Knobby
  spokeStyle: number; // 0=Y-Spoke Cast, 1=Cross-Spoke Wire
  dualDisc: boolean;
}): MotoWheelParts {
  const R = opts.outerRadius;
  const W = opts.tireWidth;
  const rimR = R * (opts.rimRatio ?? 0.72);
  const hw = W * 0.5;

  const rubberParts: THREE.BufferGeometry[] = [];
  const rimParts: THREE.BufferGeometry[] = [];
  const discParts: THREE.BufferGeometry[] = [];
  const hubParts: THREE.BufferGeometry[] = [];

  // 1. LatheGeometry Curved Motorcycle Tire Profile (rounded crown for high-angle lean!)
  const crownR = opts.treadMode === 2 ? R * 0.945 : R;
  const prof: THREE.Vector2[] = [];
  const segs = 12;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs; // 0 -> 1 across tire cross-section
    const ang = (t - 0.5) * Math.PI * 1.15;
    const yLat = Math.sin(ang) * hw;
    const rad = rimR + (crownR - rimR) * (0.28 + 0.72 * Math.cos(ang));
    prof.push(new THREE.Vector2(Math.max(rimR * 0.95, rad), yLat));
  }
  const tireLathe = new THREE.LatheGeometry(prof, 28);
  tireLathe.rotateZ(-Math.PI / 2); // Wheel axle along X!
  rubberParts.push(tireLathe);

  // Optional MX Knobby or ADV Dual-Sport tread blocks
  if (opts.treadMode >= 1) {
    const knobCount = opts.treadMode === 2 ? 20 : 18;
    const knobH = opts.treadMode === 2 ? R * 0.055 : R * 0.024;
    for (let i = 0; i < knobCount; i++) {
      const a = (i / knobCount) * Math.PI * 2;
      const centerKnob = new THREE.BoxGeometry(W * 0.34, knobH, W * 0.24);
      centerKnob.translate(0, crownR + knobH * 0.38, 0);
      centerKnob.rotateX(a);
      rubberParts.push(centerKnob);

      for (const sgn of [-1, 1]) {
        const sideKnob = new THREE.BoxGeometry(W * 0.24, knobH * 0.9, W * 0.22);
        sideKnob.rotateZ(-sgn * 0.42);
        sideKnob.translate(sgn * W * 0.34, crownR * 0.96, 0);
        sideKnob.rotateX(a + Math.PI / knobCount);
        rubberParts.push(sideKnob);
      }
    }
  }

  // 2. Wheel Rim Barrel + Beaded Flange Lips + Cast Y-Spokes or Cross-Spokes
  const barrel = new THREE.CylinderGeometry(rimR, rimR, W * 0.62, 24, 1, true);
  barrel.rotateZ(Math.PI / 2);
  rimParts.push(barrel);

  for (const sgn of [-1, 1]) {
    const lip = new THREE.TorusGeometry(rimR, R * 0.022, 8, 24);
    lip.rotateY(Math.PI / 2);
    lip.translate(sgn * W * 0.30, 0, 0);
    rimParts.push(lip);
  }

  const hubR = rimR * 0.24;
  const hubCyl = new THREE.CylinderGeometry(hubR, hubR, W * 0.72, 16);
  hubCyl.rotateZ(Math.PI / 2);
  hubParts.push(hubCyl);

  if (opts.spokeStyle === 0) {
    // 5 Split Y-Spoke Forged Aluminum Racing Rim
    const spokeLen = rimR - hubR + 0.01;
    for (let i = 0; i < 5; i++) {
      const baseA = (i / 5) * Math.PI * 2;
      for (const sgn of [-1, 1]) {
        const sp = makeChamferedBoxGeo(W * 0.14, spokeLen, R * 0.042, 0.004, 1);
        sp.rotateX(sgn * 0.16);
        sp.translate(0, hubR + spokeLen * 0.48, 0);
        sp.rotateX(baseA);
        rimParts.push(sp);
      }
    }
  } else {
    // Cross-Laced Wire Spoke ADV / MX Rim (16 spokes)
    const spokeLen = rimR - hubR + 0.01;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const side = (i & 1) === 0 ? 1 : -1;
      const wire = new THREE.CylinderGeometry(0.004, 0.004, spokeLen, 5);
      wire.rotateZ(side * 0.14);
      wire.translate(side * W * 0.12, hubR + spokeLen * 0.48, 0);
      wire.rotateX(a);
      rimParts.push(wire);
    }
  }

  // 3. 330mm Floating Wave Brake Rotor(s) + Carrier Spider + Slotted ABS Tone Ring
  const rotorR = Math.min(rimR * 0.78, 0.165);
  const rotorInnerR = rotorR * 0.68;
  const discSides = opts.dualDisc ? [-1, 1] : [1];

  for (const sgn of discSides) {
    const dx = sgn * (W * 0.34 + 0.014);
    // Outer stainless braking track ring
    const trackShape = new THREE.Shape();
    trackShape.absarc(0, 0, rotorR, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, rotorInnerR, 0, Math.PI * 2, true);
    trackShape.holes.push(hole);

    const rotorGeo = new THREE.ExtrudeGeometry(trackShape, {
      depth: 0.005,
      bevelEnabled: false,
      curveSegments: 24,
    });
    rotorGeo.translate(0, 0, -0.0025);
    rotorGeo.rotateY(Math.PI / 2);
    rotorGeo.translate(dx, 0, 0);
    discParts.push(rotorGeo);

    // Floating bobbins + inner anodized carrier
    const bobbins = makeBoltedFlangeRingGeo(rotorInnerR * 1.02, 8, 0.007, 0.010, 'x');
    bobbins.translate(dx, 0, 0);
    hubParts.push(bobbins);

    for (let s = 0; s < 6; s++) {
      const sa = (s / 6) * Math.PI * 2;
      const arm = new THREE.BoxGeometry(0.006, rotorInnerR - hubR, 0.018);
      arm.translate(dx, hubR + (rotorInnerR - hubR) * 0.5, 0);
      arm.rotateX(sa);
      hubParts.push(arm);
    }
  }

  // Slotted ABS Tone Ring on right side
  const absRing = new THREE.TorusGeometry(hubR * 1.45, 0.005, 6, 20);
  absRing.rotateY(Math.PI / 2);
  absRing.translate(-W * 0.32, 0, 0);
  discParts.push(absRing);

  return {
    tireRubberGeo: mergeStaticGeometries(rubberParts),
    rimSpokesGeo: mergeStaticGeometries(rimParts),
    brakeDiscSteelGeo: mergeStaticGeometries(discParts),
    hubCarrierGeo: mergeStaticGeometries(hubParts),
  };
}

export interface MotoUsdForkParts {
  outerTubesGoldGeo: THREE.BufferGeometry;
  innerStanchionsChromeGeo: THREE.BufferGeometry;
  clampsBarsDarkGeo: THREE.BufferGeometry;
  fenderBodyGeo: THREE.BufferGeometry;
  calipersAccentGeo: THREE.BufferGeometry;
  headlightLensGeo: THREE.BufferGeometry;
  tftScreenGeo: THREE.BufferGeometry;
}

/**
 * Reusable USD Inverted Front Fork, Machined Triple Clamps, Radial Brake Calipers, Handlebar Cockpit, TFT Dash & LED Headlight.
 * Authored in steering-head local frame: origin = steering head center, -Y points down the fork axis toward the front axle, +Z points forward perpendicular to fork axis.
 */
export function buildMotoUsdForkParts(opts: {
  forkLength: number;
  clampOffset: number;
  frontTireR: number;
  frontTireW: number;
  bikeClass: number; // 0=Sport, 1=Cruiser, 2=ADV, 3=DirtMX, 4=Electric
  forkHalfSpan?: number;
}): MotoUsdForkParts {
  const L = opts.forkLength;
  const off = opts.clampOffset;
  const halfSpan = opts.forkHalfSpan ?? 0.105;

  const goldParts: THREE.BufferGeometry[] = [];
  const chromeParts: THREE.BufferGeometry[] = [];
  const darkParts: THREE.BufferGeometry[] = [];
  const fenderParts: THREE.BufferGeometry[] = [];
  const caliperParts: THREE.BufferGeometry[] = [];
  const lensParts: THREE.BufferGeometry[] = [];

  // 1. Machined Billet Upper & Lower Triple Clamps (chamfered 1.5mm!)
  const stem = new THREE.CylinderGeometry(0.017, 0.019, 0.20, 12);
  stem.translate(0, -0.09, 0);
  darkParts.push(stem);

  for (const cy of [0.0, -0.175]) {
    const bridge = makeChamferedBoxGeo(halfSpan * 2 + 0.068, 0.026, 0.072, 0.004, 1);
    bridge.translate(0, cy, off * 0.55);
    darkParts.push(bridge);
  }

  // 2. Inverted USD Fork Legs (upper gold outer tubes + lower chrome inner stanchions + radial caliper axle feet)
  const outerLen = L * 0.62;
  const innerLen = L * 0.48;
  for (const sgn of [-1, 1]) {
    const fx = sgn * halfSpan;
    const outer = new THREE.CylinderGeometry(0.026, 0.025, outerLen, 14);
    outer.translate(fx, -outerLen * 0.46, off);
    goldParts.push(outer);

    const sealCap = new THREE.CylinderGeometry(0.028, 0.027, 0.022, 14);
    sealCap.translate(fx, -outerLen * 0.96, off);
    darkParts.push(sealCap);

    const inner = new THREE.CylinderGeometry(0.021, 0.021, innerLen, 14);
    inner.translate(fx, -L + innerLen * 0.5, off);
    chromeParts.push(inner);

    // Axle pinch foot
    const foot = makeChamferedBoxGeo(0.046, 0.076, 0.064, 0.006, 1);
    foot.translate(fx, -L + 0.01, off);
    darkParts.push(foot);

    // Radial 4-Piston Monobloc Brake Caliper mounted aft of fork foot
    if (sgn > 0 || opts.bikeClass !== 3) {
      const cal = makeChamferedBoxGeo(0.056, 0.092, 0.068, 0.008, 1);
      cal.translate(sgn * (opts.frontTireW * 0.34 + 0.022), -L + 0.04, off - 0.125);
      caliperParts.push(cal);
    }
  }

  // Front Axle Shaft
  const axle = new THREE.CylinderGeometry(0.013, 0.013, halfSpan * 2 + 0.055, 12);
  axle.rotateZ(Math.PI / 2);
  axle.translate(0, -L, off);
  chromeParts.push(axle);

  // 3. Front Fender (High MX fender on Dirt/MX, hugged top-crown sport/ADV fender on others)
  if (opts.bikeClass === 3) {
    const hiFender = makeChamferedBoxGeo(0.14, 0.024, 0.44, 0.008, 1);
    hiFender.rotateX(-0.18);
    hiFender.translate(0, -0.22, off + 0.14);
    fenderParts.push(hiFender);
  } else {
    // After rotateZ(PI/2), cylinder vertex (r*sin(theta), y, r*cos(theta)) maps to (-y, r*sin(theta), r*cos(theta)).
    // So +Y top of the tire is at theta = PI/2! Span [-0.62, +0.72] rad around PI/2 to hug the top crown cleanly.
    const fendR = opts.frontTireR + 0.024;
    const fendOuter = new THREE.CylinderGeometry(
      fendR,
      fendR,
      opts.frontTireW + 0.026,
      18,
      1,
      true,
      Math.PI * 0.5 - 0.62,
      1.34,
    );
    fendOuter.rotateZ(Math.PI / 2);
    fendOuter.translate(0, -L, off);
    fenderParts.push(fendOuter);

    // Subtle sculpted front fender fork-mount side brackets
    for (const sgn of [-1, 1]) {
      const brk = makeChamferedBoxGeo(0.012, 0.10, 0.075, 0.003, 1);
      brk.translate(sgn * (opts.frontTireW * 0.5 + 0.016), -L + fendR * 0.72, off + 0.01);
      fenderParts.push(brk);
    }
  }

  // 4. Handlebars (Sport Clip-Ons vs Cruiser Pullback vs ADV/MX Tapered Fatbars) + Grips & Levers
  const barHalfW = opts.bikeClass === 0 ? 0.31 : opts.bikeClass === 1 ? 0.39 : 0.37;
  const barY = opts.bikeClass === 0 ? -0.025 : opts.bikeClass === 1 ? 0.14 : 0.085;
  const barSweepZ = opts.bikeClass === 1 ? -0.14 : -0.04;

  if (opts.bikeClass === 0) {
    // Low dropped sport clip-on bars clamped below upper triple
    for (const sgn of [-1, 1]) {
      const clip = new THREE.CylinderGeometry(0.013, 0.013, barHalfW - halfSpan + 0.04, 10);
      clip.rotateZ(Math.PI / 2);
      clip.rotateY(sgn * 0.24);
      clip.rotateZ(-sgn * 0.12);
      clip.translate(sgn * (halfSpan + (barHalfW - halfSpan) * 0.5), barY, off - 0.02);
      darkParts.push(clip);
    }
  } else {
    // One-piece tapered handlebar with twin risers
    for (const sgn of [-1, 1]) {
      const riser = new THREE.CylinderGeometry(0.015, 0.017, barY + 0.02, 10);
      riser.translate(sgn * 0.048, barY * 0.5, off * 0.4);
      darkParts.push(riser);
    }
    const barPts = [
      new THREE.Vector3(-barHalfW, barY, barSweepZ),
      new THREE.Vector3(-0.12, barY, off * 0.4),
      new THREE.Vector3(0.12, barY, off * 0.4),
      new THREE.Vector3(barHalfW, barY, barSweepZ),
    ];
    darkParts.push(makeHydraulicHoseGeo(barPts, 0.014, 14));
  }

  // Hand grips + brake/clutch levers
  for (const sgn of [-1, 1]) {
    const grip = new THREE.CylinderGeometry(0.017, 0.017, 0.12, 10);
    grip.rotateZ(Math.PI / 2);
    grip.rotateY(sgn * 0.18);
    grip.translate(sgn * (barHalfW - 0.03), barY, barSweepZ - 0.01);
    darkParts.push(grip);

    const lever = makeChamferedBoxGeo(0.11, 0.010, 0.018, 0.002, 1);
    lever.rotateY(sgn * 0.22);
    lever.translate(sgn * (barHalfW - 0.05), barY - 0.008, barSweepZ + 0.042);
    chromeParts.push(lever);

    // Wrap-around rally handguards on ADV & Dirt MX fatbars
    if (opts.bikeClass === 2 || opts.bikeClass === 3) {
      const guard = makeChamferedBoxGeo(0.13, 0.058, 0.016, 0.005, 1);
      guard.rotateY(sgn * 0.22);
      guard.translate(sgn * (barHalfW - 0.045), barY + 0.004, barSweepZ + 0.064);
      fenderParts.push(guard);
    }
  }

  // 5. 5" TFT Digital Gauge Pod + Fork-Clamped Halo LED Headlight (Cruiser / MX / Street Naked)
  const dashPod = makeChamferedBoxGeo(0.145, 0.088, 0.034, 0.008, 1);
  dashPod.rotateX(-0.45);
  dashPod.translate(0, 0.065, off + 0.075);
  darkParts.push(dashPod);

  const tftScreenGeo = new THREE.PlaneGeometry(0.124, 0.068);
  tftScreenGeo.rotateX(Math.PI - 0.45);
  tftScreenGeo.rotateZ(Math.PI);
  tftScreenGeo.translate(0, 0.074, off + 0.056);

  if (opts.bikeClass === 1 || opts.bikeClass === 3 || opts.bikeClass === 4) {
    // Fork-steered LED Headlight Housing & Halo DRL Lens (Superbike & ADV mount dual LED headlights in the chassis nose fairing!)
    const hlHousing = makeChamferedBoxGeo(opts.bikeClass === 3 ? 0.21 : 0.19, 0.15, 0.10, 0.022, 2);
    hlHousing.translate(0, -0.095, off + 0.088);
    darkParts.push(hlHousing);

    if (opts.bikeClass === 4) {
      // Cyber horizontal LED lightbar + halo projector for 800V Electric Streetfighter
      const barLens = makeChamferedBoxGeo(0.16, 0.028, 0.022, 0.005, 1);
      barLens.translate(0, -0.072, off + 0.138);
      lensParts.push(barLens);
    }
    const hlLens = new THREE.CylinderGeometry(0.048, 0.052, 0.024, 18);
    hlLens.rotateX(Math.PI / 2);
    hlLens.translate(0, -0.102, off + 0.138);
    lensParts.push(hlLens);
  }

  return {
    outerTubesGoldGeo: mergeStaticGeometries(goldParts),
    innerStanchionsChromeGeo: mergeStaticGeometries(chromeParts),
    clampsBarsDarkGeo: mergeStaticGeometries(darkParts),
    fenderBodyGeo: mergeStaticGeometries(fenderParts),
    calipersAccentGeo: caliperParts.length > 0 ? mergeStaticGeometries(caliperParts) : new THREE.BoxGeometry(0.001, 0.001, 0.001),
    headlightLensGeo: lensParts.length > 0 ? mergeStaticGeometries(lensParts) : new THREE.BoxGeometry(0.001, 0.001, 0.001),
    tftScreenGeo,
  };
}

/**
 * Standalone Motorcycle Sub-Part 1: Motorcycle Wheel, Tire & Radial Brakes
 */
export const MOTO_WHEEL_BRAKE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'moto_wheel_brake',
  shortLabel: 'Moto Wheel & Brakes',
  name: 'Motorcycle Wheel, Lathe Tire & Dual 330mm Radial Brakes',
  category: 'Motorcycles & Two-Wheelers',
  description:
    'Lathe-profiled lean-crown motorcycle tire (Sport slick, ADV dual-sport, or MX knobby) mounted on forged Y-spoke or wire-spoked rim with dual 330mm floating brake rotors and ABS tone ring.',
  sliders: [
    { key: 'treadMode', label: 'Tire (0=Slick 1=ADV 2=MX Knobby)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'spokeStyle', label: 'Rim (0=Forged Y-Spoke 1=Wire)', min: 0, max: 1, step: 1, unit: '' },
    { key: 'outerRadius', label: 'Outer Tire Radius', min: 0.28, max: 0.39, step: 0.005, unit: 'm' },
    { key: 'tireWidth', label: 'Tire Section Width', min: 0.09, max: 0.24, step: 0.01, unit: 'm' },
    { key: 'dualDisc', label: 'Brake Rotors (0=Single 1=Dual 330mm)', min: 0, max: 1, step: 1, unit: '' },
    { key: 'wheelRpm', label: 'Spin Speed', min: 0, max: 80, step: 5, unit: 'rpm' },
  ],
  presets: [
    {
      id: 'moto_wheel_superbike_17',
      label: 'Superbike 17" Slick + Dual 330mm',
      recipe: makeCustomRecipe({
        customAssetId: 'moto_wheel_brake',
        presetId: 'moto_wheel_superbike_17',
        name: 'Superbike 17" Forged Wheel & Dual 330mm Rotors',
        seed: 9301,
        geometryParams: { treadMode: 0, spokeStyle: 0, outerRadius: 0.31, tireWidth: 0.19, dualDisc: 1, wheelRpm: 35 },
        baseColor: '#d97706',
        accentColor: '#dc2626',
        massKg: 11.4,
      }),
    },
    {
      id: 'moto_wheel_adv_19',
      label: 'ADV 19" Cross-Spoke Dual-Sport',
      recipe: makeCustomRecipe({
        customAssetId: 'moto_wheel_brake',
        presetId: 'moto_wheel_adv_19',
        name: 'ADV 19" Cross-Spoke Tubeless Wheel',
        seed: 9302,
        geometryParams: { treadMode: 1, spokeStyle: 1, outerRadius: 0.346, tireWidth: 0.13, dualDisc: 1, wheelRpm: 30 },
        baseColor: '#d4af37',
        accentColor: '#2563eb',
        massKg: 13.2,
      }),
    },
    {
      id: 'moto_wheel_mx_21',
      label: 'Dirt MX 21" Knobby',
      recipe: makeCustomRecipe({
        customAssetId: 'moto_wheel_brake',
        presetId: 'moto_wheel_mx_21',
        name: 'MX 21" Wire-Spoked Knobby Wheel',
        seed: 9303,
        geometryParams: { treadMode: 2, spokeStyle: 1, outerRadius: 0.376, tireWidth: 0.095, dualDisc: 0, wheelRpm: 25 },
        baseColor: '#1f252e',
        accentColor: '#f97316',
        massKg: 9.1,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const parts = buildMotoWheelBrakeParts({
      outerRadius: gp.outerRadius ?? 0.31,
      tireWidth: gp.tireWidth ?? 0.19,
      treadMode: Math.round(gp.treadMode ?? 0),
      spokeStyle: Math.round(gp.spokeStyle ?? 0),
      dualDisc: Math.round(gp.dualDisc ?? 1) === 1,
    });
    const rpm = gp.wheelRpm ?? 35;

    const tireMat = new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.86, metalness: 0.06 });
    const rimMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(recipe.materialParams.baseColor || '#d97706'), roughness: 0.24, metalness: 0.86, clearcoat: 0.45 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xd8e0ea, roughness: 0.20, metalness: 0.94 });
    const hubMat = new THREE.MeshStandardMaterial({ color: 0x222730, roughness: 0.34, metalness: 0.78 });

    const disposables: Array<{ dispose: () => void }> = [
      parts.tireRubberGeo, parts.rimSpokesGeo, parts.brakeDiscSteelGeo, parts.hubCarrierGeo,
      tireMat, rimMat, steelMat, hubMat,
    ];

    const root = new THREE.Group();
    root.name = 'moto_wheel_brake_root';

    const spinGroup = new THREE.Group();
    spinGroup.name = 'moto_wheel_spin';
    spinGroup.position.y = gp.outerRadius ?? 0.31;
    spinGroup.add(
      new THREE.Mesh(parts.tireRubberGeo, tireMat),
      new THREE.Mesh(parts.rimSpokesGeo, rimMat),
      new THREE.Mesh(parts.brakeDiscSteelGeo, steelMat),
      new THREE.Mesh(parts.hubCarrierGeo, hubMat),
    );
    root.add(spinGroup);

    return {
      root,
      needsContinuousLoop: true,
      update(_dt, elapsed) {
        if (rpm > 0) {
          spinGroup.rotation.x = elapsed * (rpm / 60) * Math.PI * 2;
        }
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const r = (recipe.geometryParams.outerRadius ?? 0.31).toFixed(2);
    return `
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(${r}, 0.06, 12, 24), primaryMat);
  wheel.rotation.y = Math.PI / 2;
  wheel.position.y = ${r};
  root.add(wheel);`;
  },
};

/**
 * Standalone Motorcycle Sub-Part 2: USD Inverted Fork, Triple Clamps, Radial Calipers & TFT Cockpit
 */
export const MOTO_USD_FORK_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'moto_usd_fork',
  shortLabel: 'USD Fork & Cockpit',
  name: 'Inverted USD Fork, Billet Triple Clamps, Calipers & TFT Dash',
  category: 'Motorcycles & Two-Wheelers',
  description:
    'Inverted TiN-gold USD front suspension fork with billet triple clamps, live prismatic fork compression travel, radial 4-piston monobloc calipers, clip-on/fatbar cockpit, glowing 5" TFT gauge, and LED halo headlight.',
  sliders: [
    { key: 'bikeClass', label: 'Class (0=Sport 1=Cruiser 2=ADV 3=MX)', min: 0, max: 3, step: 1, unit: '' },
    { key: 'rakeDeg', label: 'Steering Rake Angle', min: 22, max: 34, step: 0.5, unit: '°' },
    { key: 'forkStrokeM', label: 'Fork Travel Stroke', min: 0.12, max: 0.31, step: 0.01, unit: 'm' },
    { key: 'compress', label: 'Prismatic Fork Compression', min: 0, max: 1, step: 0.05, unit: 'x' },
    { key: 'clampOffsetM', label: 'Triple Clamp Offset', min: 0.02, max: 0.06, step: 0.002, unit: 'm' },
    { key: 'caliperTone', label: 'Caliper (0=Gold 1=Red 2=Dark)', min: 0, max: 2, step: 1, unit: '' },
  ],
  presets: [
    {
      id: 'moto_fork_ohlins_sport',
      label: 'Sport 43mm Gold TiN USD',
      recipe: makeCustomRecipe({
        customAssetId: 'moto_usd_fork',
        presetId: 'moto_fork_ohlins_sport',
        name: 'Sport 43mm Gold TiN USD Fork & Clip-Ons',
        seed: 9311,
        geometryParams: { bikeClass: 0, rakeDeg: 24, forkStrokeM: 0.125, compress: 0.28, clampOffsetM: 0.028, caliperTone: 1 },
        baseColor: '#d4a63a',
        accentColor: '#dc2626',
        massKg: 14.5,
      }),
    },
    {
      id: 'moto_fork_mx_310mm',
      label: 'MX 48mm Long-Travel (310mm)',
      recipe: makeCustomRecipe({
        customAssetId: 'moto_usd_fork',
        presetId: 'moto_fork_mx_310mm',
        name: 'MX 48mm 310mm Long-Travel USD Fork',
        seed: 9312,
        geometryParams: { bikeClass: 3, rakeDeg: 26.5, forkStrokeM: 0.31, compress: 0.25, clampOffsetM: 0.022, caliperTone: 0 },
        baseColor: '#c0c8d4',
        accentColor: '#f97316',
        massKg: 12.8,
      }),
    },
    {
      id: 'moto_fork_cruiser_32deg',
      label: 'Cruiser 32° Rake Pullback',
      recipe: makeCustomRecipe({
        customAssetId: 'moto_usd_fork',
        presetId: 'moto_fork_cruiser_32deg',
        name: 'Cruiser 32° Rake 49mm Fork & Pullback Bars',
        seed: 9313,
        geometryParams: { bikeClass: 1, rakeDeg: 32, forkStrokeM: 0.12, compress: 0.3, clampOffsetM: 0.055, caliperTone: 2 },
        baseColor: '#1f252e',
        accentColor: '#38bdf8',
        massKg: 18.2,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const bikeClass = Math.round(gp.bikeClass ?? 0);
    const rakeRad = THREE.MathUtils.degToRad(gp.rakeDeg ?? 24);
    const stroke = gp.forkStrokeM ?? 0.125;
    const comp = gp.compress ?? 0.28;
    const forkLen = (bikeClass === 3 ? 0.90 : 0.74) - (comp - 0.28) * stroke;

    const disposables: Array<{ dispose: () => void }> = [];
    const tftTex = createVtolAvionicsTexture(disposables);

    const parts = buildMotoUsdForkParts({
      forkLength: forkLen,
      clampOffset: gp.clampOffsetM ?? 0.028,
      frontTireR: bikeClass === 3 ? 0.376 : 0.305,
      frontTireW: bikeClass === 3 ? 0.095 : 0.12,
      bikeClass,
    });

    const calColors = [0xd4a63a, 0xdc2626, 0x252b34];
    const goldMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(recipe.materialParams.baseColor || '#d4a63a'), roughness: 0.20, metalness: 0.92 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6eef8, roughness: 0.12, metalness: 0.96 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e242e, roughness: 0.38, metalness: 0.78 });
    const fenderMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(recipe.materialParams.accentColor || '#dc2626'), roughness: 0.24, metalness: 0.32, clearcoat: 0.78 });
    const calMat = new THREE.MeshStandardMaterial({ color: calColors[Math.round(gp.caliperTone ?? 1)] ?? 0xdc2626, roughness: 0.26, metalness: 0.72 });
    const lensMat = new THREE.MeshStandardMaterial({ color: 0xf0f9ff, emissive: 0xbae6fd, emissiveIntensity: 1.8 });
    const tftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tftTex ?? null, emissive: 0x18a0c8, emissiveMap: tftTex ?? null, emissiveIntensity: 1.35 });

    disposables.push(
      parts.outerTubesGoldGeo, parts.innerStanchionsChromeGeo, parts.clampsBarsDarkGeo,
      parts.fenderBodyGeo, parts.calipersAccentGeo, parts.headlightLensGeo, parts.tftScreenGeo,
      goldMat, chromeMat, darkMat, fenderMat, calMat, lensMat, tftMat,
    );

    const root = new THREE.Group();
    root.name = 'moto_usd_fork_root';

    const forkGroup = new THREE.Group();
    forkGroup.name = 'moto_fork_assembly';
    forkGroup.position.y = forkLen * Math.cos(rakeRad) + 0.05;
    forkGroup.rotation.x = -rakeRad;
    forkGroup.add(
      new THREE.Mesh(parts.outerTubesGoldGeo, goldMat),
      new THREE.Mesh(parts.innerStanchionsChromeGeo, chromeMat),
      new THREE.Mesh(parts.clampsBarsDarkGeo, darkMat),
      new THREE.Mesh(parts.fenderBodyGeo, fenderMat),
      new THREE.Mesh(parts.calipersAccentGeo, calMat),
      new THREE.Mesh(parts.headlightLensGeo, lensMat),
      new THREE.Mesh(parts.tftScreenGeo, tftMat),
    );
    root.add(forkGroup);

    return {
      root,
      needsContinuousLoop: false,
      update(_dt, _elapsed, explodeM) {
        forkGroup.position.y = forkLen * Math.cos(rakeRad) + 0.05 + explodeM * 0.22;
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody() {
    return `
  for (const sx of [-0.105, 0.105]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.021, 0.74, 12), primaryMat);
    leg.position.set(sx, 0.37, 0);
    root.add(leg);
  }`;
  },
};
