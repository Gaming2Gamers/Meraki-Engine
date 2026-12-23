import * as THREE from 'three';
import {
  buildMuzzleAttachment,
  buildOpticAttachment,
  buildUnderbarrelAttachment,
  createAttachmentMaterialPack,
} from './weaponAttachments';
import {
  MunitionId,
  MuzzleAttachmentId,
  OpticAttachmentId,
  UnderbarrelAttachmentId,
  WeaponId,
  getMunitionSpec,
} from './weaponMath';
import {
  WeaponMeshBatcher,
  addCrownedBarrel,
  addTriggerAssembly,
  addWeaponArmoryStand,
  createWeaponPbrTextureSet,
  ensureWeaponNormals,
  extrudeSideProfile,
  extrudeSideProfileWithHoles,
} from './weaponTextures';
import {
  WeaponSkinId,
  createWeaponSkinTextureSet,
  getWeaponSkinSpec,
} from './weaponSkins';
import { createChamferedBoxGeometry } from '../../utils/chamferGeometry';

const cBox = (w: number, h: number, d: number, bevel?: number, segs = 1) =>
  createChamferedBoxGeometry(w, h, d, bevel, segs);

export interface BuildWeaponResult {
  root: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
  applyExplode: (explodeM: number) => void;
  updateAttachments: (
    opticId: OpticAttachmentId,
    muzzleId: MuzzleAttachmentId,
    underbarrelId: UnderbarrelAttachmentId,
    munitionId: MunitionId,
  ) => void;
  updateVisualState: (
    dt: number,
    elapsed: number,
    recoil01: number,
    muzzleFlash01: number,
    featureOpen: boolean,
    zatEscalation: 0 | 1 | 2 | 3,
    magInserted?: boolean,
    reloadAnimTimer?: number,
    ammoRatio?: number,
    boltRackTimer?: number,
    shellEjectSeq?: number,
    chambered?: boolean,
    highlightedTier?: string | null,
  ) => void;
  applySkin?: (skinId: WeaponSkinId, wear01: number, patternSeed: number) => void;
  muzzleWorldHint: [number, number, number];
}

