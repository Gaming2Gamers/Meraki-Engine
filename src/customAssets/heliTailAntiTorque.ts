import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeCustomRecipe } from './recipeHelper';
import { extrudeSideProfileYZ, makeChamferedBoxGeo } from './heavyEquipmentMath';

export interface HeliTailParts {
  boomSkinGeo: THREE.BufferGeometry;
  trimMechGeo: THREE.BufferGeometry;
  accentFinGeo: THREE.BufferGeometry;
  tailRotorSpinGeo: THREE.BufferGeometry | null;
  tailRotorPivot: THREE.Vector3;
  strobeGeo: THREE.BufferGeometry;
}

/**
 * Reusable Helicopter Tail Boom & Swappable Anti-Torque Assembly:
 *  - Mode 0 = Open Tail Rotor (90° bevel gearbox + 4-blade anti-torque rotor)
 *  - Mode 1 = Fenestron Shrouded Fan-in-Fin (Airbus H135 style sculpted duct + 9 uneven blades)
 *  - Mode 2 = NOTAR Coanda Circulation Slot Boom + Rotating Stern Direct-Jet Thruster
 *  - Mode 3 = Coaxial Twin-Fin Vertical Stabilizer Empennage
 */
export function buildHeliTailAntiTorqueParts(opts: {
  antiTorqueMode: number; // 0=Open TR, 1=Fenestron, 2=NOTAR, 3=Coaxial Twin-Fin
  boomRoot: THREE.Vector3;
  boomTip: THREE.Vector3;
  scale?: number;
}): HeliTailParts {
  const s = opts.scale ?? 1.0;
  const mode = Math.round(THREE.MathUtils.clamp(opts.antiTorqueMode, 0, 3));
  const rootP = opts.boomRoot;
  const tipP = opts.boomTip;
  const boomVec = new THREE.Vector3().subVectors(tipP, rootP);
  const boomLen = Math.max(0.65, boomVec.length());
  const boomMid = new THREE.Vector3().addVectors(rootP, tipP).multiplyScalar(0.5);
  const boomPitch = Math.atan2(boomVec.y, -boomVec.z);

  const skinParts: THREE.BufferGeometry[] = [];
  const trimParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];
  const rotorParts: THREE.BufferGeometry[] = [];

  // 1. Tapered Composite Tailboom Tube + Dorsal Driveshaft Fairing (or NOTAR Coanda Slot Boom)
  const rRoot = (mode === 2 ? 0.135 : 0.145) * s;
  const rTip = (mode === 2 ? 0.115 : 0.068) * s;
  const boomCyl = new THREE.CylinderGeometry(rTip, rRoot, boomLen, 16);
  boomCyl.rotateX(-Math.PI / 2); // -Z toward tip
  boomCyl.rotateX(boomPitch);
  boomCyl.translate(boomMid.x, boomMid.y, boomMid.z);
  skinParts.push(boomCyl);

  if (mode === 2) {
    // NOTAR Coanda longitudinal circulation slots along starboard side (-X)
    for (let slot = 0; slot < 2; slot++) {
      const slotBar = makeChamferedBoxGeo(0.022 * s, 0.018 * s, boomLen * 0.72, 0.003 * s, 1);
      slotBar.rotateX(boomPitch);
      slotBar.translate(-rRoot * 0.88, boomMid.y - 0.02 * s + slot * 0.036 * s, boomMid.z);
      trimParts.push(slotBar);
    }
  } else {
    // Dorsal tail rotor driveshaft cowling spine
    const spine = makeChamferedBoxGeo(0.065 * s, 0.05 * s, boomLen * 0.88, 0.008 * s, 1);
    spine.rotateX(boomPitch);
    spine.translate(0, boomMid.y + (rRoot + rTip) * 0.48, boomMid.z);
    skinParts.push(spine);
  }

  // Horizontal Stabilizer with sculpted endplates (mid-boom or aft-boom)
  const hStabZ = THREE.MathUtils.lerp(rootP.z, tipP.z, mode === 3 ? 0.82 : 0.62);
  const hStabY = THREE.MathUtils.lerp(rootP.y, tipP.y, mode === 3 ? 0.82 : 0.62);
  const hStabSpan = (mode === 3 ? 0.82 : 0.68) * s;
  const hStab = makeChamferedBoxGeo(hStabSpan, 0.028 * s, 0.16 * s, 0.006 * s, 1);
  hStab.translate(0, hStabY + 0.01 * s, hStabZ);
  skinParts.push(hStab);

  for (const side of [-1, 1]) {
    const epH = (mode === 3 ? 0.34 : 0.16) * s;
    const epShape = new THREE.Shape();
    epShape.moveTo(-0.10 * s, -epH * 0.35);
    epShape.lineTo(0.08 * s, -epH * 0.35);
    epShape.lineTo(0.02 * s, epH * 0.65);
    epShape.lineTo(-0.12 * s, epH * 0.65);
    epShape.closePath();
    const ep = extrudeSideProfileYZ(epShape, 0.022 * s, 0.004 * s, 6);
    ep.translate(side * (hStabSpan * 0.5), hStabY + (mode === 3 ? 0.08 * s : 0.02 * s), hStabZ);
    (mode === 3 ? skinParts : accentParts).push(ep);
  }

  // Tail Skid Bumper beneath aft boom
  const skidStrut = new THREE.CylinderGeometry(0.01 * s, 0.01 * s, 0.24 * s, 8);
  skidStrut.rotateX(0.45);
  skidStrut.translate(0, tipP.y - 0.12 * s, tipP.z + 0.14 * s);
  trimParts.push(skidStrut);

  let tailRotorPivot = tipP.clone();
  let strobePos = new THREE.Vector3(0, tipP.y + 0.44 * s, tipP.z - 0.16 * s);

  if (mode === 1) {
    // MODE 1: Fenestron Shrouded Fan-in-Fin (Airbus H135 style!)
    const ductR = 0.175 * s;
    const ductOuterR = 0.245 * s;
    const ductShape = new THREE.Shape();
    ductShape.moveTo(0.22 * s, -0.18 * s);
    ductShape.lineTo(-0.22 * s, -0.16 * s);
    ductShape.lineTo(-0.34 * s, 0.46 * s);
    ductShape.lineTo(-0.12 * s, 0.48 * s);
    ductShape.lineTo(0.18 * s, 0.14 * s);
    ductShape.closePath();

    // True CW circular hole for the Fenestron shroud fan!
    const hole = new THREE.Path();
    hole.absarc(-0.02 * s, 0.02 * s, ductR, 0, Math.PI * 2, true);
    ductShape.holes.push(hole);

    const finGeo = extrudeSideProfileYZ(ductShape, 0.088 * s, 0.012 * s, 18);
    finGeo.translate(tipP.x, tipP.y, tipP.z);
    skinParts.push(finGeo);

    // Caution accent ring around Fenestron shroud intake
    const cautionRing = new THREE.TorusGeometry(ductOuterR * 0.80, 0.011 * s, 8, 24);
    cautionRing.rotateY(Math.PI / 2);
    for (const side of [-1, 1]) {
      const cr = cautionRing.clone();
      cr.translate(side * 0.052 * s, tipP.y + 0.02 * s, tipP.z - 0.02 * s);
      accentParts.push(cr);
    }
    cautionRing.dispose();

    // Inner hub stator struts inside Fenestron duct
    for (let st = 0; st < 4; st++) {
      const sa = (st / 4) * Math.PI * 2 + 0.35;
      const vane = new THREE.BoxGeometry(0.032 * s, 0.012 * s, ductR * 0.94);
      vane.translate(0, 0, ductR * 0.46);
      vane.rotateX(sa);
      vane.translate(0, tipP.y + 0.02 * s, tipP.z - 0.02 * s);
      trimParts.push(vane);
    }

    tailRotorPivot = new THREE.Vector3(0, tipP.y + 0.02 * s, tipP.z - 0.02 * s);
    strobePos = new THREE.Vector3(0, tipP.y + 0.49 * s, tipP.z - 0.24 * s);

    // 9 unevenly spaced Fenestron fan blades (authentic acoustic modulation!)
    const hub = new THREE.CylinderGeometry(0.048 * s, 0.052 * s, 0.082 * s, 14);
    hub.rotateZ(Math.PI / 2);
    rotorParts.push(hub);

    const unevenOffsets = [0, 36, 78, 114, 158, 196, 238, 276, 320];
    for (const deg of unevenOffsets) {
      const a = THREE.MathUtils.degToRad(deg);
      const blade = new THREE.BoxGeometry(0.034 * s, 0.008 * s, ductR * 0.72);
      blade.rotateZ(0.45);
      blade.translate(0, 0, ductR * 0.56);
      blade.rotateX(a);
      rotorParts.push(blade);
    }
  } else if (mode === 0) {
    // MODE 0: Open Tail Rotor with Swept Vertical Fin & 90° Bevel Gearbox
    const finShape = new THREE.Shape();
    finShape.moveTo(0.14 * s, -0.14 * s);
    finShape.lineTo(-0.08 * s, -0.12 * s);
    finShape.lineTo(-0.28 * s, 0.46 * s);
    finShape.lineTo(-0.08 * s, 0.46 * s);
    finShape.lineTo(0.14 * s, 0.06 * s);
    finShape.closePath();
    const finGeo = extrudeSideProfileYZ(finShape, 0.054 * s, 0.008 * s, 10);
    finGeo.translate(tipP.x, tipP.y, tipP.z);
    skinParts.push(finGeo);

    // 90° Tail Rotor Gearbox pod on port side (+X)
    const gbox = new THREE.CylinderGeometry(0.048 * s, 0.056 * s, 0.14 * s, 14);
    gbox.rotateZ(Math.PI / 2);
    gbox.translate(0.06 * s, tipP.y + 0.34 * s, tipP.z - 0.14 * s);
    trimParts.push(gbox);

    tailRotorPivot = new THREE.Vector3(0.125 * s, tipP.y + 0.34 * s, tipP.z - 0.14 * s);
    strobePos = new THREE.Vector3(0, tipP.y + 0.48 * s, tipP.z - 0.18 * s);

    // 4-blade scissors tail rotor + pitch spider
    const hub = new THREE.CylinderGeometry(0.034 * s, 0.038 * s, 0.055 * s, 12);
    hub.rotateZ(Math.PI / 2);
    rotorParts.push(hub);

    const trRad = 0.30 * s;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const bl = new THREE.BoxGeometry(0.012 * s, 0.044 * s, trRad);
      bl.rotateZ(0.22);
      bl.translate(0, 0, trRad * 0.5);
      bl.rotateX(a);
      rotorParts.push(bl);
    }
  } else if (mode === 2) {
    // MODE 2: NOTAR Rotating Direct-Jet Stern Thruster + Swept Twin-Tip Stabilizer
    const thrusterDrum = new THREE.CylinderGeometry(rTip * 1.06, rTip * 1.04, 0.24 * s, 18);
    thrusterDrum.rotateX(Math.PI / 2);
    thrusterDrum.translate(tipP.x, tipP.y, tipP.z - 0.10 * s);
    trimParts.push(thrusterDrum);

    const jetNozzle = makeChamferedBoxGeo(0.16 * s, 0.095 * s, 0.16 * s, 0.01 * s, 1);
    jetNozzle.translate(0.04 * s, tipP.y, tipP.z - 0.12 * s);
    accentParts.push(jetNozzle);

    const coneCap = new THREE.SphereGeometry(rTip * 1.02, 14, 10);
    coneCap.scale(1, 1, 1.35);
    coneCap.translate(tipP.x, tipP.y, tipP.z - 0.22 * s);
    skinParts.push(coneCap);

    strobePos = new THREE.Vector3(0, tipP.y + 0.15 * s, tipP.z - 0.14 * s);
  } else {
    // MODE 3: Coaxial Gunship Central Swept Rudder Fin (complements H-stab twin endplates)
    const finShape = new THREE.Shape();
    finShape.moveTo(0.16 * s, -0.06 * s);
    finShape.lineTo(-0.14 * s, -0.06 * s);
    finShape.lineTo(-0.28 * s, 0.44 * s);
    finShape.lineTo(-0.08 * s, 0.44 * s);
    finShape.lineTo(0.14 * s, 0.08 * s);
    finShape.closePath();
    const finGeo = extrudeSideProfileYZ(finShape, 0.056 * s, 0.008 * s, 10);
    finGeo.translate(tipP.x, tipP.y, tipP.z);
    skinParts.push(finGeo);

    const accentTip = makeChamferedBoxGeo(0.062 * s, 0.06 * s, 0.18 * s, 0.006 * s, 1);
    accentTip.translate(tipP.x, tipP.y + 0.41 * s, tipP.z - 0.18 * s);
    accentParts.push(accentTip);

    strobePos = new THREE.Vector3(0, tipP.y + 0.46 * s, tipP.z - 0.22 * s);
  }

  const strobeGeo = new THREE.SphereGeometry(0.022 * s, 10, 8);
  strobeGeo.translate(strobePos.x, strobePos.y, strobePos.z);

  return {
    boomSkinGeo: mergeStaticGeometries(skinParts),
    trimMechGeo: trimParts.length > 0 ? mergeStaticGeometries(trimParts) : new THREE.BoxGeometry(0.001, 0.001, 0.001),
    accentFinGeo: accentParts.length > 0 ? mergeStaticGeometries(accentParts) : new THREE.BoxGeometry(0.001, 0.001, 0.001),
    tailRotorSpinGeo: rotorParts.length > 0 ? mergeStaticGeometries(rotorParts) : null,
    tailRotorPivot,
    strobeGeo,
  };
}

