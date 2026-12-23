import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import { makeCustomRecipe } from './recipeHelper';

/**
 * Physical Planckian blackbody approximation (1800K candle/sodium -> 6500K daylight)
 * plus optional arcane fantasy/sci-fi emitter palettes.
 */
export function resolveLuminaireColor(kelvin: number, tintMode = 0): THREE.Color {
  if (tintMode === 1) return new THREE.Color(0x38bdf8); // Arcane Cyan
  if (tintMode === 2) return new THREE.Color(0xa855f7); // Void Violet
  if (tintMode === 3) return new THREE.Color(0x34d399); // Fel Emerald
  if (tintMode === 4) return new THREE.Color(0xff4d29); // Blood Ember

  const temp = THREE.MathUtils.clamp(kelvin, 1800, 6800) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }
  return new THREE.Color(
    THREE.MathUtils.clamp(r, 0, 255) / 255,
    THREE.MathUtils.clamp(g, 0, 255) / 255,
    THREE.MathUtils.clamp(b, 0, 255) / 255,
  );
}

export interface RecessedPuckBuildResult {
  canisterHeatsinkGeo: THREE.BufferGeometry;
  springClipBrassGeo: THREE.BufferGeometry;
  gimbalBezelGeo: THREE.BufferGeometry;
  emitterLensGeo: THREE.BufferGeometry;
  louverCageGeo: THREE.BufferGeometry;
}

/**
 * Builds an architectural CNC-machined Recessed Puck Luminaire:
 * Beveled ceiling trim ring, 16-blade radial extruded pin-fin aluminum heatsink canister,
 * dual coiled torsion-spring retention clips + trunnion ears, swiveling gimbal optic ring,
 * optional honeycomb anti-glare cross-louver & wire guard cage, and frosted COB emitter diffuser.
 * Oriented along +Y (trim faces -Y downward when mounted overhead, or +Y upward as deck uplight).
 */
export function buildRecessedPuckParts(options: {
  radiusM: number;
  finCount: number;
  includeLouver: boolean;
  includeWireCage: boolean;
}): RecessedPuckBuildResult {
  const { radiusM, finCount, includeLouver, includeWireCage } = options;
  const r = Math.max(0.06, radiusM);
  const bodyH = r * 1.15;

  const heatsinkParts: THREE.BufferGeometry[] = [];
  const clipParts: THREE.BufferGeometry[] = [];
  const gimbalParts: THREE.BufferGeometry[] = [];
  const louverParts: THREE.BufferGeometry[] = [];

  // 1. Outer Beveled Trim Flange Ring (at Y = 0..0.022*r) + Inner Driver Core Cylinder
  const outerFlange = new THREE.CylinderGeometry(r * 1.16, r * 1.22, r * 0.14, 28);
  outerFlange.translate(0, r * 0.07, 0);
  heatsinkParts.push(outerFlange);

  const coreCan = new THREE.CylinderGeometry(r * 0.68, r * 0.78, bodyH, 24);
  coreCan.translate(0, r * 0.14 + bodyH * 0.5, 0);
  heatsinkParts.push(coreCan);

  // Top junction driver cap + armored flex conduit gland nut
  const driverBox = new THREE.CylinderGeometry(r * 0.42, r * 0.46, r * 0.34, 16);
  driverBox.translate(0, r * 0.14 + bodyH + r * 0.17, 0);
  heatsinkParts.push(driverBox);

  // Radial CNC Heatsink Cooling Fins around upper canister
  const fins = Math.max(8, Math.round(finCount));
  for (let i = 0; i < fins; i++) {
    const ang = (i / fins) * Math.PI * 2;
    const fin = makeChamferedBoxGeo(r * 0.065, bodyH * 0.88, r * 0.32, r * 0.01, 1);
    fin.translate(0, r * 0.14 + bodyH * 0.52, r * 0.82);
    fin.rotateY(ang);
    heatsinkParts.push(fin);
  }

  // 2. Dual Coiled Torsion-Spring Ceiling Retention Clips & Stamped Mounting Ears
  for (const side of [-1, 1]) {
    const ear = makeChamferedBoxGeo(r * 0.14, r * 0.32, r * 0.18, r * 0.012, 1);
    ear.translate(side * r * 1.05, r * 0.28, 0);
    heatsinkParts.push(ear);

    // Helical spring coil barrel
    const coil = new THREE.CylinderGeometry(r * 0.09, r * 0.09, r * 0.22, 12);
    coil.rotateX(Math.PI / 2);
    coil.translate(side * r * 1.12, r * 0.34, 0);
    clipParts.push(coil);

    // Twin V-shaped spring wire arms extending outward & upward
    for (const zOff of [-r * 0.07, r * 0.07]) {
      const wireArm = new THREE.CylinderGeometry(r * 0.018, r * 0.018, r * 0.78, 8);
      wireArm.rotateZ(-side * 0.48);
      wireArm.translate(side * r * 1.32, r * 0.66, zOff);
      clipParts.push(wireArm);
    }
  }

  // 3. Swiveling Gimbal Inner Bezel & Deep Reflector Cone (centered at local gimbal pivot 0,0,0)
  const bezelRing = new THREE.TorusGeometry(r * 0.74, r * 0.10, 10, 24);
  bezelRing.rotateX(Math.PI / 2);
  gimbalParts.push(bezelRing);

  const reflector = new THREE.CylinderGeometry(r * 0.54, r * 0.72, r * 0.28, 22);
  reflector.translate(0, r * 0.12, 0);
  gimbalParts.push(reflector);

  // Frosted Prismatic COB LED Emitter Puck Lens
  const emitterLensGeo = new THREE.CylinderGeometry(r * 0.56, r * 0.58, r * 0.08, 24);
  emitterLensGeo.translate(0, -r * 0.01, 0);

  // 4. Optional Cross-Blade Honeycomb Anti-Glare Louver & Marine Wire Guard Cage
  if (includeLouver) {
    for (let k = -1; k <= 1; k++) {
      const span = Math.sqrt(Math.max(0.01, (r * 0.62) ** 2 - (k * r * 0.22) ** 2)) * 1.95;
      const bladeX = new THREE.BoxGeometry(span, r * 0.12, r * 0.025);
      bladeX.translate(0, -r * 0.06, k * r * 0.22);
      louverParts.push(bladeX);

      const bladeZ = new THREE.BoxGeometry(r * 0.025, r * 0.12, span);
      bladeZ.translate(k * r * 0.22, -r * 0.06, 0);
      louverParts.push(bladeZ);
    }
  }

  if (includeWireCage) {
    const guardRing = new THREE.TorusGeometry(r * 0.68, r * 0.022, 8, 20);
    guardRing.rotateX(Math.PI / 2);
    guardRing.translate(0, -r * 0.22, 0);
    louverParts.push(guardRing);

    for (let a = 0; a < 2; a++) {
      const arch = new THREE.TorusGeometry(r * 0.68, r * 0.02, 8, 18, Math.PI);
      arch.rotateZ(Math.PI);
      arch.rotateY((a * Math.PI) / 2);
      arch.translate(0, -r * 0.02, 0);
      louverParts.push(arch);
    }
  }

  const ensure = (arr: THREE.BufferGeometry[]) =>
    arr.length > 0 ? mergeStaticGeometries(arr) : new THREE.BoxGeometry(0.003, 0.003, 0.003);

  return {
    canisterHeatsinkGeo: ensure(heatsinkParts),
    springClipBrassGeo: ensure(clipParts),
    gimbalBezelGeo: ensure(gimbalParts),
    emitterLensGeo,
    louverCageGeo: ensure(louverParts),
  };
}