export interface BuildFirearmOptions {
  weaponId: WeaponId;
  seed: number;
  baseColorHex: string;
  accentColorHex: string;
  opticId: OpticAttachmentId;
  muzzleId: MuzzleAttachmentId;
  underbarrelId: UnderbarrelAttachmentId;
  munitionId: MunitionId;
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

export function buildProceduralFirearm(opts: BuildFirearmOptions): BuildWeaponResult {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  root.name = `weapon_${opts.weaponId}`;

  const gunRoot = new THREE.Group();
  gunRoot.name = 'weapon_body_pivot';
  root.add(gunRoot);

  const upperTier = new THREE.Group();
  upperTier.name = 'tier_upper_receiver';
  const lowerTier = new THREE.Group();
  lowerTier.name = 'tier_lower_receiver';
  const barrelTier = new THREE.Group();
  barrelTier.name = 'tier_barrel';
  const magTier = new THREE.Group();
  magTier.name = 'tier_magazine';
  const stockTier = new THREE.Group();
  stockTier.name = 'tier_stock';
  const attTier = new THREE.Group();
  attTier.name = 'tier_attachments';
  gunRoot.add(lowerTier, upperTier, barrelTier, magTier, stockTier, attTier);

  // Per-tier geometry batchers for ultra-low draw calls + AAA mechanical detail
  const upperB = new WeaponMeshBatcher();
  const lowerB = new WeaponMeshBatcher();
  const barrelB = new WeaponMeshBatcher();
  const magB = new WeaponMeshBatcher();
  const stockB = new WeaponMeshBatcher();
  const upperGlow = new WeaponMeshBatcher();
  const barrelGlow = new WeaponMeshBatcher();
  const magGlow = new WeaponMeshBatcher();

  const attMats = createAttachmentMaterialPack(disposables);
  const munition = getMunitionSpec(opts.munitionId);

  const isPolymerPrimary =
    opts.weaponId === 'wpn_scar_tactical' || opts.weaponId === 'wpn_fn_p90_sg1';
  const isBronzePrimary =
    opts.weaponId === 'wpn_matok_staff' ||
    opts.weaponId === 'wpn_zatniktel' ||
    opts.weaponId === 'wpn_particle_magnum';

  const bodyPbr = createWeaponPbrTextureSet(
    isPolymerPrimary ? 'polymer_fde' : isBronzePrimary ? 'goauld_bronze' : 'gunmetal',
    opts.baseColorHex,
    opts.seed,
    disposables,
  );
  const woodPbr = createWeaponPbrTextureSet('bakelite_wood', '#7a3f1e', opts.seed + 19, disposables);
  const steelPbr = createWeaponPbrTextureSet('gunmetal', '#5d6776', opts.seed + 31, disposables);
  const polyPbr = createWeaponPbrTextureSet('polymer_fde', '#1d222b', opts.seed + 47, disposables);

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: bodyPbr.map,
    bumpMap: bodyPbr.bumpMap,
    bumpScale: isPolymerPrimary ? 0.004 : 0.003,
    roughnessMap: bodyPbr.roughnessMap,
    roughness: isPolymerPrimary ? 0.78 : isBronzePrimary ? 0.42 : 0.48,
    metalness: isPolymerPrimary ? 0.14 : 0.86,
    clearcoat: isBronzePrimary ? 0.45 : 0.08,
    clearcoatRoughness: 0.25,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: steelPbr.map,
    bumpMap: steelPbr.bumpMap,
    bumpScale: 0.0022,
    roughnessMap: steelPbr.roughnessMap,
    roughness: 0.34,
    metalness: 0.9,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.accentColorHex),
    roughness: 0.28,
    metalness: 0.86,
  });
  const darkPolymerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: polyPbr.map,
    bumpMap: polyPbr.bumpMap,
    bumpScale: 0.0035,
    roughnessMap: polyPbr.roughnessMap,
    roughness: 0.82,
    metalness: 0.12,
  });
  const woodMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: woodPbr.map,
    bumpMap: woodPbr.bumpMap,
    bumpScale: 0.003,
    roughnessMap: woodPbr.roughnessMap,
    roughness: 0.56,
    metalness: 0.04,
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
  });
  const boreMat = new THREE.MeshStandardMaterial({
    color: 0x050608,
    roughness: 0.92,
    metalness: 0.1,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4aa4d,
    roughness: 0.24,
    metalness: 0.94,
  });
  const energyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(munition.emissiveHex),
    emissive: new THREE.Color(munition.emissiveHex),
    emissiveIntensity: 2.25,
    roughness: 0.16,
    metalness: 0.12,
  });
  const translucentMagMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.36,
    roughness: 0.12,
    metalness: 0.06,
    ior: 1.49,
    clearcoat: 0.8,
    depthWrite: false,
  });
  const muzzleFlashMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(munition.emissiveHex),
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(
    primaryMat,
    secondaryMat,
    accentMat,
    darkPolymerMat,
    woodMat,
    boreMat,
    brassMat,
    energyMat,
    translucentMagMat,
    muzzleFlashMat,
  );

  // Standalone animated mesh helper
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

  // Batched Picatinny rail with real machined cross-slots & beveled edges
  const addPicatinnyRail = (
    batcher: WeaponMeshBatcher,
    len: number,
    x: number,
    y: number,
    z: number,
    orientation: 'top' | 'bottom' | 'left' | 'right' = 'top',
  ) => {
    const notchCount = Math.max(4, Math.floor(len / 0.032));
    if (orientation === 'top' || orientation === 'bottom') {
      const sign = orientation === 'top' ? 1 : -1;
      batcher.add(placed(cBox(0.024, 0.0085, len, 0.0018), x, y, z), darkPolymerMat);
      for (let i = 0; i < notchCount; i++) {
        const lz = z - len * 0.46 + (i / Math.max(1, notchCount - 1)) * len * 0.92;
        batcher.add(placed(new THREE.BoxGeometry(0.0265, 0.0042, 0.011), x, y + sign * 0.0052, lz), secondaryMat);
      }
    } else {
      const sign = orientation === 'right' ? 1 : -1;
      batcher.add(placed(cBox(0.008, 0.022, len, 0.0016), x, y, z), darkPolymerMat);
      for (let i = 0; i < notchCount; i++) {
        const lz = z - len * 0.46 + (i / Math.max(1, notchCount - 1)) * len * 0.92;
        batcher.add(placed(new THREE.BoxGeometry(0.0042, 0.024, 0.011), x + sign * 0.0048, y, lz), secondaryMat);
      }
    }
  };

  const addSideRivets = (
    batcher: WeaponMeshBatcher,
    halfW: number,
    pointsYZ: Array<[number, number]>,
    mat: THREE.Material = secondaryMat,
    r = 0.0034,
  ) => {
    for (const [py, pz] of pointsYZ) {
      for (const sx of [-1, 1]) {
        batcher.add(
          placed(new THREE.CylinderGeometry(r, r, 0.004, 10), sx * (halfW + 0.001), py, pz, 0, 0, Math.PI * 0.5),
          mat,
        );
      }
    }
  };

  let opticMount: [number, number, number] | null = null;
  let muzzleMount: [number, number, number] | null = null;
  let underbarrelMount: [number, number, number] | null = null;
  let flashPos: [number, number, number] = [0, 0.25, 0.52];
  let animatedPetals: THREE.Group[] = [];
  let animatedRings: THREE.Object3D[] = [];
  let animatedCore: THREE.Mesh | null = null;
  let magRoundsInstanced: THREE.InstancedMesh | null = null;
  let magRoundsTotal = 0;
  let boltGroup: THREE.Group | null = null;
  let chamberRoundMesh: THREE.Mesh | null = null;
  let ejectionOrigin: [number, number, number] = [0.032, 0.264, -0.02];
  let bottomEject = false;
  let standCenterY = 0.24;

  // =========================================================================
  // BESPOKE HIGH-REALISM BUILDERS FOR ALL 11 FIREARMS & ENERGY/HEAVY GUNS
  // =========================================================================
  if (opts.weaponId === 'wpn_scar_tactical') {
    const Y = 0.24;
    standCenterY = Y;
    // Chamfered monolithic SCAR-L upper receiver with sloped nose & beveled shoulder
    upperB.add(
      extrudeSideProfile(
        [
          [-0.225, Y - 0.012],
          [0.245, Y - 0.012],
          [0.255, Y + 0.02],
          [0.238, Y + 0.056],
          [-0.225, Y + 0.056],
        ],
        0.052,
        0.0045,
        2,
      ),
      primaryMat,
    );
    // Top + dual side + bottom Picatinny accessory rails
    addPicatinnyRail(upperB, 0.44, 0, Y + 0.06, 0.012, 'top');
    addPicatinnyRail(upperB, 0.145, -0.029, Y + 0.022, 0.155, 'left');
    addPicatinnyRail(upperB, 0.145, 0.029, Y + 0.022, 0.155, 'right');
    addPicatinnyRail(upperB, 0.155, 0, Y - 0.015, 0.145, 'bottom');

    // Recessed ejection port, brass deflector & reciprocating steel bolt carrier group + charging handle
    upperB.add(placed(new THREE.BoxGeometry(0.008, 0.022, 0.088), 0.025, Y + 0.024, -0.025), boreMat);
    upperB.add(placed(cBox(0.01, 0.024, 0.014, 0.002), 0.029, Y + 0.022, -0.076), primaryMat);
    boltGroup = new THREE.Group();
    boltGroup.name = 'scar_bolt_carrier';
    addAnim(boltGroup, placed(cBox(0.006, 0.018, 0.072, 0.0014), 0.027, Y + 0.024, -0.025), secondaryMat, 'scar_bcg', false);
    addAnim(boltGroup, placed(new THREE.CylinderGeometry(0.0055, 0.0055, 0.036, 12), -0.036, Y + 0.028, 0.055, 0, 0, Math.PI * 0.5), secondaryMat, 'scar_ch_stem', false);
    addAnim(boltGroup, placed(new THREE.CylinderGeometry(0.0085, 0.0075, 0.016, 12), -0.052, Y + 0.028, 0.055, 0, 0, Math.PI * 0.5), darkPolymerMat, 'scar_ch_knob', false);
    upperTier.add(boltGroup);
    chamberRoundMesh = addAnim(upperTier, placed(new THREE.CylinderGeometry(0.0046, 0.0046, 0.038, 10), 0.022, Y + 0.023, -0.012, Math.PI * 0.5), brassMat, 'chambered_round', false);
    ejectionOrigin = [0.035, Y + 0.026, -0.02];
    // Handguard cooling vents (dark recessed slots on both flanks)
    for (let i = 0; i < 4; i++) {
      for (const sx of [-1, 1]) {
        upperB.add(placed(new THREE.BoxGeometry(0.005, 0.012, 0.022), sx * 0.0265, Y + 0.038, 0.11 + i * 0.032), boreMat);
      }
    }
    // Receiver cross-bolts / fasteners
    addSideRivets(upperB, 0.026, [[Y + 0.002, -0.17], [Y + 0.002, 0.06], [Y + 0.002, 0.21]], secondaryMat);

    // Lower receiver + flared magwell + selector switch + mag release
    lowerB.add(
      extrudeSideProfile(
        [
          [-0.205, Y - 0.058],
          [0.085, Y - 0.058],
          [0.092, Y - 0.01],
          [-0.205, Y - 0.01],
        ],
        0.044,
        0.0032,
        2,
      ),
      darkPolymerMat,
    );
    lowerB.add(placed(cBox(0.048, 0.018, 0.084, 0.0032), 0, Y - 0.06, 0.036), primaryMat);
    addTriggerAssembly(lowerB, darkPolymerMat, secondaryMat, -0.068, Y - 0.054);
    // Selector lever & bolt catch paddle
    for (const sx of [-1, 1]) {
      lowerB.add(placed(cBox(0.006, 0.008, 0.026, 0.0014), sx * 0.025, Y - 0.028, -0.125, -0.35, 0, 0), secondaryMat);
      lowerB.add(placed(new THREE.CylinderGeometry(0.0055, 0.0055, 0.005, 10), sx * 0.025, Y - 0.038, -0.01, 0, 0, Math.PI * 0.5), accentMat);
    }
    // Contoured ribbed pistol grip with beavertail
    lowerB.add(
      extrudeSideProfile(
        [
          [-0.148, Y - 0.048],
          [-0.106, Y - 0.048],
          [-0.132, Y - 0.162],
          [-0.178, Y - 0.156],
          [-0.158, Y - 0.072],
        ],
        0.031,
        0.0045,
        2,
      ),
      darkPolymerMat,
    );
    for (let i = 0; i < 4; i++) {
      lowerB.add(placed(new THREE.BoxGeometry(0.033, 0.007, 0.008), 0, Y - 0.082 - i * 0.019, -0.118 - i * 0.006), primaryMat);
    }
    lowerB.add(placed(cBox(0.034, 0.012, 0.044, 0.0024), 0, Y - 0.16, -0.154, 0.14, 0, 0), secondaryMat);

    // Free-floated heavy barrel + gas regulator block + folding front sight tower
    addCrownedBarrel(barrelB, secondaryMat, boreMat, 0.21, 0.26, Y + 0.022, 0.0145, 0.0118);
    barrelB.add(placed(cBox(0.028, 0.044, 0.056, 0.0038), 0, Y + 0.034, 0.275), darkPolymerMat);
    barrelB.add(placed(new THREE.CylinderGeometry(0.0085, 0.0085, 0.024, 12), 0, Y + 0.042, 0.305, Math.PI * 0.5), accentMat);
    barrelB.add(placed(cBox(0.018, 0.034, 0.022, 0.0026), 0, Y + 0.068, 0.278), secondaryMat);
    barrelB.add(placed(new THREE.BoxGeometry(0.004, 0.018, 0.004), 0, Y + 0.076, 0.278), boreMat);

    // Ribbed curved 30-rd STANAG NATO magazine + floorplate + brass lip indicator
    magB.add(
      extrudeSideProfile(
        [
          [0.0, Y - 0.05],
          [0.072, Y - 0.05],
          [0.088, Y - 0.195],
          [0.018, Y - 0.205],
        ],
        0.028,
        0.0028,
        1,
      ),
      secondaryMat,
    );
    for (let i = 0; i < 3; i++) {
      magB.add(placed(new THREE.BoxGeometry(0.031, 0.005, 0.064), 0, Y - 0.095 - i * 0.03, 0.042 + i * 0.003, 0.12, 0, 0), darkPolymerMat);
    }
    magB.add(placed(cBox(0.032, 0.011, 0.076, 0.0024), 0, Y - 0.202, 0.053, 0.14, 0, 0), darkPolymerMat);
    // Recessed Magpul-style viewing window revealing individual removable brass 5.56mm cases
    magB.add(placed(new THREE.BoxGeometry(0.0305, 0.038, 0.022), 0, Y - 0.125, 0.048, 0.12, 0, 0), boreMat);
    {
      const roundGeo = new THREE.CylinderGeometry(0.0036, 0.0036, 0.031, 8);
      roundGeo.rotateZ(Math.PI * 0.5);
      disposables.push(roundGeo);
      const count = 4;
      const inst = new THREE.InstancedMesh(roundGeo, brassMat, count);
      inst.name = 'scar_rounds_instanced';
      const dm = new THREE.Matrix4();
      for (let c = 0; c < count; c++) {
        dm.makeTranslation(0, Y - 0.11 - c * 0.009, 0.047 + c * 0.001);
        inst.setMatrixAt(c, dm);
      }
      inst.instanceMatrix.needsUpdate = true;
      magTier.add(inst);
      magRoundsInstanced = inst;
      magRoundsTotal = count;
    }

    // Signature SCAR "UGG Boot" folding telescoping buttstock + rubber pad + cheek riser + sling loop
    stockB.add(
      extrudeSideProfile(
        [
          [-0.22, Y + 0.05],
          [-0.455, Y + 0.044],
          [-0.468, Y - 0.084],
          [-0.415, Y - 0.084],
          [-0.395, Y - 0.02],
          [-0.22, Y - 0.032],
        ],
        0.042,
        0.0045,
        2,
      ),
      primaryMat,
    );
    stockB.add(placed(cBox(0.046, 0.024, 0.145, 0.0055, 2), 0, Y + 0.054, -0.32), darkPolymerMat);
    // Textured rubber buttpad with horizontal ribs
    stockB.add(placed(cBox(0.045, 0.132, 0.018, 0.0045, 2), 0, Y - 0.02, -0.468), darkPolymerMat);
    for (let i = 0; i < 5; i++) {
      stockB.add(placed(new THREE.BoxGeometry(0.046, 0.007, 0.008), 0, Y + 0.03 - i * 0.024, -0.478), boreMat);
    }
    // Folding hinge knuckle + QD sling mount
    stockB.add(placed(new THREE.CylinderGeometry(0.013, 0.013, 0.064, 14), 0.024, Y + 0.01, -0.222), secondaryMat);
    stockB.add(placed(new THREE.TorusGeometry(0.01, 0.0025, 6, 14), -0.024, Y + 0.015, -0.36, 0, Math.PI * 0.5), secondaryMat);

    opticMount = [0, Y + 0.065, -0.02];
    muzzleMount = [0, Y + 0.022, 0.455];
    underbarrelMount = [0, Y - 0.019, 0.145];
    flashPos = [0, Y + 0.022, 0.56];
    addWeaponArmoryStand(root, -0.22, 0.24, Y - 0.034, Y - 0.016, 0.13, disposables);
  } else if (opts.weaponId === 'wpn_fy71_battle') {
    const Y = 0.25;
    standCenterY = Y;
    // Stamped steel AK/FY71 receiver + ribbed top dust cover + rivets
    upperB.add(
      extrudeSideProfile(
        [
          [-0.215, Y - 0.032],
          [0.125, Y - 0.032],
          [0.125, Y + 0.05],
          [-0.085, Y + 0.057],
          [-0.215, Y + 0.046],
        ],
        0.048,
        0.0032,
        2,
      ),
      primaryMat,
    );
    // Stamped dust cover strengthening ribs
    for (let i = 0; i < 5; i++) {
      upperB.add(placed(new THREE.BoxGeometry(0.05, 0.004, 0.01), 0, Y + 0.055, -0.17 + i * 0.036), secondaryMat);
    }
    addSideRivets(upperB, 0.024, [[Y - 0.01, -0.19], [Y + 0.02, -0.18], [Y - 0.012, 0.08], [Y + 0.022, 0.095]], secondaryMat, 0.0032);
    // Reciprocating curved charging handle bolt knob + safety selector lever
    boltGroup = new THREE.Group();
    boltGroup.name = 'fy71_bolt_carrier';
    addAnim(boltGroup, placed(new THREE.BoxGeometry(0.032, 0.011, 0.014), 0.038, Y + 0.02, 0.045), secondaryMat, 'fy71_ch_knob', false);
    addAnim(boltGroup, placed(new THREE.BoxGeometry(0.006, 0.018, 0.072), 0.026, Y + 0.022, 0.008), secondaryMat, 'fy71_bcg', false);
    upperTier.add(boltGroup);
    chamberRoundMesh = addAnim(upperTier, placed(new THREE.CylinderGeometry(0.005, 0.005, 0.038, 10), 0.023, Y + 0.02, 0.012, Math.PI * 0.5), brassMat, 'chambered_round', false);
    ejectionOrigin = [0.035, Y + 0.024, 0.02];
    upperB.add(placed(new THREE.BoxGeometry(0.006, 0.018, 0.085), 0.028, Y + 0.005, -0.055, -0.12, 0, 0), secondaryMat);
    addPicatinnyRail(upperB, 0.31, 0, Y + 0.059, -0.02, 'top');

    // Trigger assembly + contoured Bakelite grip
    addTriggerAssembly(lowerB, secondaryMat, secondaryMat, -0.072, Y - 0.03);
    lowerB.add(
      extrudeSideProfile(
        [
          [-0.145, Y - 0.03],
          [-0.102, Y - 0.03],
          [-0.142, Y - 0.155],
          [-0.186, Y - 0.148],
        ],
        0.031,
        0.004,
        2,
      ),
      woodMat,
    );
    lowerB.add(placed(cBox(0.033, 0.01, 0.042, 0.0022), 0, Y - 0.153, -0.162, 0.14, 0, 0), secondaryMat);

    // Ventilated Soviet wood + dark polymer tactical handguard + heat slots + front sight tower
    barrelB.add(placed(cBox(0.048, 0.054, 0.22, 0.006, 2), 0, Y + 0.008, 0.225), darkPolymerMat);
    barrelB.add(placed(cBox(0.052, 0.028, 0.185, 0.0055, 2), 0, Y + 0.016, 0.225), woodMat);
    for (let i = 0; i < 4; i++) {
      for (const sx of [-1, 1]) {
        barrelB.add(placed(new THREE.BoxGeometry(0.004, 0.01, 0.024), sx * 0.0265, Y + 0.022, 0.16 + i * 0.038), boreMat);
      }
    }
    barrelB.add(placed(new THREE.CylinderGeometry(0.011, 0.011, 0.2, 12), 0, Y + 0.044, 0.245, Math.PI * 0.5), secondaryMat);
    // Steel retainer bands & hooded front sight post
    barrelB.add(placed(cBox(0.052, 0.06, 0.014, 0.0026), 0, Y + 0.016, 0.335), secondaryMat);
    barrelB.add(placed(cBox(0.022, 0.055, 0.026, 0.003), 0, Y + 0.04, 0.455), secondaryMat);
    barrelB.add(placed(new THREE.TorusGeometry(0.012, 0.0028, 6, 14), 0, Y + 0.072, 0.455), secondaryMat);
    addCrownedBarrel(barrelB, secondaryMat, boreMat, 0.29, 0.23, Y + 0.016, 0.0145, 0.012);
    // Under-barrel cleaning rod
    barrelB.add(placed(new THREE.CylinderGeometry(0.0032, 0.0032, 0.22, 8), 0, Y - 0.006, 0.38, Math.PI * 0.5), secondaryMat);

    // Ribbed deep banana 7.62×39mm Soviet mag
    magB.add(
      extrudeSideProfile(
        [
          [0.01, Y - 0.03],
          [0.076, Y - 0.03],
          [0.148, Y - 0.198],
          [0.074, Y - 0.22],
          [0.024, Y - 0.1],
        ],
        0.029,
        0.0028,
        1,
      ),
      accentMat,
    );
    for (let i = 0; i < 4; i++) {
      magB.add(
        placed(new THREE.BoxGeometry(0.032, 0.005, 0.068), 0, Y - 0.072 - i * 0.034, 0.05 + i * 0.016, 0.22 + i * 0.08, 0, 0),
        primaryMat,
      );
    }
    magB.add(placed(cBox(0.033, 0.01, 0.076, 0.0022), 0, Y - 0.21, 0.11, 0.34, 0, 0), secondaryMat);

    // Contoured buttstock + stamped steel buttplate + sling swivel
    stockB.add(
      extrudeSideProfile(
        [
          [-0.215, Y + 0.038],
          [-0.455, Y + 0.012],
          [-0.468, Y - 0.105],
          [-0.402, Y - 0.105],
          [-0.215, Y - 0.025],
        ],
        0.04,
        0.0045,
        2,
      ),
      woodMat,
    );
    stockB.add(placed(cBox(0.044, 0.122, 0.014, 0.0032), 0, Y - 0.046, -0.468), secondaryMat);
    stockB.add(placed(new THREE.TorusGeometry(0.011, 0.0025, 6, 12), 0, Y - 0.095, -0.35, 0, Math.PI * 0.5), secondaryMat);

    opticMount = [0, Y + 0.064, -0.04];
    muzzleMount = [0, Y + 0.016, 0.51];
    underbarrelMount = [0, Y - 0.022, 0.2];
    flashPos = [0, Y + 0.016, 0.59];
    addWeaponArmoryStand(root, -0.18, 0.2, Y - 0.032, Y - 0.02, 0.14, disposables);
  } else if (opts.weaponId === 'wpn_dsg1_sniper') {
    const Y = 0.24;
    standCenterY = Y;
    // Free-float precision chassis with slotted cooling vents & full-length Picatinny bridge
    upperB.add(
      extrudeSideProfile(
        [
          [-0.265, Y - 0.03],
          [0.295, Y - 0.024],
          [0.295, Y + 0.048],
          [-0.265, Y + 0.054],
        ],
        0.05,
        0.0035,
        2,
      ),
      primaryMat,
    );
    // Reciprocating bolt-action handle & oversized tactical knob on right flank
    upperB.add(placed(new THREE.BoxGeometry(0.01, 0.022, 0.088), 0.026, Y + 0.022, -0.115), boreMat);
    boltGroup = new THREE.Group();
    boltGroup.name = 'dsg1_bolt_carrier';
    addAnim(boltGroup, placed(new THREE.CylinderGeometry(0.0085, 0.0085, 0.055, 12), 0.012, Y + 0.022, -0.115, Math.PI * 0.5), secondaryMat, 'dsg1_bcg', false);
    addAnim(boltGroup, placed(new THREE.BoxGeometry(0.036, 0.008, 0.01), 0.042, Y + 0.012, -0.138, 0, 0, -0.4), secondaryMat, 'dsg1_handle', false);
    addAnim(boltGroup, placed(new THREE.SphereGeometry(0.012, 12, 10), 0.056, Y + 0.002, -0.138), darkPolymerMat, 'dsg1_knob', false);
    upperTier.add(boltGroup);
    chamberRoundMesh = addAnim(upperTier, placed(new THREE.CylinderGeometry(0.0058, 0.0058, 0.055, 10), 0.023, Y + 0.02, -0.09, Math.PI * 0.5), brassMat, 'chambered_round', false);
    ejectionOrigin = [0.038, Y + 0.024, -0.11];
    // Handguard KeyMod/M-LOK ventilation slots
    for (let i = 0; i < 6; i++) {
      for (const sx of [-1, 1]) {
        upperB.add(placed(new THREE.BoxGeometry(0.004, 0.016, 0.03), sx * 0.026, Y + 0.016, 0.04 + i * 0.042), boreMat);
      }
    }
    addPicatinnyRail(upperB, 0.52, 0, Y + 0.057, 0.02, 'top');
    addSideRivets(upperB, 0.025, [[Y - 0.01, -0.22], [Y - 0.01, 0.02], [Y - 0.01, 0.25]], accentMat);

    // Fluted heavy .338 Lapua barrel + barrel collar rings + slotted muzzle brake
    addCrownedBarrel(barrelB, secondaryMat, boreMat, 0.26, 0.5, Y + 0.02, 0.019, 0.0135);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      barrelB.add(
        placed(
          new THREE.BoxGeometry(0.0038, 0.0045, 0.42),
          Math.cos(a) * 0.0155,
          Y + 0.02 + Math.sin(a) * 0.0155,
          0.51,
          0,
          0,
          a,
        ),
        boreMat,
      );
    }
    barrelB.add(placed(new THREE.CylinderGeometry(0.022, 0.022, 0.026, 18), 0, Y + 0.02, 0.305, Math.PI * 0.5), darkPolymerMat);

    // TRUE THUMBHOLE precision sniper stock (`shape.holes`) + twin-post cheek riser + rear monopod
    const outerStock: Array<[number, number]> = [
      [-0.26, Y + 0.048],
      [-0.565, Y + 0.044],
      [-0.585, Y - 0.105],
      [-0.51, Y - 0.105],
      [-0.44, Y - 0.036],
      [-0.26, Y - 0.03],
    ];
    const thumbHole: Array<[number, number]> = [
      [-0.31, Y + 0.02],
      [-0.42, Y + 0.02],
      [-0.435, Y - 0.018],
      [-0.305, Y - 0.018],
    ];
    stockB.add(extrudeSideProfileWithHoles(outerStock, [thumbHole], 0.044, 0.0042, 2), darkPolymerMat);
    // Adjustable cheek riser + twin steel vertical posts
    stockB.add(placed(cBox(0.042, 0.02, 0.15, 0.005, 2), 0, Y + 0.068, -0.44), primaryMat);
    for (const pz of [-0.48, -0.4]) {
      stockB.add(placed(new THREE.CylinderGeometry(0.0055, 0.0055, 0.032, 10), 0, Y + 0.052, pz), secondaryMat);
    }
    // Rubber recoil buttpad + rear monopod leg grounded near stand
    stockB.add(placed(cBox(0.046, 0.154, 0.022, 0.0045, 2), 0, Y - 0.03, -0.585), boreMat);
    stockB.add(placed(new THREE.CylinderGeometry(0.0085, 0.0085, 0.062, 12), 0, Y - 0.128, -0.52), secondaryMat);

    // Pistol grip + hollow trigger guard
    addTriggerAssembly(lowerB, darkPolymerMat, secondaryMat, -0.115, Y - 0.028);
    lowerB.add(
      extrudeSideProfile(
        [
          [-0.215, Y - 0.025],
          [-0.172, Y - 0.025],
          [-0.195, Y - 0.145],
          [-0.238, Y - 0.138],
        ],
        0.032,
        0.0042,
        2,
      ),
      darkPolymerMat,
    );

    // Ribbed 10-round .338 Lapua box magazine
    magB.add(placed(cBox(0.034, 0.122, 0.098, 0.0035), 0, Y - 0.075, -0.02), secondaryMat);
    magB.add(placed(cBox(0.038, 0.012, 0.104, 0.0026), 0, Y - 0.134, -0.02), darkPolymerMat);
    for (const mz of [-0.04, 0.0]) {
      magB.add(placed(new THREE.BoxGeometry(0.036, 0.092, 0.008), 0, Y - 0.074, mz), darkPolymerMat);
    }

    // Heavy folding bipod legs with recoil springs & rubber ski feet grounded at y = 0
    barrelB.add(placed(cBox(0.056, 0.024, 0.058, 0.004), 0, Y - 0.032, 0.255), darkPolymerMat);
    for (const sx of [-1, 1]) {
      barrelB.add(
        placed(new THREE.CylinderGeometry(0.0095, 0.0082, 0.26, 12), sx * 0.072, Y * 0.5 - 0.006, 0.255, 0, 0, sx * 0.34),
        secondaryMat,
      );
      barrelB.add(
        placed(new THREE.TorusGeometry(0.0105, 0.0024, 6, 14), sx * 0.052, Y - 0.068, 0.255, Math.PI * 0.3, 0, sx * 0.34),
        accentMat,
      );
      barrelB.add(placed(new THREE.CylinderGeometry(0.018, 0.021, 0.016, 14), sx * 0.114, 0.008, 0.255), darkPolymerMat);
    }

    opticMount = [0, Y + 0.062, -0.04];
    muzzleMount = [0, Y + 0.02, 0.76];
    underbarrelMount = [0, Y - 0.026, 0.145];
    flashPos = [0, Y + 0.02, 0.85];
    addWeaponArmoryStand(root, -0.45, -0.16, Y - 0.042, Y - 0.03, 0.15, disposables);
  } else if (opts.weaponId === 'wpn_fn_p90_sg1') {
    const Y = 0.22;
    standCenterY = Y;
    // ICONIC FN P90 BULLPUP SHELL WITH TRUE DUAL THUMBHOLE CUTOUTS (`shape.holes`)!
    const p90Outer: Array<[number, number]> = [
      [-0.255, Y + 0.065],
      [-0.255, Y - 0.088],
      [-0.14, Y - 0.102],
      [-0.08, Y - 0.058],
      [0.085, Y - 0.058],
      [0.145, Y - 0.102],
      [0.245, Y - 0.088],
      [0.268, Y + 0.012],
      [0.205, Y + 0.065],
    ];
    const holeRear: Array<[number, number]> = [
      [-0.195, Y + 0.032],
      [-0.045, Y + 0.032],
      [-0.045, Y - 0.035],
      [-0.18, Y - 0.062],
    ];
    const holeFront: Array<[number, number]> = [
      [0.035, Y + 0.032],
      [0.135, Y + 0.032],
      [0.115, Y - 0.045],
      [0.035, Y - 0.03],
    ];
    lowerB.add(extrudeSideProfileWithHoles(p90Outer, [holeRear, holeFront], 0.052, 0.0055, 2), primaryMat);
    // Textured rubber buttpad & forward safety/trigger blade inside forward thumbhole
    lowerB.add(placed(cBox(0.054, 0.148, 0.016, 0.004, 2), 0, Y - 0.012, -0.258), boreMat);
    lowerB.add(placed(cBox(0.012, 0.038, 0.01, 0.002), 0, Y + 0.012, 0.095, 0.15, 0, 0), secondaryMat);
    // Molded grip ribs on outer flanks
    for (let i = 0; i < 4; i++) {
      for (const sx of [-1, 1]) {
        lowerB.add(placed(new THREE.BoxGeometry(0.004, 0.006, 0.042), sx * 0.0275, Y - 0.045 - i * 0.012, 0.185), darkPolymerMat);
      }
    }

    // Raised metallic upper optic receiver bridge + side rails + dual charging handles
    upperB.add(placed(cBox(0.044, 0.056, 0.172, 0.0045), 0, Y + 0.092, 0.12), secondaryMat);
    addPicatinnyRail(upperB, 0.15, 0, Y + 0.123, 0.12, 'top');
    addPicatinnyRail(upperB, 0.095, -0.026, Y + 0.088, 0.13, 'left');
    addPicatinnyRail(upperB, 0.095, 0.026, Y + 0.088, 0.13, 'right');
    // Reciprocating dual charging handles + authentic bullpup bottom ejection chute
    boltGroup = new THREE.Group();
    boltGroup.name = 'p90_charging_handles';
    for (const sx of [-1, 1]) {
      addAnim(boltGroup, placed(new THREE.CylinderGeometry(0.007, 0.007, 0.016, 12), sx * 0.028, Y + 0.072, 0.175, 0, 0, Math.PI * 0.5), darkPolymerMat, `p90_ch_${sx > 0 ? 'r' : 'l'}`, false);
    }
    upperTier.add(boltGroup);
    ejectionOrigin = [0, Y - 0.09, -0.16];
    bottomEject = true;

    // SIGNATURE TRANSLUCENT 50-ROUND HORIZONTAL TOP MAGAZINE + VISIBLE BRASS 5.7×28mm CARTRIDGES!
    magGlow.add(placed(cBox(0.046, 0.028, 0.295, 0.0045), 0, Y + 0.079, -0.08), translucentMagMat);
    magB.add(placed(cBox(0.048, 0.006, 0.298, 0.0016), 0, Y + 0.094, -0.08), darkPolymerMat);
    magB.add(placed(cBox(0.048, 0.008, 0.036, 0.0018), 0, Y + 0.079, -0.215), darkPolymerMat);
    {
      const roundGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.038, 8);
      roundGeo.rotateZ(Math.PI * 0.5);
      disposables.push(roundGeo);
      const count = 16;
      const inst = new THREE.InstancedMesh(roundGeo, brassMat, count);
      inst.name = 'p90_rounds_instanced';
      const dm = new THREE.Matrix4();
      for (let i = 0; i < count; i++) {
        dm.makeTranslation(0, Y + 0.078, -0.195 + i * 0.0155);
        inst.setMatrixAt(i, dm);
      }
      inst.instanceMatrix.needsUpdate = true;
      magTier.add(inst);
      magRoundsInstanced = inst;
      magRoundsTotal = count;
    }

    // Machined recessed barrel + dark muzzle bore
    addCrownedBarrel(barrelB, secondaryMat, boreMat, 0.225, 0.125, Y + 0.025, 0.0135, 0.0112);

    opticMount = [0, Y + 0.128, 0.12];
    muzzleMount = [0, Y + 0.025, 0.345];
    underbarrelMount = [0, Y - 0.058, 0.16];
    flashPos = [0, Y + 0.025, 0.44];
    addWeaponArmoryStand(root, -0.18, 0.18, Y - 0.092, Y - 0.092, 0.14, disposables);
  } else if (opts.weaponId === 'wpn_gauss_mk4') {
    const Y = 0.25;
    standCenterY = Y;
    // Sculpted futuristic bullpup railgun chassis with recoil buttpad & cooling louvers
    lowerB.add(
      extrudeSideProfile(
        [
          [-0.385, Y + 0.058],
          [-0.385, Y - 0.078],
          [-0.1, Y - 0.078],
          [0.05, Y - 0.052],
          [0.245, Y - 0.042],
          [0.268, Y + 0.06],
          [-0.1, Y + 0.07],
        ],
        0.064,
        0.0055,
        2,
      ),
      primaryMat,
    );
    stockB.add(placed(cBox(0.066, 0.138, 0.02, 0.0045, 2), 0, Y - 0.01, -0.39), boreMat);
    // Glowing digital ammo telemetry bar + stepped chamfered side armor cheek plates
    for (const sx of [-1, 1]) {
      lowerB.add(placed(cBox(0.01, 0.068, 0.25, 0.0025), sx * 0.036, Y + 0.008, -0.22), secondaryMat);
      lowerB.add(placed(cBox(0.008, 0.044, 0.16, 0.0022), sx * 0.038, Y + 0.014, 0.12), secondaryMat);
      upperGlow.add(placed(new THREE.BoxGeometry(0.004, 0.016, 0.088), sx * 0.042, Y + 0.024, -0.22), energyMat);
      for (let i = 0; i < 4; i++) {
        lowerB.add(placed(new THREE.BoxGeometry(0.005, 0.022, 0.012), sx * 0.042, Y + 0.018, 0.08 + i * 0.032), boreMat);
      }
    }
    addPicatinnyRail(upperB, 0.48, 0, Y + 0.074, 0.03, 'top');
    addTriggerAssembly(lowerB, darkPolymerMat, secondaryMat, 0.015, Y - 0.05);
    lowerB.add(
      extrudeSideProfile(
        [
          [-0.06, Y - 0.048],
          [-0.015, Y - 0.048],
          [-0.042, Y - 0.162],
          [-0.088, Y - 0.156],
        ],
        0.034,
        0.004,
        2,
      ),
      darkPolymerMat,
    );

    // Twin parallel chamfered electromagnetic accelerator rails + radiator fins + copper coil collars!
    for (const sy of [-1, 1]) {
      barrelB.add(placed(cBox(0.03, 0.02, 0.465, 0.0038), 0, Y + 0.022 + sy * 0.028, 0.445), secondaryMat);
      barrelB.add(placed(cBox(0.034, 0.006, 0.44, 0.0015), 0, Y + 0.022 + sy * 0.038, 0.44), darkPolymerMat);
    }
    barrelGlow.add(placed(new THREE.BoxGeometry(0.014, 0.014, 0.44), 0, Y + 0.022, 0.435), energyMat);
    for (let i = 0; i < 5; i++) {
      const cz = 0.275 + i * 0.085;
      barrelB.add(placed(cBox(0.058, 0.078, 0.022, 0.0042), 0, Y + 0.022, cz), accentMat);
      barrelB.add(placed(new THREE.TorusGeometry(0.038, 0.004, 8, 20), 0, Y + 0.022, cz + 0.014), brassMat);
      barrelGlow.add(placed(new THREE.BoxGeometry(0.062, 0.009, 0.01), 0, Y + 0.022, cz), energyMat);
    }
    addSideRivets(lowerB, 0.032, [[Y - 0.02, -0.32], [Y - 0.02, -0.14], [Y + 0.04, 0.21]], accentMat);

    // Rear high-density 8-rd rail slug magazine with lock latch
    magB.add(placed(cBox(0.044, 0.12, 0.082, 0.0042), 0, Y - 0.098, -0.24), darkPolymerMat);
    magB.add(placed(cBox(0.048, 0.012, 0.088, 0.0026), 0, Y - 0.158, -0.24), secondaryMat);
    magGlow.add(placed(new THREE.BoxGeometry(0.047, 0.062, 0.022), 0, Y - 0.098, -0.24), energyMat);

    opticMount = [0, Y + 0.079, 0.04];
    muzzleMount = [0, Y + 0.022, 0.675];
    underbarrelMount = [0, Y - 0.044, 0.18];
    flashPos = [0, Y + 0.022, 0.75];
    addWeaponArmoryStand(root, -0.29, 0.18, Y - 0.078, Y - 0.044, 0.15, disposables);
  } else if (opts.weaponId === 'wpn_rpg7v_launcher') {
    const Y = 0.26;
    standCenterY = Y;
    // Smooth lathe launch tube with mid reinforcement collar & bell venturi exhaust cone!
    const tubePts = [
      new THREE.Vector2(0.062, -0.66),
      new THREE.Vector2(0.066, -0.64),
      new THREE.Vector2(0.032, -0.49),
      new THREE.Vector2(0.0265, -0.46),
      new THREE.Vector2(0.0265, 0.36),
      new THREE.Vector2(0.031, 0.39),
      new THREE.Vector2(0.022, 0.395),
    ];
    upperB.add(placed(new THREE.LatheGeometry(tubePts, 24), 0, Y, 0, Math.PI * 0.5), secondaryMat);
    // Dark recessed exhaust venturi opening
    upperB.add(placed(new THREE.CylinderGeometry(0.056, 0.056, 0.02, 20), 0, Y, -0.655, Math.PI * 0.5), boreMat);
    // Wooden slat heat-shield bands + stamped steel clamp hoops
    upperB.add(placed(new THREE.CylinderGeometry(0.0365, 0.0365, 0.34, 20), 0, Y, -0.14, Math.PI * 0.5), woodMat);
    for (const cz of [-0.295, -0.14, 0.015]) {
      upperB.add(placed(new THREE.TorusGeometry(0.0372, 0.0038, 8, 22), 0, Y, cz), secondaryMat);
    }
    // Dual Bakelite pistol grips + hollow trigger guard + hammer spur
    for (const [gz, label] of [[0.14, 1], [-0.08, 0]] as const) {
      lowerB.add(
        extrudeSideProfile(
          [
            [gz - 0.02, Y - 0.024],
            [gz + 0.02, Y - 0.024],
            [gz + 0.002, Y - 0.145],
            [gz - 0.038, Y - 0.14],
          ],
          0.032,
          0.004,
          2,
        ),
        woodMat,
      );
      if (label === 1) {
        addTriggerAssembly(lowerB, darkPolymerMat, secondaryMat, gz + 0.035, Y - 0.024);
      }
    }
    // Front iron sight ladder tower & side optic dovetail mount
    upperB.add(placed(new THREE.BoxGeometry(0.014, 0.056, 0.02), 0, Y + 0.048, 0.32), secondaryMat);
    upperB.add(placed(new THREE.BoxGeometry(0.012, 0.028, 0.072), -0.034, Y + 0.01, -0.03), darkPolymerMat);

    // ICONIC 85mm PG-7V HEAT warhead with stabilizer collar, brass stencil band & piezo fuze tip
    const warheadPts = [
      new THREE.Vector2(0.016, 0),
      new THREE.Vector2(0.018, 0.09),
      new THREE.Vector2(0.056, 0.19),
      new THREE.Vector2(0.059, 0.25),
      new THREE.Vector2(0.025, 0.34),
      new THREE.Vector2(0.012, 0.39),
      new THREE.Vector2(0.0, 0.39),
    ];
    magB.add(placed(new THREE.LatheGeometry(warheadPts, 26), 0, Y, 0.38, Math.PI * 0.5), accentMat);
    // 4 folded stabilization tail fins around warhead tail collar
    for (let f = 0; f < 4; f++) {
      const a = (f / 4) * Math.PI * 2 + Math.PI * 0.25;
      magB.add(
        placed(new THREE.BoxGeometry(0.004, 0.024, 0.068), Math.cos(a) * 0.024, Y + Math.sin(a) * 0.024, 0.43, 0, 0, a - Math.PI * 0.5),
        secondaryMat,
      );
    }
    magB.add(placed(new THREE.TorusGeometry(0.0585, 0.0036, 8, 26), 0, Y, 0.61), brassMat);
    magB.add(placed(new THREE.CylinderGeometry(0.0085, 0.0125, 0.055, 14), 0, Y, 0.79, Math.PI * 0.5), secondaryMat);
    magGlow.add(placed(new THREE.TorusGeometry(0.042, 0.0028, 8, 22), 0, Y, 0.68), energyMat);

    addPicatinnyRail(upperB, 0.18, 0, Y + 0.032, 0.04, 'top');
    opticMount = [0, Y + 0.038, 0.04];
    muzzleMount = null;
    underbarrelMount = [0, Y - 0.028, 0.26];
    flashPos = [0, Y, 0.83];
    addWeaponArmoryStand(root, -0.34, 0.24, Y - 0.032, Y - 0.028, 0.16, disposables);
  } else if (opts.weaponId === 'wpn_singularity_cannon') {
    const Y = 0.26;
    standCenterY = Y;
    // Sculpted beveled armored rear hull cowling with aggressive swept flank intakes
    lowerB.add(
      extrudeSideProfile(
        [
          [-0.385, Y - 0.082],
          [0.18, Y - 0.076],
          [0.225, Y + 0.058],
          [0.06, Y + 0.098],
          [-0.18, Y + 0.092],
          [-0.37, Y + 0.074],
        ],
        0.118,
        0.009,
        2,
      ),
      primaryMat,
    );
    // Flank heatsink radiator fin stacks (6 crisp metallic cooling fins per side!)
    for (const sx of [-1, 1]) {
      lowerB.add(placed(new THREE.BoxGeometry(0.016, 0.076, 0.21), sx * 0.064, Y + 0.012, -0.02), boreMat);
      for (let i = 0; i < 6; i++) {
        lowerB.add(placed(new THREE.BoxGeometry(0.024, 0.068, 0.009), sx * 0.069, Y + 0.012, -0.105 + i * 0.034), secondaryMat);
      }
      // Curved plasma conduit hoses (`TubeGeometry`) routing Naquadah drum power forward!
      const hoseCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.072, Y - 0.015, -0.2),
        new THREE.Vector3(sx * 0.094, Y - 0.048, -0.06),
        new THREE.Vector3(sx * 0.092, Y - 0.044, 0.14),
        new THREE.Vector3(sx * 0.068, Y + 0.004, 0.24),
      ]);
      lowerB.add(new THREE.TubeGeometry(hoseCurve, 20, 0.0105, 10, false), darkPolymerMat);
      // Glowing plasma flow sight collars along each hose
      for (const t of [0.35, 0.68]) {
        const p = hoseCurve.getPoint(t);
        upperGlow.add(placed(new THREE.SphereGeometry(0.013, 10, 8), p.x, p.y, p.z), energyMat);
      }
    }

    // Upper & lower sculpted titanium containment yoke arcs framing the OPEN event-horizon chamber!
    for (const sy of [-1, 1]) {
      const yokeGeo = extrudeSideProfile(
        [
          [0.16, Y + 0.015 + sy * 0.092],
          [0.39, Y + 0.015 + sy * 0.125],
          [0.54, Y + 0.015 + sy * 0.102],
          [0.52, Y + 0.015 + sy * 0.084],
          [0.38, Y + 0.015 + sy * 0.104],
          [0.16, Y + 0.015 + sy * 0.074],
        ],
        0.044,
        0.004,
        2,
      );
      barrelB.add(yokeGeo, secondaryMat);
      // Glowing inner rail emitter strips facing the black hole
      barrelGlow.add(placed(new THREE.BoxGeometry(0.018, 0.008, 0.24), 0, Y + 0.015 + sy * 0.092, 0.36), energyMat);
    }

    // Sculpted angled front claw emitter vanes (replacing blocky square beams!)
    for (const sx of [-1, 1]) {
      const claw = extrudeSideProfile(
        [
          [0.38, Y - 0.02],
          [0.64, Y - 0.005],
          [0.68, Y + 0.022],
          [0.56, Y + 0.056],
          [0.38, Y + 0.05],
        ],
        0.022,
        0.0038,
        2,
      );
      barrelB.add(placed(claw, sx * 0.108, 0, 0), secondaryMat);
      barrelGlow.add(placed(new THREE.BoxGeometry(0.008, 0.012, 0.19), sx * 0.096, Y + 0.015, 0.51), energyMat);
    }

    // Rear bolted Naquadah power drum + end flanges + recessed grip bar
    stockB.add(placed(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 24), 0, Y - 0.01, -0.2, 0, 0, Math.PI * 0.5), accentMat);
    for (const sx of [-0.108, 0.108]) {
      stockB.add(placed(new THREE.CylinderGeometry(0.074, 0.074, 0.018, 22), sx, Y - 0.01, -0.2, 0, 0, Math.PI * 0.5), secondaryMat);
    }
    stockB.add(placed(cBox(0.088, 0.098, 0.024, 0.0055, 2), 0, Y - 0.012, -0.39), darkPolymerMat);

    // Animated exposed black-hole event horizon + accretion disk + triple orbiting rings
    const coreGeo = new THREE.SphereGeometry(0.055, 24, 18);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x040108,
      emissive: new THREE.Color('#7c3aed'),
      emissiveIntensity: 0.95,
      roughness: 0.06,
      metalness: 0.94,
    });
    disposables.push(coreMat);
    animatedCore = addAnim(magTier, coreGeo, coreMat, 'singularity_event_horizon', false);
    animatedCore.position.set(0, Y + 0.015, 0.365);

    const accretionDisk = addAnim(magTier, new THREE.TorusGeometry(0.082, 0.0105, 12, 34), energyMat, 'singularity_accretion_disk', false);
    accretionDisk.position.set(0, Y + 0.015, 0.365);
    accretionDisk.rotation.x = Math.PI * 0.44;
    animatedRings.push(accretionDisk);

    for (let i = 0; i < 3; i++) {
      const r = addAnim(
        barrelTier,
        new THREE.TorusGeometry(0.108 + i * 0.015, 0.0068, 10, 30),
        i % 2 === 0 ? accentMat : energyMat,
        `singularity_ring_${i}`,
        false,
      );
      r.position.set(0, Y + 0.015, 0.365);
      r.rotation.set(i * 0.65, i * 1.1, 0);
      animatedRings.push(r);
    }

    flashPos = [0, Y + 0.015, 0.7];
    addWeaponArmoryStand(root, -0.26, 0.14, Y - 0.082, Y - 0.076, 0.17, disposables);
  } else if (opts.weaponId === 'wpn_matok_staff') {
    // Horizontal rack-mounted bronze & obsidian Jaffa Staff Weapon (~1.42m long) so serpent petals & plasma core frame 100% uncropped!
    const Y = 0.22;
    standCenterY = Y;
    // Counterweight spear butt-spike & collar at -Z
    stockB.add(placed(new THREE.ConeGeometry(0.029, 0.095, 16), 0, Y, -0.68, -Math.PI * 0.5), accentMat);
    stockB.add(placed(new THREE.CylinderGeometry(0.027, 0.024, 0.045, 16), 0, Y, -0.62, Math.PI * 0.5), brassMat);

    // Fluted ceremonial obsidian shaft + ornate bronze grip collars & hieroglyphic neck ring
    lowerB.add(placed(new THREE.CylinderGeometry(0.02, 0.024, 1.09, 22), 0, Y, -0.06, Math.PI * 0.5), primaryMat);
    for (const cz of [-0.46, -0.24, -0.02, 0.2, 0.42]) {
      lowerB.add(placed(new THREE.TorusGeometry(0.0265, 0.0062, 8, 20), 0, Y, cz), accentMat);
      lowerB.add(placed(new THREE.TorusGeometry(0.0235, 0.003, 6, 18), 0, Y, cz + 0.022), brassMat);
    }
    // Flared Goa'uld serpent emitter neck socket
    barrelB.add(placed(new THREE.CylinderGeometry(0.044, 0.024, 0.088, 18), 0, Y, 0.49, Math.PI * 0.5), accentMat);
    barrelB.add(placed(new THREE.TorusGeometry(0.044, 0.0055, 8, 20), 0, Y, 0.53), brassMat);

    // Glowing Liquid-Naquadah plasma core sphere nested inside hinged petals
    const core = addAnim(magTier, new THREE.SphereGeometry(0.042, 20, 16), energyMat, 'matok_plasma_core', false);
    core.position.set(0, Y, 0.62);
    animatedCore = core;

    // 4 ARTICULATED CURVED RIBBED HINGED PLASMA PETAL BLADES (open wide on fire/trigger!)
    const emitterHead = new THREE.Group();
    emitterHead.name = 'matok_emitter_head';
    emitterHead.position.set(0, Y, 0.52);
    emitterHead.rotation.x = Math.PI * 0.5;
    for (let i = 0; i < 4; i++) {
      const pivot = new THREE.Group();
      pivot.name = `matok_petal_pivot_${i}`;
      pivot.rotation.y = (i * Math.PI) / 2;
      const pb = new WeaponMeshBatcher();
      const pg = new WeaponMeshBatcher();
      pb.add(
        extrudeSideProfile(
          [
            [0.02, 0.0],
            [0.062, 0.05],
            [0.056, 0.17],
            [0.014, 0.24],
            [0.006, 0.04],
          ],
          0.024,
          0.0035,
          2,
        ),
        primaryMat,
      );
      pb.add(placed(new THREE.BoxGeometry(0.028, 0.012, 0.016), 0, 0.06, 0.042), accentMat);
      pb.add(placed(new THREE.BoxGeometry(0.026, 0.01, 0.014), 0, 0.13, 0.044), accentMat);
      pg.add(placed(new THREE.BoxGeometry(0.01, 0.145, 0.008), 0, 0.125, 0.019), energyMat);
      pb.flush(pivot, `matok_petal_${i}`, disposables, true);
      pg.flush(pivot, `matok_petal_glow_${i}`, disposables, false);
      emitterHead.add(pivot);
      animatedPetals.push(pivot);
    }
    barrelTier.add(emitterHead);
    flashPos = [0, Y, 0.78];
    addWeaponArmoryStand(root, -0.34, 0.34, Y - 0.024, Y - 0.024, 0.15, disposables);
  } else if (opts.weaponId === 'wpn_particle_magnum') {
    const Y = 0.22;
    standCenterY = Y;
    // Heavy Satedan antique-bronze revolver frame with top sight rib & barrel cooling vents!
    upperB.add(
      extrudeSideProfile(
        [
          [-0.125, Y - 0.022],
          [0.245, Y - 0.016],
          [0.268, Y + 0.032],
          [0.145, Y + 0.064],
          [-0.102, Y + 0.062],
        ],
        0.046,
        0.0045,
        2,
      ),
      primaryMat,
    );
    // Barrel vent shroud slots, stepped receiver bevel plates & top iron sights
    for (let i = 0; i < 3; i++) {
      upperB.add(placed(new THREE.BoxGeometry(0.05, 0.012, 0.022), 0, Y + 0.014, 0.135 + i * 0.034), boreMat);
    }
    for (const sx of [-1, 1]) {
      upperB.add(placed(cBox(0.008, 0.042, 0.115, 0.002), sx * 0.025, Y + 0.022, 0.165), secondaryMat);
      upperB.add(placed(cBox(0.008, 0.058, 0.068, 0.002), sx * 0.025, Y + 0.022, -0.058), secondaryMat);
    }
    addSideRivets(upperB, 0.029, [[Y + 0.006, 0.125], [Y + 0.006, 0.205], [Y + 0.042, -0.072]], brassMat, 0.0038);
    upperB.add(placed(cBox(0.016, 0.012, 0.024, 0.0024), 0, Y + 0.066, 0.12), secondaryMat);
    upperB.add(placed(cBox(0.012, 0.014, 0.016, 0.0022), 0, Y + 0.046, 0.34), accentMat);
    // Exposed steel hammer spur & twin brass cell-retaining guard bars
    upperB.add(placed(cBox(0.012, 0.032, 0.026, 0.0024), 0, Y + 0.056, -0.098, 0.42, 0, 0), secondaryMat);
    for (const sx of [-1, 1]) {
      upperB.add(placed(new THREE.CylinderGeometry(0.005, 0.005, 0.095, 10), sx * 0.034, Y + 0.016, 0.03, Math.PI * 0.5), brassMat);
    }
    addCrownedBarrel(barrelB, secondaryMat, boreMat, 0.22, 0.16, Y + 0.032, 0.02, 0.016);
    addTriggerAssembly(lowerB, darkPolymerMat, secondaryMat, -0.015, Y - 0.018);

    // Signature exposed glowing red Satedan Particle Cell drum (fluted endcaps!)
    const cell = addAnim(magTier, new THREE.CylinderGeometry(0.031, 0.031, 0.072, 20), energyMat, 'magnum_particle_cell', false);
    cell.rotation.x = Math.PI * 0.5;
    cell.position.set(0, Y + 0.016, 0.03);
    animatedCore = cell;
    for (const cz of [-0.006, 0.066]) {
      magB.add(placed(new THREE.TorusGeometry(0.032, 0.004, 8, 20), 0, Y + 0.016, cz), secondaryMat);
    }

    // Contoured leather grip with brass medallion
    lowerB.add(
      extrudeSideProfile(
        [
          [-0.082, Y - 0.012],
          [-0.02, Y - 0.012],
          [-0.078, Y - 0.148],
          [-0.138, Y - 0.14],
        ],
        0.034,
        0.0052,
        2,
      ),
      woodMat,
    );
    for (const sx of [-1, 1]) {
      lowerB.add(placed(new THREE.CylinderGeometry(0.011, 0.011, 0.004, 14), sx * 0.019, Y - 0.085, -0.085, 0, 0, Math.PI * 0.5), brassMat);
    }

    flashPos = [0, Y + 0.032, 0.42];
    addWeaponArmoryStand(root, 0.04, 0.21, Y - 0.022, Y - 0.018, 0.12, disposables);
  } else if (opts.weaponId === 'wpn_anti_replicator') {
    const Y = 0.24;
    standCenterY = Y;
    // Sleek sculpted silver-titanium Anti-Replicator Disruptor rifle with cooling louvers
    upperB.add(
      extrudeSideProfile(
        [
          [-0.285, Y - 0.042],
          [0.245, Y - 0.036],
          [0.345, Y + 0.012],
          [0.225, Y + 0.072],
          [-0.265, Y + 0.054],
        ],
        0.062,
        0.006,
        2,
      ),
      secondaryMat,
    );
    // Flank cooling louvers + glowing harmonic bus rails
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        upperB.add(placed(new THREE.BoxGeometry(0.005, 0.024, 0.014), sx * 0.032, Y + 0.02, -0.08 + i * 0.042), boreMat);
      }
      upperGlow.add(placed(new THREE.BoxGeometry(0.004, 0.008, 0.34), sx * 0.0325, Y + 0.044, 0.06), energyMat);
    }
    stockB.add(placed(cBox(0.06, 0.094, 0.018, 0.004, 2), 0, Y + 0.006, -0.29), darkPolymerMat);
    addTriggerAssembly(lowerB, darkPolymerMat, secondaryMat, -0.015, Y - 0.036);
    lowerB.add(
      extrudeSideProfile(
        [
          [-0.082, Y - 0.038],
          [-0.036, Y - 0.038],
          [-0.068, Y - 0.148],
          [-0.114, Y - 0.142],
        ],
        0.034,
        0.0042,
        2,
      ),
      darkPolymerMat,
    );
    // Forward angled stabilization grip & energy cell pack
    lowerB.add(placed(cBox(0.032, 0.084, 0.034, 0.0045, 2), 0, Y - 0.072, 0.22, -0.22, 0, 0), darkPolymerMat);
    magB.add(placed(cBox(0.046, 0.062, 0.125, 0.0048), 0, Y - 0.042, 0.1), darkPolymerMat);
    magGlow.add(placed(new THREE.BoxGeometry(0.05, 0.022, 0.096), 0, Y - 0.046, 0.1), energyMat);

    // Core harmonic wave rod + 3 machined titanium stator yoke arms + 3 rotating induction rings
    barrelB.add(placed(new THREE.CylinderGeometry(0.014, 0.014, 0.27, 16), 0, Y + 0.018, 0.44, Math.PI * 0.5), accentMat);
    for (let s = 0; s < 3; s++) {
      const a = (s / 3) * Math.PI * 2 + Math.PI * 0.5;
      barrelB.add(
        placed(
          new THREE.BoxGeometry(0.009, 0.014, 0.24),
          Math.cos(a) * 0.068,
          Y + 0.018 + Math.sin(a) * 0.068,
          0.42,
          0,
          0,
          a - Math.PI * 0.5,
        ),
        secondaryMat,
      );
      barrelB.add(
        placed(
          new THREE.BoxGeometry(0.01, 0.036, 0.026),
          Math.cos(a) * 0.052,
          Y + 0.018 + Math.sin(a) * 0.052,
          0.31,
          0,
          0,
          a - Math.PI * 0.5,
        ),
        darkPolymerMat,
      );
    }
    for (let i = 0; i < 3; i++) {
      const rGroup = new THREE.Group();
      rGroup.position.set(0, Y + 0.018, 0.36 + i * 0.078);
      const rb = new WeaponMeshBatcher();
      const rg = new WeaponMeshBatcher();
      const rad = 0.056 - i * 0.0055;
      rg.add(new THREE.TorusGeometry(rad, 0.0074, 10, 26), energyMat);
      for (let f = 0; f < 4; f++) {
        const a = (f / 4) * Math.PI * 2;
        rb.add(
          placed(new THREE.BoxGeometry(0.008, 0.016, 0.014), Math.cos(a) * rad, Math.sin(a) * rad, 0, 0, 0, a - Math.PI * 0.5),
          secondaryMat,
        );
      }
      rb.flush(rGroup, `arg_ring_fins_${i}`, disposables, true);
      rg.flush(rGroup, `arg_ring_glow_${i}`, disposables, false);
      barrelTier.add(rGroup);
      animatedRings.push(rGroup);
    }
    flashPos = [0, Y + 0.018, 0.61];
    addWeaponArmoryStand(root, -0.2, 0.2, Y - 0.042, Y - 0.036, 0.15, disposables);
  } else {
    // wpn_zatniktel — Iconic Goa'uld coiled-serpent curved S-profile sidearm with sculpted COBRA HOOD!
    const Y = 0.2;
    standCenterY = Y;
    const curvePts = [
      new THREE.Vector3(0, Y - 0.11, -0.095),
      new THREE.Vector3(0, Y - 0.04, -0.06),
      new THREE.Vector3(0, Y + 0.012, 0.02),
      new THREE.Vector3(0, Y + 0.042, 0.11),
      new THREE.Vector3(0, Y + 0.026, 0.205),
    ];
    const spine = new THREE.CatmullRomCurve3(curvePts);
    upperB.add(new THREE.TubeGeometry(spine, 32, 0.024, 16, false), primaryMat);
    // Segmented dorsal gold scale ridges + glowing turquoise arc-emitter ribs down both flanks
    for (let i = 0; i < 8; i++) {
      const t = 0.12 + i * 0.11;
      const p = spine.getPoint(t);
      barrelB.add(placed(new THREE.TorusGeometry(0.0265 - i * 0.0008, 0.0042, 8, 18), p.x, p.y, p.z), accentMat);
      if (i % 2 === 0) {
        for (const sx of [-1, 1]) {
          barrelGlow.add(placed(new THREE.SphereGeometry(0.0055, 8, 8), sx * 0.024, p.y, p.z), energyMat);
        }
      }
    }
    // Sleek sculpted Goa'uld cobra hood arch hugging serpent neck seamlessly (no puffy ears!)
    const hoodPts = [
      new THREE.Vector3(-0.042, Y + 0.018, 0.135),
      new THREE.Vector3(-0.048, Y + 0.026, 0.178),
      new THREE.Vector3(0.0, Y + 0.032, 0.212),
      new THREE.Vector3(0.048, Y + 0.026, 0.178),
      new THREE.Vector3(0.042, Y + 0.018, 0.135),
    ];
    const hoodCurve = new THREE.CatmullRomCurve3(hoodPts);
    barrelB.add(new THREE.TubeGeometry(hoodCurve, 20, 0.011, 10, false), accentMat);
    // Dorsal crest plates linking hood to head
    barrelB.add(placed(cBox(0.072, 0.012, 0.056, 0.003, 2), 0, Y + 0.028, 0.172, 0.16, 0, 0), primaryMat);
    // Sculpted serpent head + angled brow ridge + forked emitter fangs
    const headGeo = new THREE.SphereGeometry(0.028, 16, 12);
    headGeo.scale(1.12, 0.72, 1.58);
    barrelB.add(placed(headGeo, 0, Y + 0.022, 0.222), accentMat);
    for (const sx of [-1, 1]) {
      barrelB.add(placed(new THREE.ConeGeometry(0.0048, 0.026, 8), sx * 0.011, Y + 0.018, 0.264, Math.PI * 0.5), brassMat);
    }
    // Recessed grip trigger notch
    lowerB.add(placed(new THREE.BoxGeometry(0.018, 0.022, 0.012), 0, Y - 0.024, -0.028), boreMat);
    animatedCore = addAnim(magTier, new THREE.SphereGeometry(0.0155, 14, 10), energyMat, 'zat_arc_emitter', false);
    animatedCore.position.set(0, Y + 0.022, 0.262);
    flashPos = [0, Y + 0.022, 0.31];
    addWeaponArmoryStand(root, -0.078, 0.12, Y - 0.072, Y + 0.01, 0.12, disposables);
  }

  // Flush all tier geometry batchers (ultra-low draw calls!)
  upperB.flush(upperTier, 'upper_solid', disposables, true);
  lowerB.flush(lowerTier, 'lower_solid', disposables, true);
  barrelB.flush(barrelTier, 'barrel_solid', disposables, true);
  magB.flush(magTier, 'mag_solid', disposables, true);
  stockB.flush(stockTier, 'stock_solid', disposables, true);
  upperGlow.flush(upperTier, 'upper_glow', disposables, false);
  barrelGlow.flush(barrelTier, 'barrel_glow', disposables, false);
  magGlow.flush(magTier, 'mag_glow', disposables, false);

  // Volumetric muzzle flash star burst (additive, hidden unless fired)
  const flashGroup = new THREE.Group();
  flashGroup.position.set(...flashPos);
  const f1 = addAnim(flashGroup, new THREE.OctahedronGeometry(0.058, 0), muzzleFlashMat, 'muzzle_flash_core', false);
  f1.scale.set(1, 1, 2.2);
  gunRoot.add(flashGroup);

  // Live Swappable Modular Attachments
  let curOptic: THREE.Group | null = null;
  let curMuzzle: THREE.Group | null = null;
  let curUnder: THREE.Group | null = null;

  const updateAttachments = (
    opticId: OpticAttachmentId,
    muzzleId: MuzzleAttachmentId,
    underbarrelId: UnderbarrelAttachmentId,
    munitionId: MunitionId,
  ) => {
    const mun = getMunitionSpec(munitionId);
    energyMat.color.set(mun.emissiveHex);
    energyMat.emissive.set(mun.emissiveHex);
    muzzleFlashMat.color.set(mun.emissiveHex);

    if (curOptic) attTier.remove(curOptic);
    if (curMuzzle) attTier.remove(curMuzzle);
    if (curUnder) attTier.remove(curUnder);

    if (opticMount) {
      curOptic = buildOpticAttachment(opticId, attMats, disposables);
      curOptic.position.set(...opticMount);
      attTier.add(curOptic);
    }
    if (muzzleMount) {
      curMuzzle = buildMuzzleAttachment(muzzleId, attMats, disposables);
      curMuzzle.position.set(...muzzleMount);
      attTier.add(curMuzzle);
    }
    if (underbarrelMount) {
      curUnder = buildUnderbarrelAttachment(underbarrelId, attMats, disposables);
      curUnder.position.set(...underbarrelMount);
      attTier.add(curUnder);
    }
  };

  updateAttachments(opts.opticId, opts.muzzleId, opts.underbarrelId, opts.munitionId);

  let currentExplodeM = 0;
  let magEject01 = 0;
  const syncMagPose = () => {
    const e = currentExplodeM;
    const ej = magEject01;
    let dx = 0;
    let dy = -e * 0.34;
    let dz = e * 0.06;
    let rx = 0;
    let rz = 0;

    if (opts.weaponId === 'wpn_fn_p90_sg1') {
      dy = e * 0.38 + ej * 0.16;
      dz = -e * 0.08 - ej * 0.08;
      rx = -ej * 0.18;
    } else if (opts.weaponId === 'wpn_rpg7v_launcher') {
      dy = ej * 0.02;
      dz = e * 0.42 + ej * 0.38;
    } else if (opts.weaponId === 'wpn_particle_magnum') {
      dx = -ej * 0.15;
      dy = -e * 0.16 - ej * 0.04;
      dz = e * 0.04;
      rz = ej * 0.38;
    } else if (opts.weaponId === 'wpn_singularity_cannon') {
      dy = e * 0.18 + ej * 0.16;
      dz = e * 0.12 + ej * 0.18;
    } else if (opts.weaponId === 'wpn_matok_staff') {
      dz = e * 0.25 + ej * 0.22;
    } else if (opts.weaponId === 'wpn_zatniktel') {
      dy = e * 0.08 + ej * 0.09;
      dz = e * 0.12 + ej * 0.14;
    } else {
      dy = -e * 0.34 - ej * 0.15;
      dz = e * 0.06 + ej * 0.11;
      rx = ej * 0.28;
    }

    magTier.position.set(dx, dy, dz);
    magTier.rotation.set(rx, 0, rz);
  };

  const applyExplode = (explodeM: number) => {
    const e = Math.min(explodeM, 0.35);
    currentExplodeM = e;
    lowerTier.position.set(0, -e * 0.22, -e * 0.12);
    upperTier.position.set(0, e * 0.36, 0);
    barrelTier.position.set(0, e * 0.14, e * 0.58);
    stockTier.position.set(0, 0, -e * 0.52);
    attTier.position.set(0, e * 0.72, 0);
    syncMagPose();
  };

  // Physical spinning brass shell casing pool (single InstancedMesh for 1 draw call; side-eject rifles + downward P90 bullpup chute!)
  const SHELL_POOL_SIZE = 14;
  interface LiveShell {
    pos: THREE.Vector3;
    rot: THREE.Euler;
    vel: THREE.Vector3;
    spin: THREE.Vector3;
    age: number;
    active: boolean;
  }
  const shellGeo = new THREE.CylinderGeometry(0.0046, 0.0052, 0.036, 8);
  shellGeo.rotateZ(Math.PI * 0.5);
  disposables.push(shellGeo);
  const shellInstancedMesh = new THREE.InstancedMesh(shellGeo, brassMat, SHELL_POOL_SIZE);
  shellInstancedMesh.name = 'spent_casings_instanced';
  shellInstancedMesh.visible = false;
  shellInstancedMesh.castShadow = true;
  shellInstancedMesh.frustumCulled = false;
  shellInstancedMesh.count = 0;
  root.add(shellInstancedMesh);
  const shellDummyMat = new THREE.Matrix4();
  const shellDummyQuat = new THREE.Quaternion();
  const shellUnitScale = new THREE.Vector3(1, 1, 1);
  const shellPool: LiveShell[] = [];
  for (let i = 0; i < SHELL_POOL_SIZE; i++) {
    shellPool.push({
      pos: new THREE.Vector3(),
      rot: new THREE.Euler(),
      vel: new THREE.Vector3(),
      spin: new THREE.Vector3(),
      age: 0,
      active: false,
    });
  }
  let shellCursor = 0;
  let lastShellSeq = 0;
  const spawnShell = (seq: number) => {
    const s = shellPool[shellCursor % shellPool.length];
    shellCursor += 1;
    // Deterministic slight spread from seq hash
    const h1 = ((Math.sin(seq * 127.1 + opts.seed) * 43758.5453) % 1 + 1) % 1;
    const h2 = ((Math.sin(seq * 269.5 + opts.seed) * 43758.5453) % 1 + 1) % 1;
    s.pos.set(ejectionOrigin[0], ejectionOrigin[1], ejectionOrigin[2]);
    s.rot.set(h1 * 3.1, h2 * 3.1, 0);
    if (bottomEject) {
      s.vel.set((h1 - 0.5) * 0.25, -0.85 - h2 * 0.25, -0.22 + (h2 - 0.5) * 0.16);
    } else {
      s.vel.set(1.15 + h1 * 0.55, 0.92 + h2 * 0.38, -0.35 + (h1 - 0.5) * 0.32);
    }
    s.spin.set(14 + h1 * 8, 9 + h2 * 6, 12);
    s.age = 0;
    s.active = true;
    shellInstancedMesh.visible = true;
  };

  // CAD-style amber highlight bracket framing any inspected Field-Strip sub-assembly tier (X-ray CAD overlay)
  const highlightBoxMat = new THREE.LineBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.96,
    depthTest: false,
    depthWrite: false,
  });
  const highlightEdgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
  const highlightFrame = new THREE.LineSegments(highlightEdgesGeo, highlightBoxMat);
  highlightFrame.name = 'field_strip_highlight_frame';
  highlightFrame.visible = false;
  highlightFrame.renderOrder = 25;
  highlightFrame.frustumCulled = false;
  root.add(highlightFrame);
  disposables.push(highlightBoxMat, highlightEdgesGeo);
  const tmpBox = new THREE.Box3();
  const tmpCenter = new THREE.Vector3();
  const tmpSize = new THREE.Vector3();

  let petalAngle = 0;
  const updateVisualState = (
    dt: number,
    elapsed: number,
    recoil01: number,
    muzzleFlash01: number,
    featureOpen: boolean,
    zatEscalation: 0 | 1 | 2 | 3,
    magInserted = true,
    reloadAnimTimer = 0,
    ammoRatio = 1,
    boltRackTimer = 0,
    shellEjectSeq = 0,
    chambered = true,
    highlightedTier: string | null = null,
  ) => {
    const safeDt = Math.max(dt, 0.016);
    const kick = recoil01 * 0.045;
    gunRoot.position.z = -kick;
    gunRoot.rotation.x = -recoil01 * 0.04;
    muzzleFlashMat.opacity = Math.min(0.95, muzzleFlash01 * 1.15);
    flashGroup.scale.setScalar(0.6 + muzzleFlash01 * 0.9);
    flashGroup.rotation.z = elapsed * 12;

    // Reciprocating 3D charging handle & bolt carrier travel + visible chambered brass round
    const boltPull = boltRackTimer > 0 ? Math.sin(Math.min(1, boltRackTimer) * Math.PI) : 0;
    if (boltGroup) {
      boltGroup.position.z = -boltPull * 0.072;
    }
    if (chamberRoundMesh) {
      chamberRoundMesh.visible = Boolean(chambered);
    }

    // Spawn spinning brass casing when firing or clearing the chamber
    if (shellEjectSeq > lastShellSeq) {
      const count = Math.min(4, shellEjectSeq - lastShellSeq);
      for (let k = 0; k < count; k++) {
        spawnShell(lastShellSeq + k + 1);
      }
      lastShellSeq = shellEjectSeq;
    }

    // Step active shell casings with gravity + floor bounce into single InstancedMesh
    let activeShellCount = 0;
    for (const s of shellPool) {
      if (!s.active) continue;
      s.age += safeDt;
      if (s.age > 3.6) {
        s.active = false;
        continue;
      }
      s.vel.y -= 9.81 * safeDt;
      s.pos.addScaledVector(s.vel, safeDt);
      s.rot.x += s.spin.x * safeDt;
      s.rot.y += s.spin.y * safeDt;
      s.rot.z += s.spin.z * safeDt;
      if (s.pos.y < 0.006) {
        s.pos.y = 0.006;
        s.vel.y = Math.abs(s.vel.y) * 0.42;
        s.vel.x *= 0.68;
        s.vel.z *= 0.68;
        s.spin.multiplyScalar(0.55);
      }
      shellDummyQuat.setFromEuler(s.rot);
      shellDummyMat.compose(s.pos, shellDummyQuat, shellUnitScale);
      shellInstancedMesh.setMatrixAt(activeShellCount, shellDummyMat);
      activeShellCount += 1;
    }
    const anyShellActive = activeShellCount > 0;
    shellInstancedMesh.count = activeShellCount;
    shellInstancedMesh.visible = anyShellActive;
    if (anyShellActive) {
      shellInstancedMesh.instanceMatrix.needsUpdate = true;
    }

    // Animated modular magazine eject / insert / reload arc
    const reloadPulse = reloadAnimTimer > 0 ? Math.sin(reloadAnimTimer * Math.PI) : 0;
    const targetEject = !magInserted ? 1.0 : reloadPulse;
    magEject01 = THREE.MathUtils.damp(magEject01, targetEject, 14, safeDt);
    syncMagPose();

    // Update Field-Strip Anatomy amber CAD callout box AFTER mag/tier pose sync
    if (highlightedTier) {
      const tierObj = gunRoot.getObjectByName(highlightedTier);
      if (tierObj && tierObj.visible) {
        root.updateMatrixWorld(true);
        tmpBox.setFromObject(tierObj);
        if (!tmpBox.isEmpty()) {
          const pad = 0.016;
          tmpBox.expandByScalar(pad);
          tmpBox.getCenter(tmpCenter);
          tmpBox.getSize(tmpSize);
          root.worldToLocal(tmpCenter);
          highlightFrame.position.copy(tmpCenter);
          highlightFrame.scale.set(
            Math.max(0.03, tmpSize.x),
            Math.max(0.03, tmpSize.y),
            Math.max(0.03, tmpSize.z),
          );
          highlightFrame.visible = true;
        } else {
          highlightFrame.visible = false;
        }
      } else {
        highlightFrame.visible = false;
      }
    } else {
      highlightFrame.visible = false;
    }

    // Live visible individual brass cartridges in SCAR window (4) & P90 translucent top mag (16)
    if (magRoundsInstanced && magRoundsTotal > 0) {
      const clampedRatio = Math.max(0, Math.min(1, ammoRatio));
      const visibleCount = Math.round(clampedRatio * magRoundsTotal);
      magRoundsInstanced.count = visibleCount;
      magRoundsInstanced.visible = visibleCount > 0;
    }

    const targetPetal = featureOpen ? 0.52 : 0.06;
    petalAngle = THREE.MathUtils.damp(petalAngle, targetPetal, 8, safeDt);
    animatedPetals.forEach((p) => {
      p.rotation.x = petalAngle;
    });

    animatedRings.forEach((ring, i) => {
      if (opts.weaponId === 'wpn_singularity_cannon') {
        ring.rotation.x += dt * (1.2 + i * 0.55);
        ring.rotation.y += dt * (1.6 - i * 0.35);
      } else {
        ring.rotation.z += dt * (1.8 + i * 0.6);
      }
    });

    const chargeRatio = Math.max(0.15, Math.min(1, ammoRatio));
    if (animatedCore) {
      const pulse = (1.0 + Math.sin(elapsed * 5) * 0.06 + muzzleFlash01 * 0.18) * (0.72 + chargeRatio * 0.28);
      animatedCore.scale.setScalar(opts.weaponId === 'wpn_zatniktel' ? pulse * (0.9 + zatEscalation * 0.18) : pulse);
    }

    if (opts.weaponId === 'wpn_zatniktel') {
      const zCol = zatEscalation === 3 ? '#c084fc' : zatEscalation === 2 ? '#fbbf24' : '#22d3ee';
      energyMat.emissive.set(zCol);
      energyMat.color.set(zCol);
    }
    const magStillMoving = Math.abs(magEject01 - targetEject) > 0.008;
    const petalStillMoving = animatedPetals.length > 0 && Math.abs(petalAngle - targetPetal) > 0.008;
    root.userData.isAnimating =
      magStillMoving ||
      petalStillMoving ||
      reloadAnimTimer > 0 ||
      boltRackTimer > 0 ||
      anyShellActive ||
      recoil01 > 0.015 ||
      muzzleFlash01 > 0.015;
    energyMat.emissiveIntensity = ammoRatio <= 0 ? 0.18 : 0.65 + chargeRatio * 1.6;
  };

  let activeSkinTextures: { map: THREE.Texture; bumpMap: THREE.Texture; roughnessMap: THREE.Texture } | null = null;
  const baseRoughness = primaryMat.roughness;
  const baseMetalness = primaryMat.metalness;
  const baseClearcoat = primaryMat.clearcoat;
  const baseClearcoatRoughness = primaryMat.clearcoatRoughness;
  const baseBumpScale = primaryMat.bumpScale;
  const baseAccentColor = accentMat.color.clone();

  const applySkin = (skinId: WeaponSkinId, wear01: number, patternSeed: number) => {
    if (activeSkinTextures) {
      activeSkinTextures.map.dispose();
      activeSkinTextures.bumpMap.dispose();
      activeSkinTextures.roughnessMap.dispose();
      activeSkinTextures = null;
    }
    const clampedWear = Math.max(0, Math.min(1, wear01));
    if (skinId === 'factory_default' && clampedWear < 0.01) {
      primaryMat.map = bodyPbr.map;
      primaryMat.bumpMap = bodyPbr.bumpMap;
      primaryMat.roughnessMap = bodyPbr.roughnessMap;
      primaryMat.roughness = baseRoughness;
      primaryMat.metalness = baseMetalness;
      primaryMat.clearcoat = baseClearcoat;
      primaryMat.clearcoatRoughness = baseClearcoatRoughness;
      primaryMat.bumpScale = baseBumpScale;
      accentMat.color.copy(baseAccentColor);
      primaryMat.needsUpdate = true;
      return;
    }
    const spec = getWeaponSkinSpec(skinId);
    const texSet = createWeaponSkinTextureSet(skinId, clampedWear, patternSeed, opts.baseColorHex);
    activeSkinTextures = texSet;
    primaryMat.map = texSet.map;
    primaryMat.bumpMap = texSet.bumpMap;
    primaryMat.roughnessMap = texSet.roughnessMap;
    primaryMat.roughness =
      skinId === 'factory_default'
        ? Math.min(0.95, baseRoughness + clampedWear * 0.14)
        : Math.min(0.96, spec.roughness + clampedWear * 0.14);
    primaryMat.metalness =
      skinId === 'factory_default'
        ? baseMetalness
        : spec.isBareMetal
          ? Math.max(0.58, spec.metalness - clampedWear * 0.22)
          : Math.min(0.75, spec.metalness + clampedWear * 0.24);
    primaryMat.clearcoat = Math.max(0, spec.clearcoat * (1 - clampedWear * 0.55));
    primaryMat.clearcoatRoughness = Math.min(0.85, spec.clearcoatRoughness + clampedWear * 0.25);
    primaryMat.bumpScale = spec.bumpScale + clampedWear * 0.0022;
    if (skinId !== 'factory_default') {
      accentMat.color.set(spec.accentHex);
    } else {
      accentMat.color.copy(baseAccentColor);
    }
    primaryMat.needsUpdate = true;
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
    updateAttachments,
    updateVisualState,
    applySkin,
    muzzleWorldHint: [0, standCenterY, 0.55],
  };
}