/**
 * Standalone Helicopter Sub-Part 2: Tail Boom & Anti-Torque (Open TR / Fenestron / NOTAR / Coaxial Fin)
 */
export const HELI_TAIL_ANTITORQUE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'heli_tail_antitorque',
  shortLabel: 'Tail Boom & Anti-Torque',
  name: 'Helicopter Tail Boom & Anti-Torque Assembly',
  category: 'Rotorcraft & Helicopter',
  description:
    'Tapered composite tailboom, horizontal stabilizer with endplates, tail bumper skid, and selectable anti-torque module: Open 90° Tail Rotor, H135 Fenestron Shrouded Fan-in-Fin, NOTAR Coanda Slot Boom, or Coaxial Twin-Fin.',
  sliders: [
    { key: 'antiTorqueMode', label: 'System (0=OpenTR 1=Fenestron 2=NOTAR 3=Coax)', min: 0, max: 3, step: 1, unit: '' },
    { key: 'boomLenM', label: 'Tail Boom Length', min: 1.2, max: 2.2, step: 0.05, unit: 'm' },
    { key: 'liveryTone', label: 'Finish (0=SAR 1=Slate 2=Olive)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'rpm', label: 'Anti-Torque Spin', min: 0, max: 80, step: 5, unit: 'rpm' },
    { key: 'finAccent', label: 'Hi-Vis Caution Trim', min: 0, max: 1, step: 1, unit: '' },
    { key: 'scale', label: 'Assembly Scale', min: 0.85, max: 1.25, step: 0.05, unit: 'x' },
  ],
  presets: [
    {
      id: 'heli_tail_fenestron',
      label: 'H135 Fenestron Shroud',
      recipe: makeCustomRecipe({
        customAssetId: 'heli_tail_antitorque',
        presetId: 'heli_tail_fenestron',
        name: 'H135 Fenestron Shrouded Fan-in-Fin Boom',
        seed: 9111,
        geometryParams: { antiTorqueMode: 1, boomLenM: 1.68, liveryTone: 0, rpm: 55, finAccent: 1, scale: 1.0 },
        baseColor: '#dc2626',
        accentColor: '#facc15',
        massKg: 145,
      }),
    },
    {
      id: 'heli_tail_open_tr',
      label: 'Open 4-Blade Tail Rotor',
      recipe: makeCustomRecipe({
        customAssetId: 'heli_tail_antitorque',
        presetId: 'heli_tail_open_tr',
        name: 'Open 90° Bevel Gearbox Tail Rotor',
        seed: 9112,
        geometryParams: { antiTorqueMode: 0, boomLenM: 1.72, liveryTone: 1, rpm: 50, finAccent: 1, scale: 1.0 },
        baseColor: '#3b4454',
        accentColor: '#f59e0b',
        massKg: 130,
      }),
    },
    {
      id: 'heli_tail_notar',
      label: 'NOTAR Coanda Slot Boom',
      recipe: makeCustomRecipe({
        customAssetId: 'heli_tail_antitorque',
        presetId: 'heli_tail_notar',
        name: 'NOTAR Coanda Circulation & Direct-Jet Boom',
        seed: 9113,
        geometryParams: { antiTorqueMode: 2, boomLenM: 1.62, liveryTone: 2, rpm: 0, finAccent: 1, scale: 1.0 },
        baseColor: '#252c36',
        accentColor: '#38bdf8',
        massKg: 120,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const mode = Math.round(gp.antiTorqueMode ?? 1);
    const len = gp.boomLenM ?? 1.68;
    const tone = Math.round(gp.liveryTone ?? 0);
    const rpm = gp.rpm ?? 55;
    const scale = gp.scale ?? 1.0;

    const parts = buildHeliTailAntiTorqueParts({
      antiTorqueMode: mode,
      boomRoot: new THREE.Vector3(0, 0.34, len * 0.45),
      boomTip: new THREE.Vector3(0, 0.46, -len * 0.55),
      scale,
    });

    const colors = [0xdc2626, 0x3b4454, 0x3d4839];
    const skinMat = new THREE.MeshPhysicalMaterial({ color: colors[tone] ?? 0xdc2626, roughness: 0.32, metalness: 0.32, clearcoat: 0.55 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e242e, roughness: 0.42, metalness: 0.72 });
    const accentMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(recipe.materialParams.accentColor || '#facc15'), roughness: 0.28, metalness: 0.28 });
    const strobeMat = new THREE.MeshStandardMaterial({ color: 0xff2b1f, emissive: 0xff2200, emissiveIntensity: 2.2 });

    const disposables: Array<{ dispose: () => void }> = [
      parts.boomSkinGeo, parts.trimMechGeo, parts.accentFinGeo, parts.strobeGeo,
      skinMat, trimMat, accentMat, strobeMat,
    ];
    if (parts.tailRotorSpinGeo) disposables.push(parts.tailRotorSpinGeo);

    const root = new THREE.Group();
    root.name = 'heli_tail_antitorque_root';

    const boomGroup = new THREE.Group();
    boomGroup.name = 'heli_tailboom_structure';
    boomGroup.add(
      new THREE.Mesh(parts.boomSkinGeo, skinMat),
      new THREE.Mesh(parts.trimMechGeo, trimMat),
      new THREE.Mesh(parts.accentFinGeo, accentMat),
      new THREE.Mesh(parts.strobeGeo, strobeMat),
    );

    const fanSpin = new THREE.Group();
    fanSpin.name = 'heli_antitorque_rotor_spin';
    fanSpin.position.copy(parts.tailRotorPivot);
    if (parts.tailRotorSpinGeo) {
      fanSpin.add(new THREE.Mesh(parts.tailRotorSpinGeo, trimMat));
    }

    root.add(boomGroup, fanSpin);

    return {
      root,
      needsContinuousLoop: true,
      update(_dt, elapsed, explodeM) {
        fanSpin.position.x = parts.tailRotorPivot.x + explodeM * 0.28;
        if (rpm > 0 && parts.tailRotorSpinGeo) {
          fanSpin.rotation.x = elapsed * (rpm / 60) * Math.PI * 2 * 6;
        }
        const strobe = Math.pow(Math.max(0, Math.sin(elapsed * 4.8)), 8);
        strobeMat.emissiveIntensity = 0.4 + strobe * 3.4;
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const len = (recipe.geometryParams.boomLenM ?? 1.68).toFixed(2);
    return `
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.14, ${len}, 14), primaryMat);
  boom.rotation.x = Math.PI / 2;
  boom.position.y = 0.38;
  root.add(boom);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 0.34), accentMat);
  fin.position.set(0, 0.54, -${(Number(len) * 0.5).toFixed(2)});
  root.add(fin);`;
  },
};
