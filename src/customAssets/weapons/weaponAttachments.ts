import * as THREE from 'three';
import {
  MuzzleAttachmentId,
  OpticAttachmentId,
  SanctuaryAttachmentId,
  UnderbarrelAttachmentId,
} from './weaponMath';
import {
  WeaponMeshBatcher,
  addTriggerAssembly,
  createWeaponPbrTextureSet,
  extrudeSideProfile,
  extrudeSideProfileWithHoles,
} from './weaponTextures';
import {
  createChamferedBoxGeometry,
  createChamferedCylinderGeometry,
} from '../../utils/chamferGeometry';

const cBox = (w: number, h: number, d: number, bevel?: number, segs = 1) =>
  createChamferedBoxGeometry(w, h, d, bevel, segs);

export interface AttachmentMaterialPack {
  bodyDark: THREE.MeshStandardMaterial;
  metalSteel: THREE.MeshStandardMaterial;
  accentGold: THREE.MeshStandardMaterial;
  polymerTan: THREE.MeshStandardMaterial;
  boreBlack: THREE.MeshStandardMaterial;
  glassLens: THREE.MeshPhysicalMaterial;
  rubyLens: THREE.MeshPhysicalMaterial;
  emissiveRed: THREE.MeshStandardMaterial;
  emissiveCyan: THREE.MeshStandardMaterial;
  emissiveAmber: THREE.MeshStandardMaterial;
  emissiveThermal: THREE.MeshStandardMaterial;
}

export function createAttachmentMaterialPack(
  disposables: Array<{ dispose: () => void }>,
): AttachmentMaterialPack {
  const gunTex = createWeaponPbrTextureSet('gunmetal', '#202630', 401, disposables);
  const steelTex = createWeaponPbrTextureSet('gunmetal', '#646e7d', 419, disposables);
  const tanTex = createWeaponPbrTextureSet('polymer_fde', '#947e5c', 433, disposables);

  const pack: AttachmentMaterialPack = {
    bodyDark: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: gunTex.map,
      bumpMap: gunTex.bumpMap,
      bumpScale: 0.0025,
      roughnessMap: gunTex.roughnessMap,
      roughness: 0.56,
      metalness: 0.72,
    }),
    metalSteel: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: steelTex.map,
      bumpMap: steelTex.bumpMap,
      bumpScale: 0.002,
      roughnessMap: steelTex.roughnessMap,
      roughness: 0.34,
      metalness: 0.9,
    }),
    accentGold: new THREE.MeshStandardMaterial({
      color: 0xd4a644,
      roughness: 0.25,
      metalness: 0.92,
    }),
    polymerTan: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tanTex.map,
      bumpMap: tanTex.bumpMap,
      bumpScale: 0.0035,
      roughnessMap: tanTex.roughnessMap,
      roughness: 0.78,
      metalness: 0.08,
    }),
    boreBlack: new THREE.MeshStandardMaterial({
      color: 0x050608,
      roughness: 0.92,
      metalness: 0.1,
    }),
    glassLens: new THREE.MeshPhysicalMaterial({
      color: 0x4cc9f0,
      transparent: true,
      opacity: 0.34,
      roughness: 0.04,
      metalness: 0.12,
      ior: 1.52,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    rubyLens: new THREE.MeshPhysicalMaterial({
      color: 0xd946ef,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.42,
      roughness: 0.05,
      metalness: 0.18,
      ior: 1.56,
      clearcoat: 1.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    emissiveRed: new THREE.MeshStandardMaterial({
      color: 0xff3b3b,
      emissive: 0xff1e1e,
      emissiveIntensity: 2.3,
      roughness: 0.18,
    }),
    emissiveCyan: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 2.2,
      roughness: 0.16,
    }),
    emissiveAmber: new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
    emissiveThermal: new THREE.MeshStandardMaterial({
      color: 0x5eead4,
      emissive: 0x10b981,
      emissiveIntensity: 1.9,
      roughness: 0.1,
      metalness: 0.42,
    }),
  };
  disposables.push(
    pack.bodyDark,
    pack.metalSteel,
    pack.accentGold,
    pack.polymerTan,
    pack.boreBlack,
    pack.glassLens,
    pack.rubyLens,
    pack.emissiveRed,
    pack.emissiveCyan,
    pack.emissiveAmber,
    pack.emissiveThermal,
  );
  return pack;
}

