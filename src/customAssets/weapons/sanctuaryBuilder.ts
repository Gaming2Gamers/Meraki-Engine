import * as THREE from 'three';
import {
  buildSanctuaryAttachment,
  createAttachmentMaterialPack,
} from './weaponAttachments';
import { SanctuaryAttachmentId, WeaponId } from './weaponMath';
import {
  WeaponMeshBatcher,
  addWeaponArmoryStand,
  createWeaponPbrTextureSet,
  ensureWeaponNormals,
  extrudeSideProfile,
} from './weaponTextures';
import {
  WeaponSkinId,
  createWeaponSkinTextureSet,
  getWeaponSkinSpec,
} from './weaponSkins';
import type { BuildWeaponResult } from './firearmBuilder';

export interface BuildSanctuaryOptions {
  weaponId: WeaponId;
  seed: number;
  baseColorHex: string;
  accentColorHex: string;
  equippedAttachments: SanctuaryAttachmentId[];
}

export interface BuildSanctuaryResult extends BuildWeaponResult {
  syncSanctuaryAttachments: (equipped: SanctuaryAttachmentId[]) => void;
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

export function buildProceduralSanctuaryWeapon(
  opts: BuildSanctuaryOptions,
): BuildSanctuaryResult {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  root.name = `weapon_${opts.weaponId}`;

  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'sanctuary_body_pivot';
  root.add(bodyPivot);

  const primaryTier = new THREE.Group();
  primaryTier.name = 'tier_primary';
  const secondaryTier = new THREE.Group();
  secondaryTier.name = 'tier_secondary_saya_cover';
  const coreTier = new THREE.Group();
  coreTier.name = 'tier_astral_core';
  const attTier = new THREE.Group();
  attTier.name = 'tier_sanctuary_attachments';
  bodyPivot.add(primaryTier, secondaryTier, coreTier, attTier);

  const attMats = createAttachmentMaterialPack(disposables);
  const kintsugiPbr = createWeaponPbrTextureSet('kintsugi_obsidian', opts.baseColorHex, opts.seed, disposables);
  const steelPbr = createWeaponPbrTextureSet('forged_steel', '#cbd5e1', opts.seed + 13, disposables);
  const parchmentPbr = createWeaponPbrTextureSet('astral_parchment', '#f2e8d2', opts.seed + 29, disposables);
  const wrapPbr = createWeaponPbrTextureSet('polymer_fde', '#2a1f36', opts.seed + 41, disposables);

  const obsidianMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: kintsugiPbr.map,
    bumpMap: kintsugiPbr.bumpMap,
    bumpScale: 0.003,
    roughnessMap: kintsugiPbr.roughnessMap,
    roughness: 0.34,
    metalness: 0.24,
    clearcoat: 0.88,
    clearcoatRoughness: 0.14,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.accentColorHex),
    roughness: 0.22,
    metalness: 0.94,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: steelPbr.map,
    bumpMap: steelPbr.bumpMap,
    bumpScale: 0.0018,
    roughnessMap: steelPbr.roughnessMap,
    roughness: 0.24,
    metalness: 0.95,
  });
  const wrapMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: wrapPbr.map,
    bumpMap: wrapPbr.bumpMap,
    bumpScale: 0.004,
    roughnessMap: wrapPbr.roughnessMap,
    roughness: 0.88,
    metalness: 0.05,
  });
  const silkCrimsonMat = new THREE.MeshStandardMaterial({
    color: 0x8b1e2d,
    roughness: 0.65,
    metalness: 0.08,
  });
  const astralCyanMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 2.35,
    roughness: 0.12,
  });
  const parchmentMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: parchmentPbr.map,
    bumpMap: parchmentPbr.bumpMap,
    bumpScale: 0.0015,
    roughness: 0.78,
    metalness: 0.02,
  });
  const gildedEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xdfb152,
    roughness: 0.28,
    metalness: 0.86,
  });
  disposables.push(
    obsidianMat,
    goldMat,
    steelMat,
    wrapMat,
    silkCrimsonMat,
    astralCyanMat,
    parchmentMat,
    gildedEdgeMat,
  );

  const addAnim = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    name: string,
    cast = true,
  ): THREE.Mesh => {
    ensureWeaponNormals(geo);
    disposables.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  let astroOuter: THREE.Object3D | null = null;
  let astroInner: THREE.Object3D | null = null;
  let starCrystal: THREE.Object3D | null = null;
  let frontCoverPivot: THREE.Group | null = null;
  let sayaGroup: THREE.Group | null = null;
  let sigilRing: THREE.Object3D | null = null;
  let sigilInnerRing: THREE.Object3D | null = null;

  let attPositions: Partial<Record<SanctuaryAttachmentId, [number, number, number]>> = {};

  if (opts.weaponId === 'wpn_astral_kintsugi_staff') {
    // Horizontal rack-mounted Arcane Kintsugi Staff (~1.42m long) so crescent, astrolabe & crystal frame 100% uncropped!
    const Y = 0.24;
    const shaftB = new WeaponMeshBatcher();
    const crescentB = new WeaponMeshBatcher();
    const glowB = new WeaponMeshBatcher();

    // Gently curved obsidian-and-gold shaft + pointed brass ferrule finial
    const shaftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, Y, -0.66),
      new THREE.Vector3(0, Y + 0.016, -0.26),
      new THREE.Vector3(0, Y - 0.014, 0.14),
      new THREE.Vector3(0, Y, 0.45),
    ]);
    shaftB.add(new THREE.TubeGeometry(shaftCurve, 34, 0.02, 16, false), obsidianMat);
    shaftB.add(placed(new THREE.ConeGeometry(0.024, 0.072, 16), 0, Y, -0.69, -Math.PI * 0.5), goldMat);

    // Braided leather-and-gold grip wrap rings at mid-shaft
    for (let i = 0; i < 12; i++) {
      const t = 0.34 + i * 0.022;
      const p = shaftCurve.getPoint(t);
      shaftB.add(
        placed(new THREE.TorusGeometry(0.0225, 0.0038, 6, 18), p.x, p.y, p.z, 0, i % 2 === 0 ? 0.14 : -0.14),
        i % 3 === 0 ? goldMat : wrapMat,
      );
    }

    // Ornate engraved kintsugi repair collars with subtle astral rune dots
    for (const t of [0.16, 0.64, 0.94]) {
      const p = shaftCurve.getPoint(t);
      shaftB.add(placed(new THREE.TorusGeometry(0.0265, 0.0058, 8, 20), p.x, p.y, p.z), goldMat);
      shaftB.add(placed(new THREE.TorusGeometry(0.023, 0.0028, 6, 18), p.x, p.y, p.z + 0.024), gildedEdgeMat);
      glowB.add(placed(new THREE.SphereGeometry(0.0045, 8, 8), p.x, p.y + 0.027, p.z), astralCyanMat);
      glowB.add(placed(new THREE.SphereGeometry(0.0045, 8, 8), p.x, p.y - 0.027, p.z), astralCyanMat);
    }
    shaftB.flush(primaryTier, 'staff_shaft', disposables, true);
    glowB.flush(primaryTier, 'staff_shaft_glow', disposables, false);

    // Separate detachable Crescent Cradle + faceted gold filigree cage (`secondaryTier` for clean exploded view!)
    // Use one shared Matrix4 so the obsidian arc, gold filigree rim, and 5 diamond beads are 100% coplanar with zero floating!
    crescentB.add(placed(new THREE.CylinderGeometry(0.036, 0.022, 0.068, 16), 0, Y, 0.455, Math.PI * 0.5), goldMat);
    const crescentMat4 = new THREE.Matrix4()
      .makeTranslation(0, Y, 0.59)
      .multiply(new THREE.Matrix4().makeRotationX(Math.PI * 0.5))
      .multiply(new THREE.Matrix4().makeRotationZ(Math.PI * 0.8));
    const mainArc = new THREE.TorusGeometry(0.125, 0.0155, 14, 34, Math.PI * 1.4);
    mainArc.applyMatrix4(crescentMat4);
    crescentB.add(mainArc, obsidianMat);

    const filigreeArc = new THREE.TorusGeometry(0.136, 0.0048, 8, 34, Math.PI * 1.32);
    filigreeArc.rotateZ(0.04);
    filigreeArc.applyMatrix4(crescentMat4);
    crescentB.add(filigreeArc, goldMat);

    for (let i = 0; i < 5; i++) {
      const a = 0.1 + (i / 4) * (Math.PI * 1.2);
      const bead = new THREE.OctahedronGeometry(0.0085, 0);
      bead.translate(Math.cos(a) * 0.141, Math.sin(a) * 0.141, 0);
      bead.applyMatrix4(crescentMat4);
      crescentB.add(bead, goldMat);
    }
    crescentB.flush(secondaryTier, 'staff_crescent_cradle', disposables, true);

    // Nested Rotating Brass Astrolabe Gimbal Rings + Levitating Astral Crystal
    astroOuter = addAnim(coreTier, new THREE.TorusGeometry(0.098, 0.0056, 10, 32), goldMat, 'staff_astrolabe_outer');
    astroOuter.position.set(0, Y, 0.6);
    astroInner = addAnim(coreTier, new THREE.TorusGeometry(0.068, 0.0045, 10, 26), goldMat, 'staff_astrolabe_inner');
    astroInner.position.set(0, Y, 0.6);
    starCrystal = addAnim(coreTier, new THREE.OctahedronGeometry(0.042, 0), astralCyanMat, 'staff_star_crystal', false);
    starCrystal.scale.set(0.74, 1.48, 0.74);
    starCrystal.position.set(0, Y, 0.6);

    addWeaponArmoryStand(root, -0.34, 0.34, Y - 0.022, Y - 0.022, 0.15, disposables);

    attPositions = {
      holo_astrolabe: [0, Y + 0.092, 0.6],
      mana_amplifier: [0, Y, 0.45],
      cryo_bayonet: [0, Y + 0.02, 0.74],
      hearth_lantern: [0, Y - 0.022, 0.24],
    };
  } else if (opts.weaponId === 'wpn_kintsugi_odachi') {
    // Masterwork sweeping curved Kintsugi Odachi & companion lacquered Saya scabbard
    const Y = 0.24;
    const primaryB = new WeaponMeshBatcher();
    const sayaB = new WeaponMeshBatcher();

    // True shinogi-zukuri tapered curved forged Odachi blade with visible ridge spine & kissaki tip
    const bladeGeo = extrudeSideProfile(
      [
        [-0.08, Y - 0.011],
        [0.42, Y - 0.004],
        [0.86, Y + 0.041],
        [0.93, Y + 0.069],
        [0.82, Y + 0.069],
        [0.42, Y + 0.023],
        [-0.08, Y + 0.017],
      ],
      0.0085,
      0.0022,
      2,
    );
    primaryB.add(bladeGeo, steelMat);
    // Visible raised shinogi fuller ridge along blade spine
    const ridgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, Y + 0.011, -0.05),
      new THREE.Vector3(0, Y + 0.018, 0.42),
      new THREE.Vector3(0, Y + 0.058, 0.85),
    ]);
    primaryB.add(new THREE.TubeGeometry(ridgeCurve, 22, 0.0022, 6, false), steelMat);
    // Organic branching molten-gold kintsugi repair seam across blade
    const kintCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, Y + 0.01, 0.06),
      new THREE.Vector3(0, Y + 0.008, 0.24),
      new THREE.Vector3(0, Y + 0.02, 0.42),
      new THREE.Vector3(0, Y + 0.032, 0.61),
    ]);
    primaryB.add(new THREE.TubeGeometry(kintCurve, 18, 0.0046, 6, false), goldMat);

    // Machined brass Habaki blade collar snugly clamping base of blade against tsuba
    primaryB.add(placed(new THREE.BoxGeometry(0.014, 0.032, 0.034), 0, Y + 0.003, -0.062), goldMat);
    primaryB.add(placed(new THREE.BoxGeometry(0.017, 0.036, 0.006), 0, Y + 0.003, -0.076), gildedEdgeMat);

    // Ornate circular Tsuba handguard with true inner square tang hole + twin crescent decorative cutouts
    const tsubaShape = new THREE.Shape();
    tsubaShape.absarc(0, 0, 0.054, 0, Math.PI * 2, false);
    const tangHole = new THREE.Path();
    tangHole.moveTo(-0.009, -0.016);
    tangHole.lineTo(0.009, -0.016);
    tangHole.lineTo(0.009, 0.016);
    tangHole.lineTo(-0.009, 0.016);
    tangHole.closePath();
    tsubaShape.holes.push(tangHole);
    for (const sx of [-1, 1]) {
      const dec = new THREE.Path();
      dec.absarc(sx * 0.027, 0, 0.0095, 0, Math.PI * 2, true);
      tsubaShape.holes.push(dec);
    }
    const tsubaGeo = new THREE.ExtrudeGeometry(tsubaShape, {
      depth: 0.009,
      bevelEnabled: true,
      bevelThickness: 0.0022,
      bevelSize: 0.002,
      bevelSegments: 2,
    });
    tsubaGeo.translate(0, 0, -0.0045);
    primaryB.add(placed(tsubaGeo, 0, Y + 0.003, -0.084), goldMat);
    primaryB.add(placed(new THREE.TorusGeometry(0.054, 0.0036, 8, 28), 0, Y + 0.003, -0.084), obsidianMat);

    // Long two-handed wrapped Tsuka grip with diamond tsuka-ito criss-cross bands + gold menuki charms
    const tsukaCore = new THREE.CylinderGeometry(0.0155, 0.0175, 0.34, 16);
    tsukaCore.scale(0.75, 1, 1.15);
    primaryB.add(placed(tsukaCore, 0, Y + 0.002, -0.258, Math.PI * 0.5), wrapMat);
    for (let i = 0; i < 11; i++) {
      const gz = -0.108 - i * 0.029;
      primaryB.add(
        placed(new THREE.TorusGeometry(0.0165, 0.0032, 6, 14), 0, Y + 0.002, gz, 0.28, 0, 0),
        obsidianMat,
      );
      primaryB.add(
        placed(new THREE.TorusGeometry(0.0165, 0.0032, 6, 14), 0, Y + 0.002, gz, -0.28, 0, 0),
        obsidianMat,
      );
    }
    // Twin gold Menuki grip ornaments + fuchi/kashira collars
    primaryB.add(placed(new THREE.SphereGeometry(0.0068, 8, 8), 0.0135, Y + 0.004, -0.205), goldMat);
    primaryB.add(placed(new THREE.SphereGeometry(0.0068, 8, 8), -0.0135, Y + 0.004, -0.31), goldMat);
    primaryB.add(placed(new THREE.CylinderGeometry(0.02, 0.017, 0.024, 16), 0, Y + 0.002, -0.432, Math.PI * 0.5), goldMat);
    primaryB.flush(primaryTier, 'odachi_primary', disposables, true);

    // Companion glossy obsidian-and-gold lacquered Saya scabbard + kurikata knob + sageo silk cord!
    sayaGroup = new THREE.Group();
    sayaGroup.name = 'odachi_saya_scabbard';
    const sayaGeo = extrudeSideProfile(
      [
        [-0.075, Y - 0.095],
        [0.44, Y - 0.088],
        [0.91, Y - 0.036],
        [0.91, Y - 0.004],
        [0.44, Y - 0.05],
        [-0.075, Y - 0.056],
      ],
      0.026,
      0.0045,
      2,
    );
    sayaB.add(sayaGeo, obsidianMat);
    sayaB.add(placed(new THREE.BoxGeometry(0.031, 0.045, 0.044), 0, Y - 0.076, -0.068), goldMat);
    sayaB.add(placed(new THREE.BoxGeometry(0.029, 0.04, 0.046), 0, Y - 0.02, 0.892), goldMat);
    // Kurikata cord knob + braided crimson-gold sageo wrap loop
    sayaB.add(placed(new THREE.BoxGeometry(0.018, 0.016, 0.028), 0.018, Y - 0.072, 0.085), goldMat);
    for (let i = 0; i < 4; i++) {
      sayaB.add(placed(new THREE.TorusGeometry(0.021, 0.0042, 6, 16), 0, Y - 0.071, 0.068 + i * 0.011), silkCrimsonMat);
    }
    sayaB.flush(sayaGroup, 'odachi_saya', disposables, true);
    secondaryTier.add(sayaGroup);

    // Traditional horizontal sword stand grounded at y = 0
    addWeaponArmoryStand(root, -0.06, 0.48, Y - 0.1, Y - 0.09, 0.14, disposables);

    attPositions = {
      holo_astrolabe: [0, Y + 0.08, -0.08],
      mana_amplifier: [0, Y + 0.005, -0.06],
      cryo_bayonet: [0, Y + 0.032, 0.58],
      hearth_lantern: [0, Y - 0.03, -0.43],
    };
  } else {
    // wpn_astral_codex_grimoire — Floating gilded arcane spellbook with embossed brass brackets & silk bookmark!
    const baseB = new WeaponMeshBatcher();
    baseB.add(placed(new THREE.CylinderGeometry(0.16, 0.192, 0.034, 28), 0, 0.017, 0), obsidianMat);
    baseB.add(placed(new THREE.TorusGeometry(0.175, 0.0068, 8, 32), 0, 0.034, 0, Math.PI * 0.5), goldMat);
    baseB.add(placed(new THREE.TorusGeometry(0.132, 0.0038, 6, 28), 0, 0.035, 0, Math.PI * 0.5), gildedEdgeMat);
    baseB.flush(root, 'grimoire_pedestal', disposables, true);

    const bookGroup = new THREE.Group();
    bookGroup.name = 'codex_book_float';
    bookGroup.position.set(0, 0.28, 0);
    bookGroup.rotation.x = -0.32;
    coreTier.add(bookGroup);

    const backB = new WeaponMeshBatcher();
    // Back gilded obsidian cover + 4 embossed brass corner brackets + double clasp bases
    backB.add(placed(new THREE.BoxGeometry(0.284, 0.016, 0.364), 0.142, -0.02, 0), obsidianMat);
    for (const cz of [-0.17, 0.17]) {
      backB.add(placed(new THREE.BoxGeometry(0.056, 0.022, 0.044), 0.26, -0.02, cz), goldMat);
      backB.add(placed(new THREE.BoxGeometry(0.044, 0.022, 0.056), 0.032, -0.02, cz), goldMat);
    }
    // Raised cylindrical spine + 5 decorative spine cord ribs
    backB.add(placed(new THREE.CylinderGeometry(0.028, 0.028, 0.372, 18), 0, 0, 0, Math.PI * 0.5), obsidianMat);
    for (let i = 0; i < 5; i++) {
      backB.add(placed(new THREE.TorusGeometry(0.03, 0.0045, 8, 18), 0, 0, -0.14 + i * 0.07), goldMat);
    }
    // Illuminated parchment page block (right leaf stack) + fanned gold gilded edges
    backB.add(placed(new THREE.BoxGeometry(0.246, 0.032, 0.33), 0.132, 0.002, 0), parchmentMat);
    backB.add(placed(new THREE.BoxGeometry(0.006, 0.031, 0.332), 0.256, 0.002, 0), gildedEdgeMat);
    backB.add(placed(new THREE.BoxGeometry(0.244, 0.031, 0.006), 0.132, 0.002, 0.166), gildedEdgeMat);
    backB.add(placed(new THREE.BoxGeometry(0.244, 0.031, 0.006), 0.132, 0.002, -0.166), gildedEdgeMat);
    // Double clasp strap lugs along right fore-edge
    for (const cz of [-0.085, 0.085]) {
      backB.add(placed(new THREE.BoxGeometry(0.028, 0.026, 0.026), 0.278, -0.004, cz), silkCrimsonMat);
      backB.add(placed(new THREE.BoxGeometry(0.012, 0.03, 0.03), 0.288, -0.004, cz), goldMat);
    }
    // Hanging crimson-gold silk ribbon bookmark emerging gracefully below bottom page edge
    backB.add(placed(new THREE.BoxGeometry(0.02, 0.003, 0.105), 0.14, 0.006, 0.215, 0.34, 0, 0), silkCrimsonMat);
    backB.add(placed(new THREE.BoxGeometry(0.022, 0.004, 0.012), 0.14, -0.012, 0.262, 0.34, 0, 0), goldMat);
    backB.flush(bookGroup, 'codex_back', disposables, true);

    // Hinged Front Cover Pivot (opens wide smoothly when toggled!)
    frontCoverPivot = new THREE.Group();
    frontCoverPivot.name = 'codex_front_cover_pivot';
    frontCoverPivot.position.set(0, 0.02, 0);
    const frontB = new WeaponMeshBatcher();
    frontB.add(placed(new THREE.BoxGeometry(0.284, 0.016, 0.364), 0.142, 0.008, 0), obsidianMat);
    // 4 embossed brass corner brackets on front cover
    for (const cz of [-0.17, 0.17]) {
      frontB.add(placed(new THREE.BoxGeometry(0.056, 0.022, 0.044), 0.26, 0.009, cz), goldMat);
      frontB.add(placed(new THREE.BoxGeometry(0.044, 0.022, 0.056), 0.032, 0.009, cz), goldMat);
    }
    // Embossed brass cover astrolabe emblem & filigree border
    frontB.add(placed(new THREE.TorusGeometry(0.072, 0.0068, 8, 28), 0.142, 0.019, 0, Math.PI * 0.5), goldMat);
    frontB.add(placed(new THREE.TorusGeometry(0.046, 0.0042, 8, 24), 0.142, 0.019, 0, Math.PI * 0.5), gildedEdgeMat);
    frontB.add(placed(new THREE.OctahedronGeometry(0.016, 0), 0.142, 0.02, 0), astralCyanMat);
    // Left parchment leaf stack + gilded edges
    frontB.add(placed(new THREE.BoxGeometry(0.24, 0.02, 0.325), 0.13, -0.008, 0), parchmentMat);
    frontB.add(placed(new THREE.BoxGeometry(0.006, 0.019, 0.327), 0.251, -0.008, 0), gildedEdgeMat);
    frontB.flush(frontCoverPivot, 'codex_front', disposables, true);
    bookGroup.add(frontCoverPivot);

    // Levitating nested concentric Holographic Astral Sigil Rings above open pages
    sigilRing = addAnim(coreTier, new THREE.TorusGeometry(0.18, 0.0052, 8, 38), astralCyanMat, 'codex_astral_sigil_ring', false);
    sigilRing.position.set(0, 0.44, 0.02);
    sigilRing.rotation.x = Math.PI * 0.38;
    sigilInnerRing = addAnim(coreTier, new THREE.TorusGeometry(0.125, 0.0034, 8, 32), goldMat, 'codex_astral_sigil_inner', false);
    sigilInnerRing.position.set(0, 0.44, 0.02);
    sigilInnerRing.rotation.x = Math.PI * 0.38;
    starCrystal = addAnim(coreTier, new THREE.OctahedronGeometry(0.036, 0), astralCyanMat, 'codex_sigil_crystal', false);
    starCrystal.position.set(0, 0.44, 0.02);

    attPositions = {
      holo_astrolabe: [0, 0.52, 0.02],
      mana_amplifier: [0, 0.36, 0.14],
      cryo_bayonet: [0.22, 0.28, 0.02],
      hearth_lantern: [-0.24, 0.34, 0.0],
    };
  }

  // Build / Refresh Live Swappable Sanctuary Attachments
  let curAtts: THREE.Group[] = [];
  const syncSanctuaryAttachments = (equipped: SanctuaryAttachmentId[]) => {
    curAtts.forEach((g) => attTier.remove(g));
    curAtts = [];
    for (const id of equipped) {
      const pos = attPositions[id];
      if (!pos) continue;
      const g = buildSanctuaryAttachment(id, attMats, disposables);
      g.position.set(...pos);
      if (id === 'holo_astrolabe' && opts.weaponId === 'wpn_astral_kintsugi_staff') {
        g.scale.setScalar(1.35);
      }
      attTier.add(g);
      curAtts.push(g);
    }
  };
  syncSanctuaryAttachments(opts.equippedAttachments);

  const applyExplode = (explodeM: number) => {
    const e = Math.min(explodeM, 0.35);
    if (opts.weaponId === 'wpn_kintsugi_odachi') {
      primaryTier.position.set(0, e * 0.34, -e * 0.25);
      secondaryTier.position.set(0, -e * 0.1, e * 0.5);
      attTier.position.set(0, e * 0.65, 0);
    } else if (opts.weaponId === 'wpn_astral_kintsugi_staff') {
      primaryTier.position.set(0, e * 0.12, -e * 0.25);
      secondaryTier.position.set(0, e * 0.28, e * 0.3);
      coreTier.position.set(0, e * 0.52, e * 0.52);
      attTier.position.set(0, e * 0.72, 0);
    } else {
      coreTier.position.set(0, e * 0.32, 0);
      if (frontCoverPivot) frontCoverPivot.position.y = 0.02 + e * 0.22;
      if (sigilRing) sigilRing.position.y = 0.44 + e * 0.36;
      if (sigilInnerRing) sigilInnerRing.position.y = 0.44 + e * 0.48;
      if (starCrystal) starCrystal.position.y = 0.44 + e * 0.62;
      attTier.position.set(0, e * 0.55, 0);
    }
  };

  let drawLerp = 0;
  let coverAngle = 2.65;
  const updateVisualState = (
    dt: number,
    elapsed: number,
    recoil01: number,
    _muzzleFlash01: number,
    featureOpen: boolean,
  ) => {
    const safeDt = Math.max(dt, 0.016);
    if (astroOuter) {
      astroOuter.rotation.x += safeDt * 0.65;
      astroOuter.rotation.y += safeDt * 0.9;
    }
    if (astroInner) {
      astroInner.rotation.y -= safeDt * 1.4;
      astroInner.rotation.z += safeDt * 0.55;
    }
    if (starCrystal) {
      starCrystal.rotation.y += safeDt * 1.6;
      starCrystal.scale.setScalar(0.95 + Math.sin(elapsed * 4) * 0.08 + recoil01 * 0.25);
    }
    if (sigilRing) {
      sigilRing.rotation.z += safeDt * 0.85;
      sigilRing.visible = featureOpen;
    }
    if (sigilInnerRing) {
      sigilInnerRing.rotation.z -= safeDt * 1.25;
      sigilInnerRing.visible = featureOpen;
    }
    if (starCrystal && opts.weaponId === 'wpn_astral_codex_grimoire') {
      starCrystal.visible = featureOpen;
    }
    if (frontCoverPivot) {
      const targetAngle = featureOpen ? Math.PI * 0.86 : 0.0;
      coverAngle = THREE.MathUtils.damp(coverAngle, targetAngle, 7, safeDt);
      frontCoverPivot.rotation.z = coverAngle;
    }
    if (sayaGroup) {
      const targetDraw = featureOpen ? 0.42 : 0.0;
      drawLerp = THREE.MathUtils.damp(drawLerp, targetDraw, 7, safeDt);
      sayaGroup.position.z = drawLerp;
    }
  };

  let activeSkinTextures: { map: THREE.Texture; bumpMap: THREE.Texture; roughnessMap: THREE.Texture } | null = null;
  const baseRoughness = obsidianMat.roughness;
  const baseMetalness = obsidianMat.metalness;
  const baseClearcoat = obsidianMat.clearcoat;
  const baseClearcoatRoughness = obsidianMat.clearcoatRoughness;
  const baseBumpScale = obsidianMat.bumpScale;
  const baseGoldColor = goldMat.color.clone();

  const applySkin = (skinId: WeaponSkinId, wear01: number, patternSeed: number) => {
    if (activeSkinTextures) {
      activeSkinTextures.map.dispose();
      activeSkinTextures.bumpMap.dispose();
      activeSkinTextures.roughnessMap.dispose();
      activeSkinTextures = null;
    }
    const clampedWear = Math.max(0, Math.min(1, wear01));
    if (skinId === 'factory_default' && clampedWear < 0.01) {
      obsidianMat.map = kintsugiPbr.map;
      obsidianMat.bumpMap = kintsugiPbr.bumpMap;
      obsidianMat.roughnessMap = kintsugiPbr.roughnessMap;
      obsidianMat.roughness = baseRoughness;
      obsidianMat.metalness = baseMetalness;
      obsidianMat.clearcoat = baseClearcoat;
      obsidianMat.clearcoatRoughness = baseClearcoatRoughness;
      obsidianMat.bumpScale = baseBumpScale;
      goldMat.color.copy(baseGoldColor);
      obsidianMat.needsUpdate = true;
      return;
    }
    const spec = getWeaponSkinSpec(skinId);
    const texSet = createWeaponSkinTextureSet(skinId, clampedWear, patternSeed, opts.baseColorHex);
    activeSkinTextures = texSet;
    obsidianMat.map = texSet.map;
    obsidianMat.bumpMap = texSet.bumpMap;
    obsidianMat.roughnessMap = texSet.roughnessMap;
    obsidianMat.roughness = Math.min(0.95, spec.roughness + clampedWear * 0.14);
    obsidianMat.metalness = spec.isBareMetal
      ? Math.max(0.58, spec.metalness - clampedWear * 0.22)
      : Math.min(0.75, spec.metalness + clampedWear * 0.24);
    obsidianMat.clearcoat = Math.max(0, spec.clearcoat * (1 - clampedWear * 0.55));
    obsidianMat.clearcoatRoughness = Math.min(0.85, spec.clearcoatRoughness + clampedWear * 0.25);
    obsidianMat.bumpScale = spec.bumpScale + clampedWear * 0.0022;
    if (skinId !== 'factory_default') {
      goldMat.color.set(spec.accentHex);
    } else {
      goldMat.color.copy(baseGoldColor);
    }
    obsidianMat.needsUpdate = true;
  };
  disposables.push({
    dispose: () => {
      if (activeSkinTextures) {
        activeSkinTextures.map.dispose();
        activeSkinTextures.bumpMap.dispose();
        activeSkinTextures.roughnessMap.dispose();
        activeSkinTextures = null;
      }
    },
  });

  return {
    root,
    disposables,
    applyExplode,
    updateAttachments: (_o, _m, _u, _a) => {
      // Firearm slot no-op
    },
    syncSanctuaryAttachments,
    updateVisualState,
    applySkin,
    muzzleWorldHint: [0, 0.5, 0.5],
  };
}