export interface LuminaireHeadBuildResult {
  frameMetalGeo: THREE.BufferGeometry;
  brassTrimGeo: THREE.BufferGeometry;
  glassDiffuserGeo: THREE.BufferGeometry | null;
  glowEmitterGeo: THREE.BufferGeometry;
}

/**
 * Builds 1 of 5 modular Luminaire Emitter Heads centered with bottom mount socket at (0, 0, 0):
 *  0 = 6-Sided Victorian Beveled Glass Street Lantern
 *  1 = CNC Finned Industrial Downlight Pod
 *  2 = Fluted Acorn / Opal Globe Diffuser
 *  3 = Arcane Levitating Runic Mana Crystal Cage
 *  4 = 100F Forged Iron Open-Flame Fire Brazier Basket
 */
export function buildLuminaireHeadParts(
  headStyle: number,
  scale = 1.0,
): LuminaireHeadBuildResult {
  const s = THREE.MathUtils.clamp(scale, 0.45, 1.85);
  const frameParts: THREE.BufferGeometry[] = [];
  const brassParts: THREE.BufferGeometry[] = [];
  const glassParts: THREE.BufferGeometry[] = [];
  const glowParts: THREE.BufferGeometry[] = [];

  const style = THREE.MathUtils.clamp(Math.round(headStyle), 0, 4);

  if (style === 0) {
    // 0: 6-Sided Victorian Beveled Glass Carriage/Street Lantern
    const neck = new THREE.CylinderGeometry(0.055 * s, 0.042 * s, 0.08 * s, 8);
    neck.translate(0, 0.04 * s, 0);
    brassParts.push(neck);

    const botCup = new THREE.CylinderGeometry(0.145 * s, 0.075 * s, 0.08 * s, 6);
    botCup.translate(0, 0.11 * s, 0);
    frameParts.push(botCup);

    const cageH = 0.28 * s;
    const cageBotR = 0.14 * s;
    const cageTopR = 0.185 * s;
    // 6 Cast-Iron Corner Mullions
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const p0 = new THREE.Vector3(Math.cos(a) * cageBotR, 0.15 * s, Math.sin(a) * cageBotR);
      const p1 = new THREE.Vector3(Math.cos(a) * cageTopR, 0.15 * s + cageH, Math.sin(a) * cageTopR);
      const dir = new THREE.Vector3().subVectors(p1, p0);
      const strut = new THREE.CylinderGeometry(0.011 * s, 0.011 * s, dir.length(), 6);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      strut.applyMatrix4(
        new THREE.Matrix4().compose(p0.clone().add(p1).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)),
      );
      frameParts.push(strut);
    }

    // Transmissive Beveled Hexagonal Glass Enclosure
    const glassShell = new THREE.CylinderGeometry(cageTopR * 0.94, cageBotR * 0.94, cageH * 0.96, 6);
    glassShell.translate(0, 0.15 * s + cageH * 0.5, 0);
    glassParts.push(glassShell);

    // Glowing Gas Mantle / Edison Filament Core + Brass Burner Stem
    const stem = new THREE.CylinderGeometry(0.016 * s, 0.022 * s, 0.11 * s, 8);
    stem.translate(0, 0.20 * s, 0);
    brassParts.push(stem);

    const mantle = new THREE.CapsuleGeometry(0.036 * s, 0.075 * s, 6, 12);
    mantle.translate(0, 0.28 * s, 0);
    glowParts.push(mantle);

    // Stepped Hexagonal Cupola Roof, Ventilator Collar & Brass Spire Finial
    const eave = new THREE.CylinderGeometry(cageTopR * 1.14, cageTopR * 1.18, 0.035 * s, 6);
    eave.translate(0, 0.15 * s + cageH + 0.015 * s, 0);
    frameParts.push(eave);

    const roof = new THREE.ConeGeometry(cageTopR * 1.14, 0.15 * s, 6);
    roof.translate(0, 0.15 * s + cageH + 0.105 * s, 0);
    frameParts.push(roof);

    const finial = new THREE.ConeGeometry(0.028 * s, 0.10 * s, 8);
    finial.translate(0, 0.15 * s + cageH + 0.22 * s, 0);
    brassParts.push(finial);
  } else if (style === 1) {
    // 1: CNC Finned Architectural Downlight Pod (inverted so emitter faces -Y downward)
    const puck = buildRecessedPuckParts({
      radiusM: 0.14 * s,
      finCount: 14,
      includeLouver: true,
      includeWireCage: false,
    });
    const h = 0.24 * s;
    puck.canisterHeatsinkGeo.rotateX(Math.PI);
    puck.canisterHeatsinkGeo.translate(0, h, 0);
    frameParts.push(puck.canisterHeatsinkGeo);

    puck.gimbalBezelGeo.rotateX(Math.PI);
    puck.gimbalBezelGeo.translate(0, 0.04 * s, 0);
    brassParts.push(puck.gimbalBezelGeo);

    puck.louverCageGeo.rotateX(Math.PI);
    puck.louverCageGeo.translate(0, 0.04 * s, 0);
    frameParts.push(puck.louverCageGeo);

    puck.emitterLensGeo.rotateX(Math.PI);
    puck.emitterLensGeo.translate(0, 0.04 * s, 0);
    glowParts.push(puck.emitterLensGeo);
    puck.springClipBrassGeo.dispose();
  } else if (style === 2) {
    // 2: Opal Acorn Boulevard Globe with Cast Brass Filigree Cup & Equator Band
    const cup = new THREE.CylinderGeometry(0.11 * s, 0.052 * s, 0.10 * s, 14);
    cup.translate(0, 0.05 * s, 0);
    brassParts.push(cup);

    const acorn = new THREE.SphereGeometry(0.175 * s, 20, 16);
    acorn.scale(1.0, 1.24, 1.0);
    acorn.translate(0, 0.25 * s, 0);
    glowParts.push(acorn);

    const eqBand = new THREE.TorusGeometry(0.176 * s, 0.014 * s, 8, 22);
    eqBand.rotateX(Math.PI / 2);
    eqBand.translate(0, 0.24 * s, 0);
    brassParts.push(eqBand);

    const crownSpike = new THREE.ConeGeometry(0.036 * s, 0.09 * s, 10);
    crownSpike.translate(0, 0.49 * s, 0);
    brassParts.push(crownSpike);
  } else if (style === 3) {
    // 3: Arcane Levitating Runic Mana Crystal Shard & Orbiting Gyro Rings
    const socket = new THREE.CylinderGeometry(0.10 * s, 0.06 * s, 0.09 * s, 8);
    socket.translate(0, 0.045 * s, 0);
    frameParts.push(socket);

    for (let t = 0; t < 4; t++) {
      const a = (t / 4) * Math.PI * 2;
      const claw = makeChamferedBoxGeo(0.022 * s, 0.22 * s, 0.028 * s, 0.005 * s, 1);
      claw.rotateX(-0.22);
      claw.translate(0, 0.16 * s, 0.11 * s);
      claw.rotateY(a);
      frameParts.push(claw);
    }

    const gyro1 = new THREE.TorusGeometry(0.165 * s, 0.012 * s, 8, 22);
    gyro1.rotateX(0.55);
    gyro1.translate(0, 0.28 * s, 0);
    brassParts.push(gyro1);

    const gyro2 = new THREE.TorusGeometry(0.145 * s, 0.010 * s, 8, 20);
    gyro2.rotateZ(-0.62);
    gyro2.translate(0, 0.28 * s, 0);
    brassParts.push(gyro2);

    const shard = new THREE.OctahedronGeometry(0.105 * s, 0);
    shard.scale(0.76, 1.75, 0.76);
    shard.translate(0, 0.28 * s, 0);
    glowParts.push(shard);
  } else {
    // 4: 100F Dungeon Open-Flame Iron Brazier Basket
    const bowl = new THREE.CylinderGeometry(0.18 * s, 0.08 * s, 0.12 * s, 12);
    bowl.translate(0, 0.06 * s, 0);
    frameParts.push(bowl);

    for (let r = 0; r < 6; r++) {
      const a = (r / 6) * Math.PI * 2;
      const rib = makeChamferedBoxGeo(0.024 * s, 0.22 * s, 0.028 * s, 0.005 * s, 1);
      rib.rotateX(-0.28);
      rib.translate(0, 0.19 * s, 0.175 * s);
      rib.rotateY(a);
      frameParts.push(rib);
    }

    const rim = new THREE.TorusGeometry(0.195 * s, 0.015 * s, 8, 18);
    rim.rotateX(Math.PI / 2);
    rim.translate(0, 0.22 * s, 0);
    brassParts.push(rim);

    // Glowing coal bed + licking sculptural flame tongue
    const coals = new THREE.SphereGeometry(0.14 * s, 12, 8);
    coals.scale(1.0, 0.45, 1.0);
    coals.translate(0, 0.13 * s, 0);
    glowParts.push(coals);

    const flame = new THREE.ConeGeometry(0.105 * s, 0.28 * s, 9);
    flame.translate(0, 0.27 * s, 0);
    glowParts.push(flame);
  }

  const ensure = (arr: THREE.BufferGeometry[]) =>
    arr.length > 0 ? mergeStaticGeometries(arr) : new THREE.BoxGeometry(0.003, 0.003, 0.003);

  return {
    frameMetalGeo: ensure(frameParts),
    brassTrimGeo: ensure(brassParts),
    glassDiffuserGeo: glassParts.length > 0 ? mergeStaticGeometries(glassParts) : null,
    glowEmitterGeo: ensure(glowParts),
  };
}