function placed(
  geo: THREE.BufferGeometry,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.BufferGeometry {
  if (rx) geo.rotateX(rx);
  if (ry) geo.rotateY(ry);
  if (rz) geo.rotateZ(rz);
  if (x || y || z) geo.translate(x, y, z);
  return geo;
}

function addKnurlRing(
  batcher: WeaponMeshBatcher,
  mat: THREE.Material,
  radius: number,
  length: number,
  zPos: number,
  yPos = 0,
  xPos = 0,
  ridges = 16,
  axis: 'z' | 'y' | 'x' = 'z',
): void {
  const segH = Math.max(0.004, length);
  for (let i = 0; i < ridges; i++) {
    const a = (i / ridges) * Math.PI * 2;
    if (axis === 'z') {
      const box = new THREE.BoxGeometry(0.0022, 0.0024, segH);
      box.rotateZ(a);
      box.translate(xPos + Math.cos(a) * radius, yPos + Math.sin(a) * radius, zPos);
      batcher.add(box, mat);
    } else if (axis === 'y') {
      const box = new THREE.BoxGeometry(0.0022, segH, 0.0024);
      box.rotateY(-a);
      box.translate(xPos + Math.cos(a) * radius, yPos, zPos + Math.sin(a) * radius);
      batcher.add(box, mat);
    } else {
      const box = new THREE.BoxGeometry(segH, 0.0022, 0.0024);
      box.rotateX(a);
      box.translate(xPos, yPos + Math.cos(a) * radius, zPos + Math.sin(a) * radius);
      batcher.add(box, mat);
    }
  }
}

/**
 * Builds one of the 4 modular Firearm Optics mounted centered on `(0, 0, 0)`
 * facing forward along `+Z`, seated squarely atop a Picatinny rail at `y = 0`.
 */
export function buildOpticAttachment(
  id: OpticAttachmentId,
  mats: AttachmentMaterialPack,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  g.name = `att_optic_${id}`;
  const solid = new WeaponMeshBatcher();
  const glow = new WeaponMeshBatcher();

  if (id === 'iron_sights') {
    // Low-profile folding tritium iron sights: clamp base, beveled wings, aperture drum, clamp bolt
    solid.add(placed(cBox(0.03, 0.011, 0.042, 0.0022), 0, 0.0055, 0), mats.bodyDark);
    solid.add(placed(cBox(0.036, 0.005, 0.012, 0.0012), 0, 0.006, 0), mats.metalSteel);
    solid.add(
      placed(new THREE.CylinderGeometry(0.0045, 0.0045, 0.008, 12), 0.019, 0.006, 0, 0, 0, Math.PI * 0.5),
      mats.accentGold,
    );
    const wingGeo = extrudeSideProfile(
      [
        [-0.016, 0.01],
        [0.014, 0.01],
        [0.009, 0.036],
        [-0.011, 0.036],
      ],
      0.0048,
      0.001,
      1,
    );
    const wingRGeo = wingGeo.clone();
    solid.add(placed(wingGeo, -0.0115, 0, 0), mats.metalSteel);
    solid.add(placed(wingRGeo, 0.0115, 0, 0), mats.metalSteel);
    // Top hood bar + rear aperture disk
    solid.add(placed(cBox(0.026, 0.004, 0.012, 0.001), 0, 0.035, 0.001), mats.bodyDark);
    solid.add(placed(new THREE.TorusGeometry(0.0052, 0.0018, 8, 14), 0, 0.024, 0.002), mats.bodyDark);
    // Twin tritium night dots flanking aperture
    for (const sx of [-0.0085, 0.0085]) {
      glow.add(placed(new THREE.SphereGeometry(0.0022, 8, 8), sx, 0.024, -0.004), mats.emissiveThermal);
    }
    glow.add(placed(new THREE.SphereGeometry(0.002, 8, 8), 0, 0.0285, 0.005), mats.emissiveThermal);
  } else if (id === 'reflex_red_dot') {
    // Chamfered dual-strut holographic reflex sight with thumbscrew mount & micro windage dials
    solid.add(placed(cBox(0.034, 0.013, 0.064, 0.0025), 0, 0.0065, 0), mats.bodyDark);
    solid.add(placed(cBox(0.038, 0.007, 0.024, 0.0016), 0, 0.01, -0.004), mats.metalSteel);
    // Side QD clamp thumbscrew
    solid.add(
      placed(new THREE.CylinderGeometry(0.007, 0.007, 0.01, 12), 0.022, 0.01, -0.004, 0, 0, Math.PI * 0.5),
      mats.metalSteel,
    );
    solid.add(placed(new THREE.BoxGeometry(0.004, 0.016, 0.005), 0.027, 0.01, -0.004), mats.accentGold);
    // Battery housing forward ledge
    solid.add(placed(cBox(0.032, 0.016, 0.024, 0.0028), 0, 0.018, 0.018), mats.bodyDark);
    solid.add(placed(new THREE.CylinderGeometry(0.0075, 0.0075, 0.005, 12), 0, 0.027, 0.021), mats.accentGold);
    // Hollow dual-wall chamfered optic window hood (true see-through aperture!)
    const hoodOuter: Array<[number, number]> = [
      [-0.024, 0.013],
      [0.024, 0.013],
      [0.019, 0.056],
      [-0.016, 0.056],
    ];
    const hoodHole: Array<[number, number]> = [
      [-0.017, 0.02],
      [0.016, 0.02],
      [0.012, 0.049],
      [-0.01, 0.049],
    ];
    solid.add(extrudeSideProfileWithHoles(hoodOuter, [hoodHole], 0.038, 0.0018, 1), mats.bodyDark);
    // Front protective outer collar frame
    solid.add(placed(new THREE.BoxGeometry(0.042, 0.005, 0.006), 0, 0.056, 0.017), mats.metalSteel);
    solid.add(placed(new THREE.BoxGeometry(0.005, 0.036, 0.008), -0.019, 0.036, 0.017), mats.metalSteel);
    solid.add(placed(new THREE.BoxGeometry(0.005, 0.036, 0.008), 0.019, 0.036, 0.017), mats.metalSteel);
    // Windage & elevation micro-adjust dials
    solid.add(placed(new THREE.CylinderGeometry(0.005, 0.005, 0.006, 10), 0, 0.059, -0.004), mats.accentGold);
    solid.add(
      placed(new THREE.CylinderGeometry(0.005, 0.005, 0.006, 10), 0.022, 0.034, -0.004, 0, 0, Math.PI * 0.5),
      mats.accentGold,
    );
    // Angled ruby anti-reflective coated lens + crisp floating red reticle dot
    glow.add(placed(new THREE.PlaneGeometry(0.029, 0.027), 0, 0.036, 0.011, -0.16, 0, 0), mats.rubyLens);
    glow.add(placed(new THREE.SphereGeometry(0.0024, 8, 8), 0, 0.036, 0.008), mats.emissiveRed);
    glow.add(placed(new THREE.TorusGeometry(0.0068, 0.0008, 6, 18), 0, 0.036, 0.008), mats.emissiveRed);
  } else if (id === 'acog_4x') {
    // Sculpted 4x ACOG prism optic: dual thumbscrew mount, tapered bell, fiber-optic tube, knurled diopter
    const baseGeo = extrudeSideProfile(
      [
        [-0.056, 0.0],
        [0.056, 0.0],
        [0.048, 0.026],
        [-0.044, 0.026],
      ],
      0.032,
      0.002,
      1,
    );
    solid.add(baseGeo, mats.bodyDark);
    for (const tz of [-0.032, 0.028]) {
      solid.add(
        placed(new THREE.CylinderGeometry(0.0075, 0.0075, 0.012, 12), 0.021, 0.01, tz, 0, 0, Math.PI * 0.5),
        mats.metalSteel,
      );
      solid.add(placed(new THREE.BoxGeometry(0.004, 0.016, 0.005), 0.027, 0.01, tz), mats.accentGold);
    }
    // Sculpted stepped main housing tube
    solid.add(
      placed(new THREE.CylinderGeometry(0.021, 0.0185, 0.125, 22), 0, 0.041, 0.004, Math.PI * 0.5),
      mats.bodyDark,
    );
    // Tapered objective bell + recessed shadow collar
    solid.add(
      placed(new THREE.CylinderGeometry(0.0275, 0.021, 0.048, 22), 0, 0.041, 0.072, Math.PI * 0.5),
      mats.bodyDark,
    );
    solid.add(placed(new THREE.TorusGeometry(0.0272, 0.0028, 8, 22), 0, 0.041, 0.095), mats.metalSteel);
    solid.add(
      placed(new THREE.CylinderGeometry(0.0235, 0.0235, 0.012, 18), 0, 0.041, 0.091, Math.PI * 0.5),
      mats.boreBlack,
    );
    // Eyepiece rubberized ring + knurled diopter
    solid.add(
      placed(new THREE.CylinderGeometry(0.021, 0.0195, 0.032, 20), 0, 0.041, -0.068, Math.PI * 0.5),
      mats.metalSteel,
    );
    addKnurlRing(solid, mats.bodyDark, 0.0212, 0.018, -0.068, 0.041, 0, 18, 'z');
    // Capped elevation/windage brass turrets with tether boss
    solid.add(placed(new THREE.CylinderGeometry(0.0105, 0.0115, 0.015, 14), 0, 0.067, -0.022), mats.bodyDark);
    solid.add(placed(new THREE.CylinderGeometry(0.0085, 0.0085, 0.005, 14), 0, 0.075, -0.022), mats.accentGold);
    solid.add(
      placed(new THREE.CylinderGeometry(0.01, 0.011, 0.014, 14), 0.026, 0.041, -0.022, 0, 0, Math.PI * 0.5),
      mats.bodyDark,
    );
    solid.add(
      placed(new THREE.CylinderGeometry(0.008, 0.008, 0.005, 14), 0.034, 0.041, -0.022, 0, 0, Math.PI * 0.5),
      mats.accentGold,
    );
    // Fiber-optic collector rail brackets + glowing red fiber strip
    for (const fz of [-0.012, 0.048]) {
      solid.add(placed(new THREE.BoxGeometry(0.012, 0.014, 0.01), 0, 0.065, fz), mats.metalSteel);
    }
    glow.add(
      placed(new THREE.CylinderGeometry(0.0036, 0.0036, 0.068, 12), 0, 0.068, 0.018, Math.PI * 0.5),
      mats.emissiveRed,
    );
    // Front objective & rear eyepiece sapphire lenses
    glow.add(placed(new THREE.CircleGeometry(0.0235, 20), 0, 0.041, 0.095), mats.glassLens);
    glow.add(placed(new THREE.CircleGeometry(0.0165, 16), 0, 0.041, -0.084, 0, Math.PI, 0), mats.rubyLens);
  } else {
    // Thermal Sniper 10x FLIR: scalloped sunshade, knurled focus ring, battery pod, dual turret drums, flip-cap hinge
    solid.add(placed(cBox(0.038, 0.022, 0.175, 0.0032), 0, 0.011, 0.0), mats.bodyDark);
    for (const rz of [-0.065, 0.0, 0.065]) {
      solid.add(
        placed(new THREE.CylinderGeometry(0.0065, 0.0065, 0.012, 12), 0.024, 0.011, rz, 0, 0, Math.PI * 0.5),
        mats.accentGold,
      );
    }
    // Dual scope mount rings
    for (const rz of [-0.055, 0.055]) {
      solid.add(placed(new THREE.TorusGeometry(0.0285, 0.007, 10, 20), 0, 0.048, rz), mats.metalSteel);
    }
    // Tan armored FLIR thermal core housing with beveled chamfer
    const flirBody = extrudeSideProfile(
      [
        [-0.062, 0.023],
        [0.072, 0.023],
        [0.076, 0.071],
        [-0.056, 0.073],
      ],
      0.058,
      0.004,
      2,
    );
    solid.add(flirBody, mats.polymerTan);
    // Side battery compartment cylinder + knurled end cap
    solid.add(
      placed(new THREE.CylinderGeometry(0.014, 0.014, 0.058, 16), -0.034, 0.046, 0.008, Math.PI * 0.5),
      mats.bodyDark,
    );
    solid.add(
      placed(new THREE.CylinderGeometry(0.0145, 0.0145, 0.008, 14), -0.034, 0.046, 0.039, Math.PI * 0.5),
      mats.accentGold,
    );
    // Side mini Picatinny rail + power button LED
    solid.add(placed(new THREE.BoxGeometry(0.008, 0.014, 0.062), 0.032, 0.061, 0.026), mats.bodyDark);
    glow.add(placed(new THREE.SphereGeometry(0.0028, 8, 8), -0.031, 0.065, -0.032), mats.emissiveThermal);
    // Oversized objective housing + scalloped sunshade hood + flip-cap hinge
    solid.add(
      placed(new THREE.CylinderGeometry(0.0355, 0.029, 0.064, 24), 0, 0.048, 0.098, Math.PI * 0.5),
      mats.bodyDark,
    );
    addKnurlRing(solid, mats.metalSteel, 0.0355, 0.018, 0.114, 0.048, 0, 20, 'z');
    solid.add(
      placed(new THREE.CylinderGeometry(0.037, 0.0355, 0.042, 24, 1, true), 0, 0.048, 0.146, Math.PI * 0.5),
      mats.bodyDark,
    );
    solid.add(placed(new THREE.TorusGeometry(0.0365, 0.0032, 8, 24), 0, 0.048, 0.166), mats.metalSteel);
    solid.add(
      placed(new THREE.CylinderGeometry(0.0315, 0.0315, 0.018, 22), 0, 0.048, 0.132, Math.PI * 0.5),
      mats.boreBlack,
    );
    // Open flip-up cap hinge + lid angled above objective
    solid.add(placed(new THREE.BoxGeometry(0.018, 0.01, 0.016), 0, 0.086, 0.156), mats.bodyDark);
    solid.add(
      placed(new THREE.CylinderGeometry(0.034, 0.034, 0.006, 20), 0, 0.112, 0.138, 0.48, 0, 0),
      mats.bodyDark,
    );
    // Knurled rear eyepiece bell
    solid.add(
      placed(new THREE.CylinderGeometry(0.0225, 0.026, 0.072, 22), 0, 0.048, -0.084, Math.PI * 0.5),
      mats.bodyDark,
    );
    addKnurlRing(solid, mats.metalSteel, 0.0235, 0.02, -0.095, 0.048, 0, 18, 'z');
    solid.add(placed(new THREE.TorusGeometry(0.0228, 0.0032, 8, 20), 0, 0.048, -0.119), mats.metalSteel);
    // Twin knurled gold precision BDC elevation & windage turret drums
    solid.add(placed(new THREE.CylinderGeometry(0.0135, 0.0145, 0.022, 16), 0, 0.084, 0.002), mats.bodyDark);
    solid.add(placed(new THREE.CylinderGeometry(0.0138, 0.0138, 0.01, 16), 0, 0.09, 0.002), mats.accentGold);
    addKnurlRing(solid, mats.bodyDark, 0.014, 0.01, 0.002, 0.09, 0, 16, 'y');
    solid.add(
      placed(new THREE.CylinderGeometry(0.0125, 0.0135, 0.02, 16), 0.039, 0.048, 0.002, 0, 0, Math.PI * 0.5),
      mats.bodyDark,
    );
    solid.add(
      placed(new THREE.CylinderGeometry(0.0128, 0.0128, 0.009, 16), 0.046, 0.048, 0.002, 0, 0, Math.PI * 0.5),
      mats.accentGold,
    );
    addKnurlRing(solid, mats.bodyDark, 0.013, 0.009, 0.002, 0.048, 0.046, 14, 'x');
    // Recessed coated germanium FLIR thermal lens
    glow.add(placed(new THREE.CircleGeometry(0.03, 22), 0, 0.048, 0.14), mats.emissiveThermal);
  }

  solid.flush(g, `optic_${id}_solid`, disposables, true);
  glow.flush(g, `optic_${id}_glow`, disposables, false);
  return g;
}

/**
 * Builds one of the 2 modular Muzzle attachments aligned along `+Z` starting at `z = 0`.
 */
export function buildMuzzleAttachment(
  id: MuzzleAttachmentId,
  mats: AttachmentMaterialPack,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  g.name = `att_muzzle_${id}`;
  const solid = new WeaponMeshBatcher();

  if (id === 'flash_hider') {
    // Crush washer + slotted A2/3-prong birdcage flash hider + dark recessed bore
    solid.add(
      placed(new THREE.CylinderGeometry(0.0115, 0.0125, 0.007, 16), 0, 0, 0.0035, Math.PI * 0.5),
      mats.metalSteel,
    );
    solid.add(
      placed(new THREE.CylinderGeometry(0.0135, 0.0135, 0.018, 16), 0, 0, 0.015, Math.PI * 0.5),
      mats.bodyDark,
    );
    // 5 birdcage slotted ribs forming real gaps around dark inner tube
    solid.add(
      placed(new THREE.CylinderGeometry(0.0085, 0.0085, 0.038, 14), 0, 0, 0.038, Math.PI * 0.5),
      mats.boreBlack,
    );
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      solid.add(
        placed(
          new THREE.BoxGeometry(0.0052, 0.0046, 0.036),
          Math.cos(a) * 0.0118,
          Math.sin(a) * 0.0118,
          0.038,
          0,
          0,
          a,
        ),
        mats.metalSteel,
      );
    }
    solid.add(placed(new THREE.TorusGeometry(0.0122, 0.0034, 8, 16), 0, 0, 0.056), mats.bodyDark);
    solid.add(
      placed(new THREE.CylinderGeometry(0.0078, 0.0078, 0.01, 14), 0, 0, 0.056, Math.PI * 0.5),
      mats.boreBlack,
    );
  } else {
    // Tactical Suppressor: knurled QD mount collar, baffled welded seams, heat-mirage bands, recessed bore
    solid.add(
      placed(new THREE.CylinderGeometry(0.0235, 0.0195, 0.03, 22), 0, 0, 0.015, Math.PI * 0.5),
      mats.metalSteel,
    );
    addKnurlRing(solid, mats.bodyDark, 0.0235, 0.016, 0.018, 0, 0, 20, 'z');
    // Main matte titanium suppressor tube with chamfered end rims
    solid.add(
      placed(createChamferedCylinderGeometry(0.0222, 0.0222, 0.165, 22, 0.0022), 0, 0, 0.112, Math.PI * 0.5),
      mats.bodyDark,
    );
    // Welded baffle rib rings & subtle bronze heat-tint band
    for (let i = 0; i < 4; i++) {
      solid.add(
        placed(new THREE.TorusGeometry(0.0224, 0.0022, 8, 22), 0, 0, 0.05 + i * 0.042),
        i === 2 ? mats.accentGold : mats.metalSteel,
      );
    }
    // Chamfered vented endcap + recessed black muzzle bore
    solid.add(
      placed(new THREE.CylinderGeometry(0.019, 0.0222, 0.015, 22), 0, 0, 0.198, Math.PI * 0.5),
      mats.accentGold,
    );
    solid.add(
      placed(new THREE.CylinderGeometry(0.0095, 0.0095, 0.012, 16), 0, 0, 0.201, Math.PI * 0.5),
      mats.boreBlack,
    );
  }

  solid.flush(g, `muzzle_${id}_solid`, disposables, true);
  return g;
}

/**
 * Builds one of the 4 modular Underbarrel attachments suspended cleanly below `y = 0`
 * (top rail contact at `y = 0`), oriented forward along `+Z`.
 */
export function buildUnderbarrelAttachment(
  id: UnderbarrelAttachmentId,
  mats: AttachmentMaterialPack,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  g.name = `att_underbarrel_${id}`;
  const solid = new WeaponMeshBatcher();
  const glow = new WeaponMeshBatcher();

  if (id === 'none_rail') {
    // Low-profile ribbed ladder rail cover
    solid.add(placed(cBox(0.028, 0.008, 0.115, 0.0018), 0, -0.004, 0), mats.bodyDark);
    for (let i = 0; i < 5; i++) {
      solid.add(placed(new THREE.BoxGeometry(0.03, 0.0035, 0.009), 0, -0.009, -0.04 + i * 0.02), mats.metalSteel);
    }
  } else if (id === 'target_laser') {
    // Detailed PEQ-15 tactical aiming laser box with twin emitter bezels, dial knob, pressure-pad plug
    const body = extrudeSideProfile(
      [
        [-0.046, 0.0],
        [0.046, 0.0],
        [0.044, -0.029],
        [-0.042, -0.029],
      ],
      0.042,
      0.003,
      1,
    );
    solid.add(body, mats.polymerTan);
    // Rail clamp bolt
    solid.add(
      placed(new THREE.CylinderGeometry(0.0055, 0.0055, 0.009, 12), 0.024, -0.007, -0.01, 0, 0, Math.PI * 0.5),
      mats.metalSteel,
    );
    // Twin IR + visible emitter bezels
    solid.add(
      placed(new THREE.CylinderGeometry(0.0085, 0.0085, 0.012, 14), -0.01, -0.015, 0.048, Math.PI * 0.5),
      mats.metalSteel,
    );
    solid.add(
      placed(new THREE.CylinderGeometry(0.007, 0.007, 0.012, 14), 0.01, -0.015, 0.048, Math.PI * 0.5),
      mats.bodyDark,
    );
    solid.add(placed(new THREE.CylinderGeometry(0.006, 0.006, 0.006, 12), 0, -0.031, -0.018), mats.accentGold);
    solid.add(
      placed(new THREE.CylinderGeometry(0.0045, 0.0045, 0.01, 10), -0.024, -0.015, -0.024, 0, 0, Math.PI * 0.5),
      mats.bodyDark,
    );
    glow.add(
      placed(new THREE.CylinderGeometry(0.0056, 0.0056, 0.006, 12), -0.01, -0.015, 0.054, Math.PI * 0.5),
      mats.emissiveRed,
    );
    glow.add(placed(new THREE.SphereGeometry(0.0022, 8, 8), 0.012, -0.028, -0.032), mats.emissiveThermal);
    // Crisp aiming beam segment
    glow.add(
      placed(new THREE.CylinderGeometry(0.0014, 0.0014, 0.25, 6), -0.01, -0.015, 0.18, Math.PI * 0.5),
      mats.emissiveRed,
    );
  } else if (id === 'vertical_foregrip') {
    // Picatinny cross-bolt clamp + sculpted ribbed vertical grip + knurled waterproof cap
    solid.add(placed(cBox(0.034, 0.016, 0.058, 0.0028), 0, -0.008, 0), mats.metalSteel);
    solid.add(
      placed(new THREE.CylinderGeometry(0.006, 0.006, 0.01, 12), 0.02, -0.008, 0, 0, 0, Math.PI * 0.5),
      mats.accentGold,
    );
    const gripProfile = [
      new THREE.Vector2(0.0, -0.118),
      new THREE.Vector2(0.017, -0.118),
      new THREE.Vector2(0.0195, -0.11),
      new THREE.Vector2(0.0168, -0.095),
      new THREE.Vector2(0.0185, -0.082),
      new THREE.Vector2(0.0162, -0.068),
      new THREE.Vector2(0.0182, -0.054),
      new THREE.Vector2(0.016, -0.04),
      new THREE.Vector2(0.0178, -0.026),
      new THREE.Vector2(0.016, -0.016),
      new THREE.Vector2(0.0, -0.016),
    ];
    solid.add(new THREE.LatheGeometry(gripProfile, 20), mats.bodyDark);
    solid.add(placed(new THREE.CylinderGeometry(0.0185, 0.0168, 0.012, 16), 0, -0.116, 0), mats.accentGold);
    addKnurlRing(solid, mats.bodyDark, 0.0182, 0.008, 0, -0.116, 0, 14, 'y');
  } else {
    // 40mm EMP Grenade Launcher: quadrant rail clamp, ribbed breech tube, side hinge, hollow trigger guard + EMP canister
    solid.add(placed(cBox(0.046, 0.021, 0.215, 0.0035), 0, -0.0105, 0.0), mats.bodyDark);
    // Twin side clamping blocks + cross bolts
    for (const tz of [-0.075, 0.065]) {
      solid.add(
        placed(new THREE.CylinderGeometry(0.0065, 0.0065, 0.012, 12), 0.027, -0.011, tz, 0, 0, Math.PI * 0.5),
        mats.accentGold,
      );
    }
    // Breech collar & ribbed launcher tube
    solid.add(
      placed(new THREE.CylinderGeometry(0.0275, 0.0275, 0.055, 22), 0, -0.039, -0.068, Math.PI * 0.5),
      mats.bodyDark,
    );
    solid.add(
      placed(new THREE.CylinderGeometry(0.025, 0.025, 0.145, 22), 0, -0.039, 0.032, Math.PI * 0.5),
      mats.metalSteel,
    );
    for (let i = 0; i < 4; i++) {
      solid.add(
        placed(new THREE.TorusGeometry(0.0255, 0.0024, 8, 22), 0, -0.039, -0.025 + i * 0.032),
        mats.bodyDark,
      );
    }
    // Side-swing barrel latch lever
    solid.add(placed(cBox(0.01, 0.016, 0.046, 0.002), -0.029, -0.036, -0.055), mats.accentGold);
    // Hollow trigger guard + curved blade under breech
    addTriggerAssembly(solid, mats.bodyDark, mats.metalSteel, -0.078, -0.058);
    // Muzzle recessed collar + glowing cyan 40mm EMP canister warhead
    solid.add(placed(new THREE.TorusGeometry(0.0245, 0.0032, 8, 22), 0, -0.039, 0.104), mats.bodyDark);
    const nose = new THREE.SphereGeometry(0.0215, 18, 12);
    nose.scale(1, 1, 1.35);
    glow.add(placed(nose, 0, -0.039, 0.114), mats.emissiveCyan);
    glow.add(placed(new THREE.TorusGeometry(0.0225, 0.002, 8, 18), 0, -0.039, 0.108), mats.emissiveCyan);
  }

  solid.flush(g, `under_${id}_solid`, disposables, true);
  glow.flush(g, `under_${id}_glow`, disposables, false);
  return g;
}