export interface WallDimmerStationBuildResult {
  plateHousingGeo: THREE.BufferGeometry;
  brassHardwareGeo: THREE.BufferGeometry;
  actuatorGeo: THREE.BufferGeometry;
  ledBarGeo: THREE.BufferGeometry;
}

/**
 * Builds an interactive-grade 3D Architectural / Dungeon Wall Control Switch Station:
 * Recessed electrical backbox, beveled metal faceplate + 4 corner machine screws,
 * 5-segment LED dimmer level bar, and 1 of 3 actuators:
 *  0 = Knurled CNC Rotary Dimmer Dial
 *  1 = Illuminated Decorator Paddle Rocker
 *  2 = 100F Dungeon Forged-Iron Knife Throw Lever
 */
export function buildWallDimmerStationParts(
  switchType: number,
  dimmerLevel01: number,
  scale = 1.0,
): WallDimmerStationBuildResult {
  const s = THREE.MathUtils.clamp(scale, 0.6, 2.2);
  const housingParts: THREE.BufferGeometry[] = [];
  const brassParts: THREE.BufferGeometry[] = [];
  const actuatorParts: THREE.BufferGeometry[] = [];
  const ledParts: THREE.BufferGeometry[] = [];

  // Junction box & beveled architectural faceplate
  const backBox = makeChamferedBoxGeo(0.14 * s, 0.21 * s, 0.055 * s, 0.008 * s, 1);
  backBox.translate(0, 0, -0.032 * s);
  housingParts.push(backBox);

  const plate = makeChamferedBoxGeo(0.165 * s, 0.24 * s, 0.018 * s, 0.006 * s, 1);
  housingParts.push(plate);

  // 4 Corner slotted brass machine screws
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const screw = new THREE.CylinderGeometry(0.007 * s, 0.007 * s, 0.012 * s, 10);
      screw.rotateX(Math.PI / 2);
      screw.translate(sx * 0.058 * s, sy * 0.092 * s, 0.008 * s);
      brassParts.push(screw);
    }
  }

  // Vertical 5-LED brightness level bar along left edge
  const activeCount = Math.max(1, Math.round(THREE.MathUtils.clamp(dimmerLevel01, 0, 1) * 5));
  for (let i = 0; i < 5; i++) {
    const ly = (-0.05 + i * 0.025) * s;
    const pip = new THREE.BoxGeometry(0.010 * s, 0.014 * s, 0.008 * s);
    pip.translate(-0.054 * s, ly, 0.011 * s);
    if (i < activeCount) {
      ledParts.push(pip);
    } else {
      housingParts.push(pip);
    }
  }

  const mode = THREE.MathUtils.clamp(Math.round(switchType), 0, 2);
  if (mode === 0) {
    // 0: Knurled CNC Rotary Dimmer Knob + Calibration Bezel Ring
    const bezel = new THREE.TorusGeometry(0.044 * s, 0.006 * s, 8, 24);
    bezel.translate(0.008 * s, 0, 0.010 * s);
    brassParts.push(bezel);

    const knob = new THREE.CylinderGeometry(0.036 * s, 0.039 * s, 0.034 * s, 24);
    knob.rotateX(Math.PI / 2);
    knob.translate(0.008 * s, 0, 0.024 * s);
    actuatorParts.push(knob);

    // Glowing pointer index notch rotated to dimmerLevel01 (270° sweep)
    const dialAng = THREE.MathUtils.lerp(Math.PI * 0.75, -Math.PI * 0.75, dimmerLevel01);
    const tick = new THREE.BoxGeometry(0.006 * s, 0.018 * s, 0.008 * s);
    tick.translate(0, 0.020 * s, 0);
    tick.rotateZ(dialAng);
    tick.translate(0.008 * s, 0, 0.041 * s);
    ledParts.push(tick);
  } else if (mode === 1) {
    // 1: Illuminated Decorator Rocker Paddle
    const trimSub = makeChamferedBoxGeo(0.076 * s, 0.135 * s, 0.012 * s, 0.003 * s, 1);
    trimSub.translate(0.008 * s, 0, 0.010 * s);
    brassParts.push(trimSub);

    const paddle = makeChamferedBoxGeo(0.062 * s, 0.115 * s, 0.022 * s, 0.004 * s, 1);
    paddle.rotateX((dimmerLevel01 - 0.5) * -0.24);
    paddle.translate(0.008 * s, 0, 0.019 * s);
    actuatorParts.push(paddle);
  } else {
    // 2: 100F Dungeon Forged-Iron Knife Throw Lever & Copper Contact Jaws
    for (const sx of [-0.022 * s, 0.038 * s]) {
      const jaw = makeChamferedBoxGeo(0.014 * s, 0.036 * s, 0.038 * s, 0.003 * s, 1);
      jaw.translate(sx, 0.055 * s, 0.024 * s);
      brassParts.push(jaw);

      const lug = makeChamferedBoxGeo(0.016 * s, 0.028 * s, 0.032 * s, 0.003 * s, 1);
      lug.translate(sx, -0.045 * s, 0.022 * s);
      brassParts.push(lug);
    }

    const throwAng = THREE.MathUtils.lerp(1.15, 0.08, dimmerLevel01);
    const armPivot = new THREE.Group();
    const blade = makeChamferedBoxGeo(0.044 * s, 0.125 * s, 0.010 * s, 0.002 * s, 1);
    blade.translate(0, 0.06 * s, 0);
    blade.rotateX(throwAng);
    blade.translate(0.008 * s, -0.045 * s, 0.024 * s);
    actuatorParts.push(blade);

    const grip = new THREE.CylinderGeometry(0.016 * s, 0.016 * s, 0.078 * s, 12);
    grip.rotateZ(Math.PI / 2);
    grip.translate(0, 0.13 * s, 0);
    grip.rotateX(throwAng);
    grip.translate(0.008 * s, -0.045 * s, 0.024 * s);
    actuatorParts.push(grip);
    void armPivot;
  }

  const ensure = (arr: THREE.BufferGeometry[]) =>
    arr.length > 0 ? mergeStaticGeometries(arr) : new THREE.BoxGeometry(0.003, 0.003, 0.003);

  return {
    plateHousingGeo: ensure(housingParts),
    brassHardwareGeo: ensure(brassParts),
    actuatorGeo: ensure(actuatorParts),
    ledBarGeo: ensure(ledParts),
  };
}