/**
 * Builds one of the 4 Sanctuary Armory Modular Attachments:
 * Holo Astrolabe Sight, Kintsugi Mana Amplifier Muzzle, Cryo-Plasma Bayonet, Hearth Lantern Charm.
 */
export function buildSanctuaryAttachment(
  id: SanctuaryAttachmentId,
  mats: AttachmentMaterialPack,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  g.name = `att_sanctuary_${id}`;
  const solid = new WeaponMeshBatcher();
  const glow = new WeaponMeshBatcher();

  if (id === 'holo_astrolabe') {
    solid.add(new THREE.TorusGeometry(0.054, 0.0046, 12, 32), mats.accentGold);
    solid.add(placed(new THREE.TorusGeometry(0.044, 0.0026, 8, 28), 0, 0, 0, Math.PI * 0.18, Math.PI * 0.4, 0), mats.metalSteel);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      solid.add(
        placed(new THREE.BoxGeometry(0.004, 0.016, 0.004), Math.cos(a) * 0.054, Math.sin(a) * 0.054, 0, 0, 0, a - Math.PI * 0.5),
        mats.accentGold,
      );
    }
    glow.add(placed(new THREE.TorusGeometry(0.036, 0.0032, 8, 24), 0, 0, 0, 0, Math.PI * 0.35, 0), mats.emissiveCyan);
    glow.add(new THREE.OctahedronGeometry(0.011, 0), mats.emissiveAmber);
  } else if (id === 'mana_amplifier') {
    solid.add(
      placed(new THREE.CylinderGeometry(0.033, 0.022, 0.072, 16), 0, 0, 0, Math.PI * 0.5),
      mats.bodyDark,
    );
    solid.add(placed(new THREE.TorusGeometry(0.036, 0.0058, 10, 22), 0, 0, 0.028), mats.accentGold);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      solid.add(
        placed(new THREE.BoxGeometry(0.005, 0.012, 0.054), Math.cos(a) * 0.028, Math.sin(a) * 0.028, 0, 0, 0, a),
        mats.accentGold,
      );
    }
    glow.add(placed(new THREE.TorusGeometry(0.026, 0.0034, 8, 18), 0, 0, 0.036), mats.emissiveAmber);
  } else if (id === 'cryo_bayonet') {
    // Ornate brass clamp + double-beveled crystal blade with central steel fuller spine
    solid.add(cBox(0.032, 0.024, 0.048, 0.0035), mats.accentGold);
    solid.add(placed(cBox(0.012, 0.038, 0.012, 0.0022), 0, 0, 0.02), mats.metalSteel);
    solid.add(placed(new THREE.BoxGeometry(0.009, 0.007, 0.165), 0, 0.001, 0.1), mats.metalSteel);
    const bladeGeo = extrudeSideProfile(
      [
        [0.02, -0.015],
        [0.25, 0.002],
        [0.195, 0.024],
        [0.02, 0.014],
      ],
      0.0085,
      0.0024,
      2,
    );
    glow.add(bladeGeo, mats.emissiveCyan);
  } else {
    // Sanctuary Hearth Lantern Charm: brass link chain, hexagonal caged frame, warm amber ember crystal
    for (let i = 0; i < 4; i++) {
      solid.add(
        placed(
          new THREE.TorusGeometry(0.005, 0.0015, 6, 12),
          0,
          -0.008 - i * 0.011,
          0,
          0,
          i % 2 === 0 ? 0 : Math.PI * 0.5,
          0,
        ),
        mats.accentGold,
      );
    }
    solid.add(placed(new THREE.ConeGeometry(0.031, 0.024, 6), 0, -0.058, 0), mats.bodyDark);
    solid.add(placed(new THREE.TorusGeometry(0.027, 0.0026, 6, 6), 0, -0.068, 0, Math.PI * 0.5), mats.accentGold);
    // 6 corner brass cage ribs enclosing glowing lantern ember
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      solid.add(
        placed(new THREE.CylinderGeometry(0.0018, 0.0018, 0.046, 6), Math.cos(a) * 0.024, -0.09, Math.sin(a) * 0.024),
        mats.accentGold,
      );
    }
    solid.add(placed(new THREE.CylinderGeometry(0.024, 0.018, 0.014, 6), 0, -0.114, 0), mats.bodyDark);
    solid.add(placed(new THREE.SphereGeometry(0.006, 8, 8), 0, -0.124, 0), mats.accentGold);
    glow.add(placed(new THREE.OctahedronGeometry(0.019, 1), 0, -0.09, 0), mats.emissiveAmber);
  }

  solid.flush(g, `sanc_${id}_solid`, disposables, true);
  glow.flush(g, `sanc_${id}_glow`, disposables, false);
  return g;
}

/**
 * Builds standalone modular kit showcase trays so users can also browse & inspect
 * every attachment side-by-side inside the Library drawer.
 */
export function buildFirearmAttachmentKitDisplay(
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const root = new THREE.Group();
  root.name = 'firearm_attachment_kit_display';
  const mats = createAttachmentMaterialPack(disposables);
  const trayBatch = new WeaponMeshBatcher();

  trayBatch.add(placed(cBox(0.94, 0.026, 0.56, 0.005), 0, 0.013, 0), mats.bodyDark);
  trayBatch.add(placed(cBox(0.952, 0.005, 0.572, 0.0014), 0, 0.026, 0), mats.accentGold);
  trayBatch.add(placed(new THREE.BoxGeometry(0.9, 0.004, 0.52), 0, 0.028, 0), mats.boreBlack);
  trayBatch.flush(root, 'armory_kit_tray', disposables, true);

  const opticIds: OpticAttachmentId[] = ['iron_sights', 'reflex_red_dot', 'acog_4x', 'thermal_10x'];
  opticIds.forEach((id, idx) => {
    const o = buildOpticAttachment(id, mats, disposables);
    o.position.set(-0.32 + idx * 0.21, 0.03, -0.15);
    root.add(o);
  });

  const sup = buildMuzzleAttachment('tactical_suppressor', mats, disposables);
  sup.rotation.y = Math.PI * 0.5;
  sup.position.set(-0.36, 0.056, 0.03);
  root.add(sup);

  const fh = buildMuzzleAttachment('flash_hider', mats, disposables);
  fh.rotation.y = Math.PI * 0.5;
  fh.position.set(-0.08, 0.056, 0.03);
  root.add(fh);

  const laser = buildUnderbarrelAttachment('target_laser', mats, disposables);
  laser.rotation.y = Math.PI * 0.5;
  laser.position.set(-0.32, 0.072, 0.16);
  root.add(laser);

  const grip = buildUnderbarrelAttachment('vertical_foregrip', mats, disposables);
  grip.position.set(0.06, 0.148, 0.16);
  root.add(grip);

  const emp = buildUnderbarrelAttachment('emp_launcher_40mm', mats, disposables);
  emp.rotation.y = Math.PI * 0.5;
  emp.position.set(0.24, 0.095, 0.16);
  root.add(emp);

  return root;
}