/**
 * SUB-PART 1: CNC Finned Recessed Puck Luminaire & Torsion Clips
 */
export const LUMINA_RECESSED_PUCK_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'lumina_recessed_puck',
  shortLabel: 'Finned Recessed Puck',
  name: 'CNC Radial-Finned Recessed Puck Light, Torsion Clips & Gimbal Optics',
  category: 'Lighting & Dungeon Props',
  description:
    'Architectural & sci-fi recessed LED puck luminaire featuring a 16-blade radial extruded aluminum heatsink canister, dual coiled torsion-spring retention clips, tilting gimbal optic bezel, honeycomb anti-glare louver, and marine wire guard.',
  sliders: [
    { key: 'puckRadiusM', label: 'Trim Radius', min: 0.10, max: 0.26, step: 0.01, unit: 'm' },
    { key: 'finCount', label: 'CNC Heatsink Fins', min: 8, max: 24, step: 2, unit: '' },
    { key: 'gimbalTiltDeg', label: 'Gimbal Swivel Tilt', min: -35, max: 35, step: 1, unit: '°' },
    { key: 'kelvinTemp', label: 'Color Temp (Kelvin)', min: 2000, max: 6500, step: 100, unit: 'K' },
    { key: 'includeLouver', label: 'Honeycomb Louver', min: 0, max: 1, step: 1, unit: '' },
    { key: 'includeWireCage', label: 'Marine Wire Cage', min: 0, max: 1, step: 1, unit: '' },
  ],
  presets: [
    {
      id: 'puck_museum_warm',
      label: 'Museum Gimbal 2700K',
      recipe: makeCustomRecipe({
        customAssetId: 'lumina_recessed_puck',
        presetId: 'puck_museum_warm',
        name: 'Museum Architectural Gimbal Recessed Puck (2700K)',
        seed: 9301,
        geometryParams: {
          puckRadiusM: 0.16,
          finCount: 16,
          gimbalTiltDeg: 18,
          kelvinTemp: 2700,
          includeLouver: 1,
          includeWireCage: 0,
        },
        baseColor: '#1f242d',
        accentColor: '#d4a442',
        roughness: 0.28,
        metalness: 0.85,
        colliderStrategy: 'obb',
        massKg: 2.4,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'puck_bulkhead_caged',
      label: 'Caged Bulkhead 4500K',
      recipe: makeCustomRecipe({
        customAssetId: 'lumina_recessed_puck',
        presetId: 'puck_bulkhead_caged',
        name: 'Marine Caged Deck & Bulkhead Puck Light',
        seed: 9302,
        geometryParams: {
          puckRadiusM: 0.18,
          finCount: 18,
          gimbalTiltDeg: 0,
          kelvinTemp: 4500,
          includeLouver: 1,
          includeWireCage: 1,
        },
        baseColor: '#2c333f',
        accentColor: '#cbd5e1',
        roughness: 0.32,
        metalness: 0.88,
        colliderStrategy: 'obb',
        massKg: 3.1,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'puck_cyber_cleanroom',
      label: 'Cleanroom Daylight 6200K',
      recipe: makeCustomRecipe({
        customAssetId: 'lumina_recessed_puck',
        presetId: 'puck_cyber_cleanroom',
        name: 'Orbital Cleanroom High-Output Puck Array Cell',
        seed: 9303,
        geometryParams: {
          puckRadiusM: 0.15,
          finCount: 20,
          gimbalTiltDeg: -15,
          kelvinTemp: 6200,
          includeLouver: 0,
          includeWireCage: 0,
        },
        baseColor: '#e2e8f0',
        accentColor: '#38bdf8',
        roughness: 0.24,
        metalness: 0.72,
        colliderStrategy: 'obb',
        massKg: 2.1,
        foleyProfile: 'glass_clink',
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const r = THREE.MathUtils.clamp(gp.puckRadiusM ?? 0.16, 0.09, 0.28);
    const finCount = THREE.MathUtils.clamp(Math.round(gp.finCount ?? 16), 8, 24);
    const gimbalTiltDeg = THREE.MathUtils.clamp(gp.gimbalTiltDeg ?? 18, -35, 35);
    const kelvin = THREE.MathUtils.clamp(gp.kelvinTemp ?? 2700, 1800, 6500);
    const includeLouver = (gp.includeLouver ?? 1) >= 0.5;
    const includeWireCage = (gp.includeWireCage ?? 0) >= 0.5;

    const built = buildRecessedPuckParts({
      radiusM: r,
      finCount,
      includeLouver,
      includeWireCage,
    });

    // Display stand ring so the puck sits proudly at bottom-center y=0 with clear view of both heatsink & optics
    const standH = r * 0.48;
    const standParts: THREE.BufferGeometry[] = [];
    for (let p = 0; p < 3; p++) {
      const a = (p / 3) * Math.PI * 2;
      const foot = makeChamferedBoxGeo(r * 0.12, standH, r * 0.12, r * 0.015, 1);
      foot.translate(Math.cos(a) * r * 1.08, standH * 0.5, Math.sin(a) * r * 1.08);
      standParts.push(foot);
    }
    built.canisterHeatsinkGeo.translate(0, standH, 0);
    built.springClipBrassGeo.translate(0, standH, 0);
    const fullCanisterGeo = mergeStaticGeometries([...standParts, built.canisterHeatsinkGeo]);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#1f242d'),
      metalness: recipe.materialParams.metalness ?? 0.85,
      roughness: recipe.materialParams.roughness ?? 0.28,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#d4a442'),
      metalness: 0.88,
      roughness: 0.22,
    });
    const emitColor = resolveLuminaireColor(kelvin, 0);
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: emitColor,
      emissiveIntensity: 2.1,
      roughness: 0.16,
    });

    const root = new THREE.Group();
    root.name = 'lumina_recessed_puck_root';

    const heatsinkTier = new THREE.Group();
    heatsinkTier.name = 'puck_heatsink_canister';
    const mCan = new THREE.Mesh(fullCanisterGeo, bodyMat);
    mCan.castShadow = true;
    mCan.receiveShadow = true;
    heatsinkTier.add(mCan);

    const clipTier = new THREE.Group();
    clipTier.name = 'puck_torsion_clips';
    const mClip = new THREE.Mesh(built.springClipBrassGeo, brassMat);
    mClip.castShadow = true;
    clipTier.add(mClip);

    const gimbalTier = new THREE.Group();
    gimbalTier.name = 'puck_gimbal_optics';
    gimbalTier.position.set(0, standH + r * 0.06, 0);
    gimbalTier.rotation.x = THREE.MathUtils.degToRad(gimbalTiltDeg);
    const mGimbal = new THREE.Mesh(built.gimbalBezelGeo, brassMat);
    const mLens = new THREE.Mesh(built.emitterLensGeo, lensMat);
    const mLouver = new THREE.Mesh(built.louverCageGeo, bodyMat);
    mGimbal.castShadow = true;
    gimbalTier.add(mGimbal, mLens, mLouver);

    root.add(heatsinkTier, clipTier, gimbalTier);
    const baseGimbalY = gimbalTier.position.y;

    return {
      root,
      needsContinuousLoop: false,
      update(_dt, _elapsed, explodeM) {
        clipTier.position.y = explodeM * 0.45;
        gimbalTier.position.y = baseGimbalY - explodeM * 0.42;
      },
      dispose() {
        [
          fullCanisterGeo,
          built.springClipBrassGeo,
          built.gimbalBezelGeo,
          built.emitterLensGeo,
          built.louverCageGeo,
          bodyMat,
          brassMat,
          lensMat,
        ].forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const r = THREE.MathUtils.clamp(recipe.geometryParams.puckRadiusM ?? 0.16, 0.09, 0.28);
    return `
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(${(r * 1.2).toFixed(3)}, ${(r * 1.24).toFixed(3)}, 0.03, 28), primaryMat);
  flange.position.y = 0.04;
  root.add(flange);
  const heatsink = new THREE.Mesh(new THREE.CylinderGeometry(${(r * 0.82).toFixed(3)}, ${(r * 0.88).toFixed(3)}, ${(r * 1.2).toFixed(3)}, 24), secondaryMat);
  heatsink.position.y = ${(0.04 + r * 0.6).toFixed(3)};
  root.add(heatsink);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(${(r * 0.6).toFixed(3)}, ${(r * 0.6).toFixed(3)}, 0.02, 24), accentMat);
  lens.position.y = 0.025;
  root.add(lens);`;
  },
};

/**
 * SUB-PART 2: 6-Sided Victorian Lantern Head & 3D Wall Dimmer Station
 */
export const LUMINA_LANTERN_DIMMER_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'lumina_lantern_dimmer',
  shortLabel: 'Hex Lantern & Dimmer',
  name: 'Victorian 6-Sided Beveled Lantern Head & 3D Wall Dimmer Switch Station',
  category: 'Lighting & Dungeon Props',
  description:
    'Paired modular luminaire emitter head (Victorian 6-Sided Beveled Glass Lantern, Arcane Crystal Cage, or 100F Fire Brazier) with its matching 3D Wall Control Station (Knurled Rotary Dimmer, Paddle Rocker, or Dungeon Iron Knife-Switch).',
  sliders: [
    { key: 'headStyle', label: 'Head (0=Hex Lantern 2=Globe 3=Crystal 4=Brazier)', min: 0, max: 4, step: 1, unit: '' },
    { key: 'switchType', label: 'Switch (0=Rotary Dial 1=Rocker 2=Iron Lever)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'dimmerLevel', label: 'Dimmer Output Level', min: 0.05, max: 1.0, step: 0.05, unit: '' },
    { key: 'kelvinTemp', label: 'Color Temp (Kelvin)', min: 1900, max: 6200, step: 100, unit: 'K' },
    { key: 'tintMode', label: 'Spectrum (0=Kelvin 1=Cyan 2=Violet 3=Emerald)', min: 0, max: 3, step: 1, unit: '' },
    { key: 'headScale', label: 'Lantern Head Scale', min: 0.85, max: 1.45, step: 0.05, unit: '×' },
  ],
  presets: [
    {
      id: 'ld_victorian_rotary',
      label: 'Victorian Hex & Rotary Dial',
      recipe: makeCustomRecipe({
        customAssetId: 'lumina_lantern_dimmer',
        presetId: 'ld_victorian_rotary',
        name: 'Victorian 6-Sided Brass Lantern & Rotary Dimmer',
        seed: 9311,
        geometryParams: {
          headStyle: 0,
          switchType: 0,
          dimmerLevel: 0.85,
          kelvinTemp: 2400,
          tintMode: 0,
          headScale: 1.15,
        },
        baseColor: '#1d222a',
        accentColor: '#d4a442',
        roughness: 0.34,
        metalness: 0.82,
        colliderStrategy: 'compound_boxes',
        massKg: 14,
        foleyProfile: 'glass_clink',
        vrmAnchors: [
          { id: 'dimmer_dial_grip', role: 'hand_grip_r', position: [0.34, 0.34, 0.08], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
    {
      id: 'ld_arcane_crystal_lever',
      label: 'Arcane Crystal & Throw Lever',
      recipe: makeCustomRecipe({
        customAssetId: 'lumina_lantern_dimmer',
        presetId: 'ld_arcane_crystal_lever',
        name: 'Arcane Mana Crystal Cage & Dungeon Knife-Switch',
        seed: 9312,
        geometryParams: {
          headStyle: 3,
          switchType: 2,
          dimmerLevel: 1.0,
          kelvinTemp: 4800,
          tintMode: 1,
          headScale: 1.2,
        },
        baseColor: '#232733',
        accentColor: '#38bdf8',
        roughness: 0.36,
        metalness: 0.78,
        colliderStrategy: 'compound_boxes',
        massKg: 16,
        foleyProfile: 'metal_clang',
        vrmAnchors: [
          { id: 'dimmer_dial_grip', role: 'hand_grip_r', position: [0.34, 0.34, 0.12], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
    {
      id: 'ld_dungeon_brazier_iron',
      label: '100F Brazier & Iron Switch',
      recipe: makeCustomRecipe({
        customAssetId: 'lumina_lantern_dimmer',
        presetId: 'ld_dungeon_brazier_iron',
        name: '100F Forged Brazier Head & Iron Throw Switch',
        seed: 9313,
        geometryParams: {
          headStyle: 4,
          switchType: 2,
          dimmerLevel: 0.9,
          kelvinTemp: 2000,
          tintMode: 0,
          headScale: 1.2,
        },
        baseColor: '#242022',
        accentColor: '#c87d32',
        roughness: 0.48,
        metalness: 0.72,
        colliderStrategy: 'compound_boxes',
        massKg: 19,
        foleyProfile: 'metal_clang',
        vrmAnchors: [
          { id: 'dimmer_dial_grip', role: 'hand_grip_r', position: [0.34, 0.34, 0.12], rotationEuler: [0, 0, 0] },
        ],
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const headStyle = THREE.MathUtils.clamp(Math.round(gp.headStyle ?? 0), 0, 4);
    const switchType = THREE.MathUtils.clamp(Math.round(gp.switchType ?? 0), 0, 2);
    const dimmerLevel = THREE.MathUtils.clamp(gp.dimmerLevel ?? 0.85, 0.05, 1.0);
    const kelvin = THREE.MathUtils.clamp(gp.kelvinTemp ?? 2400, 1800, 6500);
    const tintMode = THREE.MathUtils.clamp(Math.round(gp.tintMode ?? 0), 0, 4);
    const headScale = THREE.MathUtils.clamp(gp.headScale ?? 1.15, 0.8, 1.5);

    // Pedestal display plinth holding the Lantern Head on the left (-X) and Switch Pillar on the right (+X)
    const basePlinth = makeChamferedBoxGeo(0.92, 0.06, 0.48, 0.012, 1);
    basePlinth.translate(0, 0.03, 0);
    const lanternPost = new THREE.CylinderGeometry(0.045, 0.062, 0.16, 12);
    lanternPost.translate(-0.20, 0.14, 0);
    const switchWallPillar = makeChamferedBoxGeo(0.28, 0.48, 0.12, 0.014, 1);
    switchWallPillar.translate(0.26, 0.30, -0.04);

    // Armored conduit pipe linking switch station directly to lantern pedestal!
    const conduit = new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8);
    conduit.rotateZ(Math.PI / 2);
    conduit.translate(0.04, 0.09, -0.02);

    const head = buildLuminaireHeadParts(headStyle, headScale);
    head.frameMetalGeo.translate(-0.20, 0.22, 0);
    head.brassTrimGeo.translate(-0.20, 0.22, 0);
    head.glassDiffuserGeo?.translate(-0.20, 0.22, 0);
    head.glowEmitterGeo.translate(-0.20, 0.22, 0);

    const sw = buildWallDimmerStationParts(switchType, dimmerLevel, 1.15);
    sw.plateHousingGeo.translate(0.26, 0.32, 0.025);
    sw.brassHardwareGeo.translate(0.26, 0.32, 0.025);
    sw.actuatorGeo.translate(0.26, 0.32, 0.025);
    sw.ledBarGeo.translate(0.26, 0.32, 0.025);

    const housingMerged = mergeStaticGeometries([
      basePlinth,
      lanternPost,
      switchWallPillar,
      conduit,
      head.frameMetalGeo,
    ]);

    const ironMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#1d222a'),
      metalness: recipe.materialParams.metalness ?? 0.82,
      roughness: recipe.materialParams.roughness ?? 0.34,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#d4a442'),
      metalness: 0.88,
      roughness: 0.22,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6f4ff,
      transparent: true,
      opacity: 0.32,
      roughness: 0.06,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    });
    const emitCol = resolveLuminaireColor(kelvin, tintMode);
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xfff8e7,
      emissive: emitCol,
      emissiveIntensity: 0.4 + dimmerLevel * 2.2,
      roughness: 0.14,
    });

    const root = new THREE.Group();
    root.name = 'lumina_lantern_dimmer_root';

    const cageTier = new THREE.Group();
    cageTier.name = 'lantern_cage_housing';
    const mCage = new THREE.Mesh(housingMerged, ironMat);
    mCage.castShadow = true;
    mCage.receiveShadow = true;
    cageTier.add(mCage, new THREE.Mesh(head.brassTrimGeo, brassMat));

    const opticsTier = new THREE.Group();
    opticsTier.name = 'lantern_optics_core';
    opticsTier.add(new THREE.Mesh(head.glowEmitterGeo, glowMat));
    if (head.glassDiffuserGeo) {
      opticsTier.add(new THREE.Mesh(head.glassDiffuserGeo, glassMat));
    }

    const switchTier = new THREE.Group();
    switchTier.name = 'wall_dimmer_station';
    const mPlate = new THREE.Mesh(sw.plateHousingGeo, ironMat);
    const mAct = new THREE.Mesh(sw.actuatorGeo, brassMat);
    mPlate.castShadow = true;
    mAct.castShadow = true;
    switchTier.add(
      mPlate,
      new THREE.Mesh(sw.brassHardwareGeo, brassMat),
      mAct,
      new THREE.Mesh(sw.ledBarGeo, glowMat),
    );

    root.add(cageTier, opticsTier, switchTier);

    return {
      root,
      needsContinuousLoop: false,
      update(_dt, _elapsed, explodeM) {
        opticsTier.position.y = explodeM * 0.55;
        switchTier.position.z = explodeM * 0.55;
      },
      dispose() {
        const list: Array<{ dispose: () => void }> = [
          housingMerged,
          head.brassTrimGeo,
          head.glowEmitterGeo,
          sw.plateHousingGeo,
          sw.brassHardwareGeo,
          sw.actuatorGeo,
          sw.ledBarGeo,
          ironMat,
          brassMat,
          glassMat,
          glowMat,
        ];
        if (head.glassDiffuserGeo) list.push(head.glassDiffuserGeo);
        list.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody() {
    return `
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.06, 0.44), secondaryMat);
  base.position.y = 0.03;
  root.add(base);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.38, 6), primaryMat);
  lantern.position.set(-0.2, 0.32, 0);
  root.add(lantern);
  const dimmer = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.06), accentMat);
  dimmer.position.set(0.24, 0.28, 0);
  root.add(dimmer);`;
  },
};