export function buildSanctuaryAttachmentKitDisplay(
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const root = new THREE.Group();
  root.name = 'sanctuary_attachment_kit_display';
  const mats = createAttachmentMaterialPack(disposables);
  const trayBatch = new WeaponMeshBatcher();

  trayBatch.add(placed(cBox(0.76, 0.028, 0.38, 0.005), 0, 0.014, 0), mats.bodyDark);
  trayBatch.add(placed(cBox(0.772, 0.005, 0.392, 0.0014), 0, 0.028, 0), mats.accentGold);
  trayBatch.add(placed(new THREE.BoxGeometry(0.72, 0.004, 0.34), 0, 0.03, 0), mats.boreBlack);
  trayBatch.flush(root, 'sanctuary_kit_tray', disposables, true);

  const ast = buildSanctuaryAttachment('holo_astrolabe', mats, disposables);
  ast.position.set(-0.26, 0.1, 0);
  root.add(ast);

  const amp = buildSanctuaryAttachment('mana_amplifier', mats, disposables);
  amp.position.set(-0.08, 0.082, 0);
  root.add(amp);

  const cryo = buildSanctuaryAttachment('cryo_bayonet', mats, disposables);
  cryo.rotation.y = Math.PI * 0.5;
  cryo.position.set(0.08, 0.072, -0.04);
  root.add(cryo);

  const lan = buildSanctuaryAttachment('hearth_lantern', mats, disposables);
  lan.position.set(0.26, 0.185, 0);
  root.add(lan);

  return root;
}
