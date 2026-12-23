import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { foleySynth } from '../../audio/foleySynth';
import { tagInteractivePart } from '../../export/elysiumSchema';
import {
  AssetInteractiveBridge,
  GeneratedAssetHandle,
  LivestockCowOverlaySnapshot,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { hash01 } from '../../utils/hash';
import {
  COW_ANATOMY_METRICS,
  COW_BREEDS,
  COW_MILKING_METRICS,
  COW_MILKING_SOCKETS,
  COW_PRIMAL_CUTS,
  CowBreedId,
  getPrimalCutById,
  PrimalCutId,
  stepCowMilkingPull,
} from './cowMath';

const BREED_ORDER: CowBreedId[] = ['holstein', 'hereford', 'highland', 'jersey'];

function ensureUnitNormals(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  const nAttr = g.getAttribute('normal');
  const pAttr = g.getAttribute('position');
  if (nAttr && pAttr) {
    for (let i = 0; i < nAttr.count; i++) {
      const nx = nAttr.getX(i);
      const ny = nAttr.getY(i);
      const nz = nAttr.getZ(i);
      const len = Math.hypot(nx, ny, nz);
      if (Number.isFinite(len) && len > 1e-4) {
        nAttr.setXYZ(i, nx / len, ny / len, nz / len);
      } else {
        // Fallback outward radial normal for degenerate pole vertices
        const px = pAttr.getX(i);
        const py = pAttr.getY(i);
        const pz = pAttr.getZ(i);
        const plen = Math.hypot(px, py, pz);
        if (plen > 1e-4) {
          nAttr.setXYZ(i, px / plen, py / plen, pz / plen);
        } else {
          nAttr.setXYZ(i, 0, 1, 0);
        }
      }
    }
    nAttr.needsUpdate = true;
  }
  return g;
}

/**
 * Merges organic & hard-surface parts while PRESERVING smooth vertex normals!
 * Computes smooth normals on each indexed BufferGeometry BEFORE calling `.toNonIndexed()`
 * so the cow's torso, neck, head, udder, and leather saddle render silky-smooth instead of flat-faceted.
 */
function mergeCowParts(
  geos: THREE.BufferGeometry[],
  disposables: Array<{ dispose: () => void }>,
): THREE.BufferGeometry {
  const normalized = geos.map((g) => {
    ensureUnitNormals(g);
    const nonIdx = g.index ? g.toNonIndexed() : g.clone();
    ensureUnitNormals(nonIdx);
    if (!nonIdx.getAttribute('uv')) {
      const count = nonIdx.getAttribute('position').count;
      nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const key of Object.keys(nonIdx.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        nonIdx.deleteAttribute(key);
      }
    }
    g.dispose();
    return nonIdx;
  });

  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  if (!merged) {
    const fb = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    disposables.push(fb);
    return fb;
  }
  // CRITICAL: Do NOT call merged.computeVertexNormals() on non-indexed geometry (that flattens shading!)
  disposables.push(merged);
  return merged;
}

/** Deterministic procedural bovine coat CanvasTexture with balanced Holstein piebald spots, Hereford belly, Highland shag, and Jersey fawn. */
function createCowCoatTexture(
  seed: number,
  breed: CowBreedId,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const spec = COW_BREEDS[breed];
  ctx.fillStyle = spec.baseHex;
  ctx.fillRect(0, 0, size, size);

  if (breed === 'holstein') {
    // Classic bright cream-white dairy coat with 9 well-spaced organic multi-lobe charcoal-black patches (~44% coverage)
    ctx.fillStyle = spec.patchHex;
    const anchors: Array<[number, number, number, number]> = [
      [0.14, 0.24, 58, 44],
      [0.44, 0.18, 66, 48],
      [0.78, 0.26, 62, 46],
      [0.26, 0.56, 60, 44],
      [0.62, 0.52, 68, 50],
      [0.88, 0.62, 46, 38],
      [0.12, 0.82, 48, 36],
      [0.50, 0.84, 54, 38],
      [0.78, 0.86, 42, 32],
    ];
    for (let i = 0; i < anchors.length; i++) {
      const [ax, ay, baseRx, baseRy] = anchors[i];
      const cx = (ax + (hash01(i * 4, seed + 11) - 0.5) * 0.08) * size;
      const cy = (ay + (hash01(i * 4 + 1, seed + 17) - 0.5) * 0.08) * size;
      const rx = baseRx * (0.82 + hash01(i * 4 + 2, seed + 23) * 0.34);
      const ry = baseRy * (0.82 + hash01(i * 4 + 3, seed + 29) * 0.34);
      const rot = hash01(i * 5, seed + 37) * Math.PI;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(rx * 0.44, ry * 0.2, rx * 0.54, ry * 0.52, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-rx * 0.38, -ry * 0.22, rx * 0.42, ry * 0.46, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (breed === 'hereford') {
    // Rich russet coat with crisp cream-white underline & brisket feathering
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#7c2f19');
    grad.addColorStop(0.55, '#993f24');
    grad.addColorStop(0.72, '#a7482a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size * 0.74);

    ctx.fillStyle = spec.patchHex;
    ctx.fillRect(0, size * 0.73, size, size * 0.27);
    for (let i = 0; i < 12; i++) {
      const cx = (i / 12) * size;
      ctx.beginPath();
      ctx.ellipse(cx, size * 0.73, 46, 16 + hash01(i, seed) * 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (breed === 'highland') {
    // Rich layered shaggy copper hair strokes with sunlit amber highlights
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#964b21');
    grad.addColorStop(0.5, '#b2622e');
    grad.addColorStop(1, '#85401b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 560; i++) {
      const x = hash01(i * 2, seed + 5) * size;
      const y = hash01(i * 2 + 1, seed + 7) * size;
      const len = 20 + hash01(i * 3, seed + 13) * 32;
      ctx.strokeStyle =
        i % 3 === 0
          ? 'rgba(84, 36, 12, 0.38)'
          : i % 3 === 1
            ? 'rgba(226, 146, 76, 0.34)'
            : 'rgba(150, 74, 30, 0.26)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + (hash01(i, seed + 19) - 0.5) * 9, y + len * 0.5, x + (hash01(i + 3, seed + 29) - 0.5) * 6, y + len);
      ctx.stroke();
    }
  } else {
    // Jersey warm golden-fawn with darker smoky dorsal saddle shading
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#8f653b');
    grad.addColorStop(0.38, '#c89b66');
    grad.addColorStop(0.78, '#dfb986');
    grad.addColorStop(1, '#e8caa0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  // Subtle fine hair-direction texture across all breeds
  for (let i = 0; i < 280; i++) {
    const x = hash01(i * 7, seed + 61) * size;
    const y = hash01(i * 7 + 1, seed + 67) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(x, y, 1.5, 11);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

/**
 * ANATOMICAL, RIDEABLE & MILKABLE PASTURE COW (`livestock_cow_v1`)
 * - 4 Heritage Breeds (Holstein Black & White, Hereford Red & White, Scottish Highland, Jersey Fawn)
 * - Smooth organic vertex-normal anatomy (sculpted ribcage, tapered dewlap, muscular legs, grounded cloven hooves)
 * - 4 Named Teat Milking Sockets (`MILKING_SOCKET_TEAT_FL/FR/RL/RR`) + `MILKING_PAIL_ANCHOR` + `MILKING_STOOL_ANCHOR`
 * - Interactive Galvanized Steel Milk Pail (rising creamy milk surface) + 3-Legged Wooden Stool + Live Twin Milk Streams!
 * - Sleek Contoured Western Ranch Saddle + Fitted Bridle Halter & Draped Reins + Full VRM 1.0 Riding & Milking Sockets!
 * - Interactive 8-Primal-Cuts Culinary & Anatomical Breakdown (`Chuck`, `Rib`, `Short Loin`, `Sirloin`, `Round`, `Brisket`, `Flank`, `Shank`)
 * - Grounded strictly at y = 0, facing +Z, <= 32 draw calls!
 */
export function buildPastureCowAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const gp = recipe.geometryParams;

  const breedIdx = Math.max(0, Math.min(BREED_ORDER.length - 1, Math.round(gp.cowBreed ?? 0)));
  const breedId: CowBreedId = BREED_ORDER[breedIdx];
  const breed = COW_BREEDS[breedId];

  let saddleMounted = (gp.saddleMounted ?? 1) >= 0.5;
  let primalChartVisible = (gp.primalChartVisible ?? 0) >= 0.5;
  const defaultMilkingOn = breedId === 'holstein' || breedId === 'jersey' ? 1 : 0;
  let milkingStationVisible = (gp.milkingStation ?? defaultMilkingOn) >= 0.5;
  const hornsEnabled = (gp.showHorns ?? (breed.hornDefault ? 1 : 0)) >= 0.5;
  let selectedCutId: PrimalCutId = 'rib';

  // Live pet & dairy milking state
  let happiness01 = 0.85;
  let petsGiven = 0;
  let treatsFed = 0;
  let petJoyTimer = 0;
  let headNodTimer = 0;
  let udderFullness01 = breedId === 'holstein' || breedId === 'jersey' ? 0.88 : 0.72;
  let milkPailLiters = milkingStationVisible ? 2.4 : 0;
  let totalLitersMilked = 0;
  let milkingStreamTimer = 0;
  let lastEvent = `${breed.label} ready — click the udder or Milk Cow to test the 4 teat milking sockets, or mount the Ranch Saddle!`;

  const root = new THREE.Group();
  root.name = 'LivestockCowRoot';

  // --- Shared PBR Materials ---
  const coatTex = createCowCoatTexture(recipe.seed + 17, breedId, disposables);
  const hideMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map: coatTex ?? null,
    roughness: breedId === 'highland' ? 0.9 : 0.74,
    metalness: 0.02,
  });
  const headFaceMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(
      breedId === 'hereford' ? '#f6f3eb' : breedId === 'holstein' ? '#20242b' : breed.baseHex,
    ),
    roughness: breedId === 'highland' ? 0.88 : 0.72,
    metalness: 0.02,
  });
  const headAccentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(
      breedId === 'holstein'
        ? '#f6f4ee'
        : breedId === 'highland'
          ? '#be6d35'
          : breedId === 'hereford'
            ? '#f8f5ee'
            : '#d9b17e',
    ),
    roughness: breedId === 'highland' ? 0.92 : 0.76,
    metalness: 0.01,
  });
  const muzzleMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(breed.muzzleHex),
    roughness: 0.34,
    clearcoat: 0.48,
    clearcoatRoughness: 0.26,
  });
  const udderMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#edb8b4'),
    roughness: 0.56,
    metalness: 0.01,
  });
  const hoofMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#231e1b'),
    roughness: 0.38,
    metalness: 0.08,
  });
  const hornMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e3d4b5'),
    roughness: 0.34,
    clearcoat: 0.36,
  });
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#130f0c'),
    roughness: 0.06,
    clearcoat: 1.0,
  });
  const saddleLeatherMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(breed.saddleLeatherHex),
    roughness: 0.42,
    metalness: 0.06,
    clearcoat: 0.38,
  });
  const blanketMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(breed.blanketHex),
    roughness: 0.88,
    metalness: 0.02,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#dbb054'),
    metalness: 0.9,
    roughness: 0.22,
  });
  const galvanizedSteelMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c8d0d8'),
    metalness: 0.84,
    roughness: 0.28,
    side: THREE.DoubleSide,
  });
  const oakWoodMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9c6b3f'),
    roughness: 0.68,
    metalness: 0.03,
  });
  const milkLiquidMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#fffdf5'),
    emissive: new THREE.Color('#fff9e6'),
    emissiveIntensity: 0.08,
    roughness: 0.14,
    clearcoat: 0.72,
    clearcoatRoughness: 0.12,
  });
  disposables.push(
    hideMat,
    headFaceMat,
    headAccentMat,
    muzzleMat,
    udderMat,
    hoofMat,
    hornMat,
    eyeMat,
    saddleLeatherMat,
    blanketMat,
    brassMat,
    galvanizedSteelMat,
    oakWoodMat,
    milkLiquidMat,
  );

  // --- Tier 0: Sculpted Bovine Barrel Body, Smooth Dewlap, Withers, Rump & 4 Grounded Limbs ---
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'CowBodyAndLegs';

  // Smooth high-res sculpted torso via LatheGeometry rotated along +Z (det = +1)
  const torsoProfile: Array<[number, number]> = [
    [0.002, -0.95], // tailhead rump
    [0.24, -0.89],
    [0.325, -0.73], // muscular hind haunch
    [0.345, -0.45], // loin & deep flank
    [0.365, -0.1], // deep ribcage barrel
    [0.355, 0.22], // heart girth
    [0.335, 0.46], // broad shoulder / chuck
    [0.27, 0.63], // curved chest brisket
    [0.002, 0.7],
  ];
  const torsoGeo = new THREE.LatheGeometry(
    torsoProfile.map(([r, y]) => new THREE.Vector2(r, y)),
    32,
  );
  torsoGeo.rotateX(Math.PI / 2);
  const tPos = torsoGeo.getAttribute('position');
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    let y = tPos.getY(i);
    const z = tPos.getZ(i);
    const sx = x * 0.93;
    y = y > 0 ? y * 0.95 : y * 1.13;
    const withersBump = Math.exp(-Math.pow((z - 0.36) / 0.26, 2)) * (y > 0.08 ? 0.068 : 0);
    const brisketDrop = Math.exp(-Math.pow((z - 0.43) / 0.28, 2)) * (y < -0.1 ? -0.055 : 0);
    const pinBoneLift = Math.exp(-Math.pow((z + 0.76) / 0.2, 2)) * (y > 0.14 ? 0.025 : 0);
    tPos.setXYZ(i, sx, y + 1.0 + withersBump + brisketDrop + pinBoneLift, z);
  }
  torsoGeo.computeVertexNormals();

  const hideParts: THREE.BufferGeometry[] = [torsoGeo];
  const hoofParts: THREE.BufferGeometry[] = [];

  // 4 Sculpted Muscular Legs grounded strictly at y = 0.000
  const legSpecs: Array<{ x: number; z: number; isFront: boolean }> = [
    { x: -0.195, z: 0.4, isFront: true },
    { x: 0.195, z: 0.4, isFront: true },
    { x: -0.205, z: -0.64, isFront: false },
    { x: 0.205, z: -0.64, isFront: false },
  ];

  for (const leg of legSpecs) {
    const sideSign = Math.sign(leg.x);
    // Upper shoulder / muscular hind thigh blend bulb seamlessly fairing leg into torso
    const hipCap = new THREE.SphereGeometry(leg.isFront ? 0.132 : 0.155, 18, 12);
    hipCap.scale(0.88, 1.32, 1.18);
    hipCap.translate(leg.x * 0.86, 0.85, leg.z + (leg.isFront ? -0.015 : 0.03));
    ensureUnitNormals(hipCap);
    hideParts.push(hipCap);

    // Tapered upper limb (forearm / gaskin) angled subtly inward at top so no cylinder lip protrudes
    const upper = new THREE.CylinderGeometry(leg.isFront ? 0.096 : 0.114, 0.066, 0.45, 16);
    upper.rotateZ(sideSign * 0.07);
    upper.rotateX(leg.isFront ? 0.06 : -0.14);
    upper.translate(leg.x * 0.96, 0.67, leg.z + (leg.isFront ? 0.01 : -0.02));
    hideParts.push(upper);

    // Smooth anatomical knee / rear hock joint
    const knee = new THREE.SphereGeometry(0.06, 14, 10);
    knee.scale(0.95, 1.12, 1.1);
    knee.translate(leg.x, 0.455, leg.z + (leg.isFront ? 0.02 : -0.055));
    ensureUnitNormals(knee);
    hideParts.push(knee);

    // Lower cannon bone tapering down to fetlock
    const lower = new THREE.CylinderGeometry(0.05, 0.042, 0.37, 14);
    lower.rotateX(leg.isFront ? -0.03 : 0.09);
    lower.translate(leg.x, 0.265, leg.z + (leg.isFront ? 0.01 : -0.03));
    hideParts.push(lower);

    // Subtle fetlock cushion above cloven hoof
    const fetlock = new THREE.SphereGeometry(0.045, 12, 8);
    fetlock.scale(0.96, 0.85, 1.1);
    fetlock.translate(leg.x, 0.095, leg.z + 0.008);
    ensureUnitNormals(fetlock);
    hideParts.push(fetlock);

    // Grounded Split Cloven Hoof flush at y = 0.000
    const hoofH = 0.088;
    const hoofL = new THREE.CylinderGeometry(0.026, 0.032, hoofH, 12);
    hoofL.scale(0.85, 1, 1.28);
    hoofL.translate(leg.x - 0.019, hoofH * 0.5, leg.z + 0.016);
    ensureUnitNormals(hoofL);
    const hoofR = new THREE.CylinderGeometry(0.026, 0.032, hoofH, 12);
    hoofR.scale(0.85, 1, 1.28);
    hoofR.translate(leg.x + 0.019, hoofH * 0.5, leg.z + 0.016);
    ensureUnitNormals(hoofR);
    hoofParts.push(hoofL, hoofR);
  }

  // Smooth Curved Muscular Neck + Organic Sculpted Dewlap Fold (replaces boxy slab!)
  const neckGeo = new THREE.CylinderGeometry(0.168, 0.255, 0.48, 18);
  neckGeo.rotateX(Math.PI * 0.37);
  neckGeo.translate(0, 1.15, 0.67);
  hideParts.push(neckGeo);

  const dewlapFold = new THREE.SphereGeometry(0.135, 16, 12);
  dewlapFold.scale(0.56, 1.28, 1.48);
  dewlapFold.rotateX(-0.34);
  dewlapFold.translate(0, 0.94, 0.64);
  dewlapFold.computeVertexNormals();
  hideParts.push(dewlapFold);

  const bodyHideMesh = new THREE.Mesh(mergeCowParts(hideParts, disposables), hideMat);
  bodyHideMesh.name = 'CowSculptedTorsoAndLegs';
  bodyHideMesh.castShadow = true;
  bodyHideMesh.receiveShadow = true;
  bodyGroup.add(bodyHideMesh);

  const hoovesMesh = new THREE.Mesh(mergeCowParts(hoofParts, disposables), hoofMat);
  hoovesMesh.name = 'CowClovenHooves';
  hoovesMesh.castShadow = true;
  hoovesMesh.receiveShadow = true;
  bodyGroup.add(hoovesMesh);

  // Classic Leather Neck Collar + Swaying Cast-Brass Alpine Cowbell
  const collarGeo = new THREE.TorusGeometry(0.205, 0.022, 10, 24);
  collarGeo.scale(0.88, 1.14, 1.0);
  collarGeo.rotateX(0.42);
  collarGeo.translate(0, 1.13, 0.72);
  ensureUnitNormals(collarGeo);
  disposables.push(collarGeo);
  const collarMesh = new THREE.Mesh(collarGeo, saddleLeatherMat);
  collarMesh.name = 'CowLeatherCollar';
  collarMesh.castShadow = true;
  bodyGroup.add(collarMesh);

  const bellPivot = new THREE.Group();
  bellPivot.name = 'CowBrassBellPivot';
  bellPivot.position.set(0, 0.915, 0.81);
  const bellParts: THREE.BufferGeometry[] = [];
  const bellRing = new THREE.TorusGeometry(0.018, 0.0045, 8, 14);
  bellRing.translate(0, -0.012, 0);
  bellParts.push(bellRing);
  const bellBody = new THREE.CylinderGeometry(0.028, 0.044, 0.072, 14);
  bellBody.scale(1.18, 1, 0.78);
  bellBody.translate(0, -0.056, 0);
  bellBody.computeVertexNormals();
  bellParts.push(bellBody);
  const bellClapper = new THREE.SphereGeometry(0.012, 10, 8);
  bellClapper.translate(0, -0.094, 0);
  bellParts.push(bellClapper);
  const bellMesh = new THREE.Mesh(mergeCowParts(bellParts, disposables), brassMat);
  bellMesh.name = 'CowBrassBell';
  bellMesh.castShadow = true;
  bellPivot.add(bellMesh);
  bodyGroup.add(bellPivot);

  // --- Tier 0B: Sculpted 4-Quarter Dairy Udder (`CowUdderPivot`) + 4 Named Milking Sockets ---
  const udderPivot = new THREE.Group();
  udderPivot.name = 'CowUdderPivot';
  const [ux, uy, uz] = COW_MILKING_METRICS.udderCenter;
  udderPivot.position.set(ux, uy, uz);

  const udderParts: THREE.BufferGeometry[] = [];
  // Plump 4-quarter dairy udder lobes for smooth anatomical form
  const udderMain = new THREE.SphereGeometry(0.148, 20, 14);
  udderMain.scale(0.98, 0.72, 1.18);
  udderMain.computeVertexNormals();
  udderParts.push(udderMain);

  for (const sock of COW_MILKING_SOCKETS) {
    const lx = sock.position[0] - ux;
    const lz = sock.position[2] - uz;
    // Quarter swell above each teat
    const quarter = new THREE.SphereGeometry(0.072, 14, 10);
    quarter.scale(0.95, 0.85, 1.05);
    quarter.translate(lx * 0.92, -0.042, lz * 0.88);
    quarter.computeVertexNormals();
    udderParts.push(quarter);

    // Tapered rounded milking teat extending down to exact socket position
    const teatShaft = new THREE.CylinderGeometry(0.0145, 0.0105, 0.072, 12);
    teatShaft.translate(lx, -0.088, lz);
    udderParts.push(teatShaft);

    const teatTip = new THREE.SphereGeometry(0.0105, 10, 8);
    teatTip.translate(lx, -0.123, lz);
    udderParts.push(teatTip);
  }
  const udderMesh = new THREE.Mesh(mergeCowParts(udderParts, disposables), udderMat);
  udderMesh.name = 'CowUdder';
  udderMesh.castShadow = true;
  udderMesh.receiveShadow = true;
  udderPivot.add(udderMesh);

  // Attach explicit named 3D Milking Socket nodes right onto the udder teats (exported in GLB!)
  for (const sock of COW_MILKING_SOCKETS) {
    const socketNode = new THREE.Object3D();
    socketNode.name = sock.nodeName;
    socketNode.position.set(
      sock.position[0] - ux,
      sock.position[1] - uy,
      sock.position[2] - uz,
    );
    socketNode.userData.milkingSocket = {
      teatId: sock.teatId,
      label: sock.label,
      side: sock.side,
      flowRateLps: Number(((breed.dailyYieldLiters / 32) * 0.085).toFixed(3)),
      acceptedAttachments: ['milker_claw_cup', 'vrm_hand_pinch', 'milk_pail_target'],
    };
    udderPivot.add(socketNode);
  }

  tagInteractivePart(udderPivot, {
    partId: 'cow_dairy_udder_sockets',
    label: `${breed.label} Dairy Udder (4 Milking Sockets)`,
    roleSummary: 'Interactive 4-teat dairy udder — click to milk fresh cream straight into the galvanized milk pail!',
    materialSpec: `4 named teat sockets (MILKING_SOCKET_TEAT_FL/FR/RL/RR) + MILKING_PAIL_ANCHOR`,
    loadOrRatingSpec: `${breed.dailyYieldLiters} L/day · ${breed.butterfatPct.toFixed(1)}% butterfat`,
    proceduralGeometryNote: 'Smooth 4-quarter dairy udder with tapered teats and explicit GLB socket nodes for VRM hands or milking-claw cups.',
    realWorldMechanismNote: 'Healthy dairy cattle produce warm milk across four independent quarters; gentle alternating pulls stimulate smooth letdown.',
    joint: {
      jointId: 'cow_udder_milk_pull',
      kind: 'slide',
      axis: [0, -1, 0],
      pivotLocal: [ux, uy, uz],
      minLimit: 0,
      maxLimit: 1,
      currentValue: udderFullness01,
      dispatchActionId: 'cow_milk',
      actionLabel: 'Milk Cow (Squeeze Teats)',
    },
  });
  bodyGroup.add(udderPivot);

  // Named floor anchors for Milk Pail & Milking Stool (always present in GLB hierarchy!)
  const pailAnchorNode = new THREE.Object3D();
  pailAnchorNode.name = 'MILKING_PAIL_ANCHOR';
  pailAnchorNode.position.set(...COW_MILKING_METRICS.pailAnchor);
  pailAnchorNode.userData.milkingSocket = {
    kind: 'pail_floor_anchor',
    diameterM: COW_MILKING_METRICS.pailTopRadiusM * 2,
    heightM: COW_MILKING_METRICS.pailHeightM,
    capacityLiters: COW_MILKING_METRICS.pailCapacityLiters,
  };
  bodyGroup.add(pailAnchorNode);

  const stoolAnchorNode = new THREE.Object3D();
  stoolAnchorNode.name = 'MILKING_STOOL_ANCHOR';
  stoolAnchorNode.position.set(...COW_MILKING_METRICS.stoolAnchor);
  stoolAnchorNode.rotation.y = -Math.PI / 2;
  stoolAnchorNode.userData.milkingSocket = {
    kind: 'milker_stool_anchor',
    seatHeightM: COW_MILKING_METRICS.stoolSeatHeightM,
    facingAxis: '-X',
  };
  bodyGroup.add(stoolAnchorNode);

  root.add(bodyGroup);

  // --- Tier 1: Articulated Head Pivot (`CowHeadPivot`) with Blaze/Dossan, Pink Inner Ears, Bridle Halter & Horns ---
  const headPivot = new THREE.Group();
  headPivot.name = 'CowHeadPivot';
  headPivot.position.set(0, 1.24, 0.84);

  const skullParts: THREE.BufferGeometry[] = [];
  const cranium = new THREE.SphereGeometry(0.148, 20, 14);
  cranium.scale(0.95, 0.96, 1.32);
  cranium.rotateX(0.25);
  cranium.translate(0, 0.045, 0.13);
  cranium.computeVertexNormals();
  skullParts.push(cranium);

  const foreheadPoll = new THREE.SphereGeometry(0.108, 16, 12);
  foreheadPoll.scale(1.12, 0.72, 0.94);
  foreheadPoll.translate(0, 0.128, 0.082);
  foreheadPoll.computeVertexNormals();
  skullParts.push(foreheadPoll);

  const bridge = new THREE.CylinderGeometry(0.088, 0.12, 0.285, 18);
  bridge.scale(1.02, 1.0, 0.88);
  bridge.rotateX(Math.PI * 0.58);
  bridge.translate(0, -0.044, 0.27);
  bridge.computeVertexNormals();
  skullParts.push(bridge);

  const lowerJaw = new THREE.SphereGeometry(0.098, 14, 10);
  lowerJaw.scale(0.92, 0.74, 1.48);
  lowerJaw.rotateX(0.28);
  lowerJaw.translate(0, -0.058, 0.18);
  lowerJaw.computeVertexNormals();
  skullParts.push(lowerJaw);

  for (const side of [-1, 1]) {
    const ear = new THREE.SphereGeometry(0.08, 14, 10);
    ear.scale(1.68, 0.45, 0.64);
    ear.rotateZ(side * -0.14);
    ear.rotateY(side * -0.2);
    ear.translate(side * 0.198, 0.112, 0.058);
    ear.computeVertexNormals();
    skullParts.push(ear);
  }
  const skullMesh = new THREE.Mesh(mergeCowParts(skullParts, disposables), headFaceMat);
  skullMesh.name = 'CowHeadAndEars';
  skullMesh.castShadow = true;
  headPivot.add(skullMesh);

  // Breed-defining Head Accent: Holstein white diamond forehead blaze OR Highland shaggy forehead fringe ("dossan")!
  const accentParts: THREE.BufferGeometry[] = [];
  if (breedId === 'highland') {
    for (let i = -2; i <= 2; i++) {
      const lock = new THREE.ConeGeometry(0.036, 0.155, 8);
      lock.rotateX(Math.PI + 0.34);
      lock.rotateZ(i * 0.12);
      lock.translate(i * 0.038, 0.11 - Math.abs(i) * 0.01, 0.215 - Math.abs(i) * 0.015);
      lock.computeVertexNormals();
      accentParts.push(lock);
    }
  } else {
    // Classic diamond forehead blaze resting cleanly atop nasal bridge
    const blaze = new THREE.SphereGeometry(0.062, 14, 10);
    blaze.scale(0.64, 1.32, 0.36);
    blaze.rotateX(-0.56);
    blaze.translate(0, 0.045, 0.268);
    ensureUnitNormals(blaze);
    accentParts.push(blaze);
  }
  const headAccentMesh = new THREE.Mesh(mergeCowParts(accentParts, disposables), headAccentMat);
  headAccentMesh.name = 'CowHeadAccent';
  headAccentMesh.castShadow = true;
  headPivot.add(headAccentMesh);

  // Soft sculpted damp bovine muzzle pad + warm inner ear linings merged (1 draw call!)
  const muzzleAndInnerEarParts: THREE.BufferGeometry[] = [];
  const muzzleGeo = new THREE.SphereGeometry(0.112, 20, 14);
  muzzleGeo.scale(1.06, 0.72, 0.78);
  muzzleGeo.rotateX(0.24);
  muzzleGeo.translate(0, -0.108, 0.398);
  muzzleGeo.computeVertexNormals();
  muzzleAndInnerEarParts.push(muzzleGeo);

  for (const side of [-1, 1]) {
    const innerEar = new THREE.SphereGeometry(0.056, 12, 8);
    innerEar.scale(1.48, 0.34, 0.46);
    innerEar.rotateZ(side * -0.14);
    innerEar.rotateY(side * -0.2);
    innerEar.translate(side * 0.198, 0.106, 0.088);
    innerEar.computeVertexNormals();
    muzzleAndInnerEarParts.push(innerEar);
  }
  const muzzleMesh = new THREE.Mesh(mergeCowParts(muzzleAndInnerEarParts, disposables), muzzleMat);
  muzzleMesh.name = 'CowMuzzle';
  muzzleMesh.castShadow = true;
  headPivot.add(muzzleMesh);

  // Glossy dark expressive eyes + sculpted oval nostrils merged
  const darkFaceParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.026, 14, 10);
    eye.translate(side * 0.124, 0.052, 0.188);
    darkFaceParts.push(eye);

    const nostril = new THREE.SphereGeometry(0.0175, 10, 8);
    nostril.scale(1.24, 0.7, 0.55);
    nostril.rotateZ(side * -0.25);
    nostril.translate(side * 0.054, -0.098, 0.472);
    nostril.computeVertexNormals();
    darkFaceParts.push(nostril);
  }
  const eyesNostrilsMesh = new THREE.Mesh(mergeCowParts(darkFaceParts, disposables), eyeMat);
  eyesNostrilsMesh.name = 'CowEyesAndNostrils';
  headPivot.add(eyesNostrilsMesh);

  // Fitted Leather Bridle Halter on HeadPivot (toggles cleanly with Ranch Saddle!)
  const halterParts: THREE.BufferGeometry[] = [];
  const noseband = new THREE.TorusGeometry(0.106, 0.012, 8, 20);
  noseband.scale(1.04, 0.86, 1.0);
  noseband.rotateX(0.32);
  noseband.translate(0, -0.068, 0.335);
  noseband.computeVertexNormals();
  halterParts.push(noseband);

  const crownStrap = new THREE.TorusGeometry(0.135, 0.012, 8, 20);
  crownStrap.scale(1.02, 0.94, 1.0);
  crownStrap.rotateX(0.25);
  crownStrap.translate(0, 0.045, 0.085);
  crownStrap.computeVertexNormals();
  halterParts.push(crownStrap);

  for (const side of [-1, 1]) {
    const cheekCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.125, 0.055, 0.085),
      new THREE.Vector3(side * 0.122, -0.01, 0.21),
      new THREE.Vector3(side * 0.108, -0.072, 0.335),
    ]);
    halterParts.push(new THREE.TubeGeometry(cheekCurve, 10, 0.01, 8, false));
  }
  const halterMesh = new THREE.Mesh(mergeCowParts(halterParts, disposables), saddleLeatherMat);
  halterMesh.name = 'CowHeadHalter';
  halterMesh.castShadow = true;
  halterMesh.visible = saddleMounted;
  headPivot.add(halterMesh);

  // Toggleable sweeping keratin horns (wider majestic sweep on Highland!)
  const hornParts: THREE.BufferGeometry[] = [];
  const hornSpread = breedId === 'highland' ? 0.36 : 0.22;
  for (const side of [-1, 1]) {
    const hCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.088, 0.158, 0.062),
      new THREE.Vector3(side * (0.12 + hornSpread * 0.55), 0.218, 0.082),
      new THREE.Vector3(side * (0.14 + hornSpread), 0.305, 0.142),
    ]);
    hornParts.push(new THREE.TubeGeometry(hCurve, 14, breedId === 'highland' ? 0.022 : 0.018, 10, false));
    const tipCap = new THREE.SphereGeometry(breedId === 'highland' ? 0.02 : 0.016, 8, 6);
    tipCap.translate(side * (0.14 + hornSpread), 0.305, 0.142);
    hornParts.push(tipCap);
  }
  const hornsMesh = new THREE.Mesh(mergeCowParts(hornParts, disposables), hornMat);
  hornsMesh.name = 'CowHorns';
  hornsMesh.castShadow = true;
  hornsMesh.visible = hornsEnabled;
  headPivot.add(hornsMesh);

  tagInteractivePart(headPivot, {
    partId: 'cow_head_pet_zone',
    label: `${breed.label} Head & Muzzle (Pet Friendly!)`,
    roleSummary: 'Gentle bovine head — click to give pets and chin scratches, or feed a treat.',
    materialSpec: `${breed.label} hide + glossy damp muzzle (roughness 0.34) + curved keratin horns`,
    loadOrRatingSpec: `~${breed.weightKg} kg adult weight · calm ranch pet companion`,
    proceduralGeometryNote: 'Articulated `CowHeadPivot` with fitted leather halter, breed blaze/dossan accent, and smooth Catmull-Rom horns.',
    realWorldMechanismNote: 'Cattle have wide-set panoramic eyes (~330° field of view) and calm social bonds when scratched behind the ears and under the chin.',
    joint: {
      jointId: 'cow_head_nod',
      kind: 'hinge',
      axis: [1, 0, 0],
      pivotLocal: [0, 1.24, 0.84],
      minLimit: -0.35,
      maxLimit: 0.35,
      currentValue: 0,
      dispatchActionId: 'cow_pet',
      actionLabel: 'Pet Cow (Chin Scratch)',
    },
  });
  root.add(headPivot);

  // --- Tier 2: Animated Swishing Tufted Tail (`CowTailPivot`) ---
  const tailPivot = new THREE.Group();
  tailPivot.name = 'CowTailPivot';
  tailPivot.position.set(0, 1.15, -0.92);

  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.22, -0.06),
    new THREE.Vector3(0, -0.52, -0.08),
    new THREE.Vector3(0, -0.7, -0.05),
  ]);
  const tailShaft = new THREE.TubeGeometry(tailCurve, 14, 0.019, 10, false);
  const tailTuft = new THREE.ConeGeometry(0.044, 0.165, 12);
  tailTuft.rotateX(Math.PI);
  tailTuft.translate(0, -0.76, -0.05);
  const tailMesh = new THREE.Mesh(mergeCowParts([tailShaft, tailTuft], disposables), headFaceMat);
  tailMesh.name = 'CowTuftedTail';
  tailMesh.castShadow = true;
  tailPivot.add(tailMesh);
  root.add(tailPivot);

  // --- Tier 3: Sleek Contoured Western Pet Ranch Saddle (`CowSaddlePivot`) + Naturally Draped Reins ---
  const saddlePivot = new THREE.Group();
  saddlePivot.name = 'CowSaddlePivot';
  saddlePivot.position.set(0, COW_ANATOMY_METRICS.saddleSeatY, COW_ANATOMY_METRICS.saddleSeatZ);

  // Woven ranch saddle blanket hugging the back & ribcage
  const blanketGeo = new THREE.CylinderGeometry(0.376, 0.386, 0.64, 24, 1, true, -Math.PI * 0.42, Math.PI * 0.84);
  blanketGeo.rotateZ(Math.PI / 2);
  blanketGeo.rotateY(Math.PI / 2);
  blanketGeo.translate(0, -0.36, 0);
  ensureUnitNormals(blanketGeo);
  disposables.push(blanketGeo);
  const blanketMesh = new THREE.Mesh(blanketGeo, blanketMat);
  blanketMesh.name = 'WovenSaddleBlanket';
  blanketMesh.castShadow = true;
  saddlePivot.add(blanketMesh);

  // Sleek low-profile Western Ranch Saddle (lower sculpted cantle/pommel, clean skirts, naturally draped curved reins!)
  const leatherParts: THREE.BufferGeometry[] = [];
  const seatPan = new THREE.SphereGeometry(0.215, 18, 12);
  seatPan.scale(0.92, 0.2, 1.18);
  seatPan.translate(0, -0.004, -0.015);
  seatPan.computeVertexNormals();
  leatherParts.push(seatPan);

  // Low contoured cantle lip (realistic Western silhouette, never a tall basket handle)
  const cantle = new THREE.TorusGeometry(0.162, 0.032, 10, 20, Math.PI);
  cantle.scale(1.0, 0.52, 0.88);
  cantle.rotateX(-0.42);
  cantle.translate(0, 0.012, -0.2);
  cantle.computeVertexNormals();
  leatherParts.push(cantle);

  // Sculpted pommel swell fork
  const pommel = new THREE.TorusGeometry(0.145, 0.038, 10, 20, Math.PI);
  pommel.scale(1.0, 0.58, 0.9);
  pommel.rotateX(0.24);
  pommel.translate(0, 0.012, 0.175);
  pommel.computeVertexNormals();
  leatherParts.push(pommel);

  const hornStem = new THREE.CylinderGeometry(0.022, 0.032, 0.088, 14);
  hornStem.translate(0, 0.118, 0.195);
  leatherParts.push(hornStem);

  for (const side of [-1, 1]) {
    // Sleek contoured leather skirt hugging the saddle blanket
    const skirt = new THREE.SphereGeometry(0.155, 14, 10);
    skirt.scale(0.14, 0.85, 1.28);
    skirt.rotateZ(side * 0.3);
    skirt.translate(side * 0.305, -0.105, -0.02);
    skirt.computeVertexNormals();
    leatherParts.push(skirt);

    // Flat leather stirrup fender strap hanging straight toward brass stirrup
    const fender = new THREE.CylinderGeometry(0.048, 0.034, 0.42, 12);
    fender.scale(0.28, 1, 1.2);
    fender.rotateZ(side * 0.11);
    fender.translate(side * 0.355, -0.245, 0.03);
    fender.computeVertexNormals();
    leatherParts.push(fender);

    // Smooth naturally draping curved leather reins sweeping from saddle horn to head halter rings!
    const reinCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.045, 0.145, 0.2),
      new THREE.Vector3(side * 0.18, -0.04, 0.48),
      new THREE.Vector3(side * 0.19, -0.12, 0.78),
      new THREE.Vector3(side * 0.115, -0.2, 1.07),
    ]);
    leatherParts.push(new THREE.TubeGeometry(reinCurve, 16, 0.0085, 8, false));
  }

  // Belly cinch girth strap
  const cinch = new THREE.TorusGeometry(0.376, 0.02, 10, 26);
  cinch.translate(0, -0.37, 0.08);
  leatherParts.push(cinch);

  const saddleLeatherMesh = new THREE.Mesh(mergeCowParts(leatherParts, disposables), saddleLeatherMat);
  saddleLeatherMesh.name = 'WesternLeatherSaddle';
  saddleLeatherMesh.castShadow = true;
  saddlePivot.add(saddleLeatherMesh);

  // Brass Saddle Horn Cap + Dual Stirrup Irons + Halter Cheek Rings
  const brassParts: THREE.BufferGeometry[] = [];
  const hornCap = new THREE.CylinderGeometry(0.042, 0.03, 0.02, 14);
  hornCap.translate(0, 0.165, 0.205);
  brassParts.push(hornCap);
  for (const side of [-1, 1]) {
    const stirrup = new THREE.TorusGeometry(0.056, 0.011, 10, 16);
    stirrup.rotateY(Math.PI / 2);
    stirrup.translate(side * 0.38, -0.49, 0.04);
    brassParts.push(stirrup);

    const cheekRing = new THREE.TorusGeometry(0.018, 0.0045, 8, 12);
    cheekRing.rotateY(Math.PI / 2);
    cheekRing.translate(side * 0.116, -0.205, 1.08);
    brassParts.push(cheekRing);
  }
  const brassMesh = new THREE.Mesh(mergeCowParts(brassParts, disposables), brassMat);
  brassMesh.name = 'SaddleBrassStirrupsAndHorn';
  saddlePivot.add(brassMesh);

  tagInteractivePart(saddlePivot, {
    partId: 'cow_pet_ranch_saddle',
    label: 'Western Pet Ranch Saddle & Stirrups (VRM Mount)',
    roleSummary: 'Full VRM 1.0 rideable saddle mount with pommel hand grips, draped reins, and brass stirrup footrests.',
    materialSpec: 'Oiled saddle leather (roughness 0.42) + woven wool blanket + cast brass stirrups',
    loadOrRatingSpec: 'VRM 1.0 Rider Mount (`sit_bone`, dual hand grips, dual stirrups, gaze target)',
    proceduralGeometryNote: 'Contoured `CowSaddlePivot` seated over the thoracic ribs at 1.38m height with Catmull-Rom draped reins and fitted halter.',
    realWorldMechanismNote: 'Distributes a rider’s weight comfortably over the broad thoracic ribcage right behind the cow’s withers.',
    joint: {
      jointId: 'cow_saddle_toggle',
      kind: 'slide',
      axis: [0, 1, 0],
      pivotLocal: [0, COW_ANATOMY_METRICS.saddleSeatY, COW_ANATOMY_METRICS.saddleSeatZ],
      minLimit: 0,
      maxLimit: 1,
      currentValue: saddleMounted ? 1 : 0,
      recipeParamKey: 'saddleMounted',
      dispatchActionId: 'cow_toggle_saddle',
      actionLabel: 'Mount / Remove Ranch Saddle',
    },
  });
  saddlePivot.visible = saddleMounted;
  root.add(saddlePivot);

  // --- Tier 3B: Interactive Dairy Milking Station (`CowMilkingStationPivot`: Galvanized Pail + Rising Milk + Stool + Twin Streams) ---
  const milkingStationPivot = new THREE.Group();
  milkingStationPivot.name = 'CowMilkingStationPivot';

  const [px, , pz] = COW_MILKING_METRICS.pailAnchor;
  const pailH = COW_MILKING_METRICS.pailHeightM;
  const pailTopR = COW_MILKING_METRICS.pailTopRadiusM;
  const pailBotR = COW_MILKING_METRICS.pailBottomRadiusM;

  // 1. Galvanized Steel Milk Pail (true open bucket wall + base + rolled rim + arched bail handle, grounded flush at y = 0.000)
  const pailParts: THREE.BufferGeometry[] = [];
  const pailOuterWall = new THREE.CylinderGeometry(pailTopR, pailBotR, pailH, 24, 1, true);
  pailOuterWall.translate(px, pailH * 0.5, pz);
  pailParts.push(pailOuterWall);

  const pailBottom = new THREE.CylinderGeometry(pailBotR, pailBotR, 0.012, 24);
  pailBottom.translate(px, 0.006, pz);
  pailParts.push(pailBottom);

  const pailRim = new THREE.TorusGeometry(pailTopR, 0.0075, 10, 28);
  pailRim.rotateX(Math.PI / 2);
  pailRim.translate(px, pailH, pz);
  pailParts.push(pailRim);

  // Twin side bail ears + arched wire bail handle resting gently to the side so milk streams never clip it!
  for (const side of [-1, 1]) {
    const ear = new THREE.CylinderGeometry(0.012, 0.012, 0.024, 8);
    ear.rotateZ(Math.PI / 2);
    ear.translate(px + side * (pailTopR + 0.004), pailH - 0.014, pz);
    pailParts.push(ear);
  }
  const bailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(px - pailTopR, pailH - 0.014, pz),
    new THREE.Vector3(px - pailTopR * 0.86, pailH + 0.065, pz + 0.115),
    new THREE.Vector3(px, pailH + 0.095, pz + 0.155),
    new THREE.Vector3(px + pailTopR * 0.86, pailH + 0.065, pz + 0.115),
    new THREE.Vector3(px + pailTopR, pailH - 0.014, pz),
  ]);
  pailParts.push(new THREE.TubeGeometry(bailCurve, 18, 0.0045, 8, false));

  const pailMesh = new THREE.Mesh(mergeCowParts(pailParts, disposables), galvanizedSteelMat);
  pailMesh.name = 'CowMilkPail';
  pailMesh.castShadow = true;
  pailMesh.receiveShadow = true;
  milkingStationPivot.add(pailMesh);

  // 2. Rising Creamy Milk Liquid Surface inside the Pail
  const milkDiscGeo = new THREE.CylinderGeometry(1, 0.96, 0.018, 22);
  disposables.push(milkDiscGeo);
  const milkSurfaceMesh = new THREE.Mesh(milkDiscGeo, milkLiquidMat);
  milkSurfaceMesh.name = 'CowMilkLiquidSurface';
  milkSurfaceMesh.position.set(px, 0.024, pz);
  milkSurfaceMesh.scale.set(pailBotR * 0.9, 1, pailBotR * 0.9);
  milkingStationPivot.add(milkSurfaceMesh);

  // 3. 3-Legged Wooden Milking Stool grounded flush at y = 0.000 beside the right flank
  const [sx, , sz] = COW_MILKING_METRICS.stoolAnchor;
  const stoolH = COW_MILKING_METRICS.stoolSeatHeightM;
  const stoolParts: THREE.BufferGeometry[] = [];
  const stoolSeat = new THREE.CylinderGeometry(0.138, 0.132, 0.032, 22);
  stoolSeat.translate(sx, stoolH - 0.016, sz);
  stoolParts.push(stoolSeat);

  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + 0.35;
    const topX = sx + Math.cos(ang) * 0.082;
    const topZ = sz + Math.sin(ang) * 0.082;
    const botX = sx + Math.cos(ang) * 0.125;
    const botZ = sz + Math.sin(ang) * 0.125;
    const legCurve = new THREE.LineCurve3(
      new THREE.Vector3(botX, 0.002, botZ),
      new THREE.Vector3(topX, stoolH - 0.024, topZ),
    );
    stoolParts.push(new THREE.TubeGeometry(legCurve, 2, 0.015, 10, false));
    // Foot cap flush at y = 0.000
    const footCap = new THREE.CylinderGeometry(0.0155, 0.016, 0.006, 10);
    footCap.translate(botX, 0.003, botZ);
    stoolParts.push(footCap);
  }
  const stoolMesh = new THREE.Mesh(mergeCowParts(stoolParts, disposables), oakWoodMat);
  stoolMesh.name = 'CowMilkingStool';
  stoolMesh.castShadow = true;
  stoolMesh.receiveShadow = true;
  milkingStationPivot.add(stoolMesh);

  // 4. Live Twin Milk Stream Jets + Froth Splash Ripple (centered at pailAnchor so pulse scaling stays dead-center inside pail!)
  const streamParts: THREE.BufferGeometry[] = [];
  for (const sock of [COW_MILKING_SOCKETS[0], COW_MILKING_SOCKETS[3]]) {
    const [tx, ty, tz] = sock.position;
    const streamTopY = ty;
    const streamBotY = 0.08;
    const jetCurve = new THREE.LineCurve3(
      new THREE.Vector3(tx - px, streamTopY, tz - pz),
      new THREE.Vector3((tx - px) * 0.45, streamBotY, (tz - pz) * 0.45),
    );
    streamParts.push(new THREE.TubeGeometry(jetCurve, 4, 0.0052, 8, false));
  }
  const milkStreamsMesh = new THREE.Mesh(mergeCowParts(streamParts, disposables), milkLiquidMat);
  milkStreamsMesh.name = 'CowMilkStreams';
  milkStreamsMesh.position.set(px, 0, pz);
  milkStreamsMesh.visible = false;
  milkingStationPivot.add(milkStreamsMesh);

  const splashRingGeo = new THREE.TorusGeometry(0.048, 0.006, 8, 20);
  splashRingGeo.rotateX(Math.PI / 2);
  disposables.push(splashRingGeo);
  const milkSplashMesh = new THREE.Mesh(splashRingGeo, milkLiquidMat);
  milkSplashMesh.name = 'CowMilkSplashRing';
  milkSplashMesh.position.set(px, 0.06, pz);
  milkSplashMesh.visible = false;
  milkingStationPivot.add(milkSplashMesh);

  tagInteractivePart(milkingStationPivot, {
    partId: 'cow_milking_station',
    label: 'Galvanized Milk Pail & Wooden Milking Stool',
    roleSummary: '12L galvanized dairy milk pail + 3-legged oak milking stool snapped to MILKING_PAIL_ANCHOR & MILKING_STOOL_ANCHOR.',
    materialSpec: 'Brushed galvanized steel pail (metalness 0.84) + warm oak stool + rising creamy milk level',
    loadOrRatingSpec: `12.0 L pail capacity · VRM milking seat & pinch hand sockets aligned`,
    proceduralGeometryNote: 'True open-cavity pail with live milk-level disc and alternating twin teat milk streams.',
    realWorldMechanismNote: 'Classic hand-milking ergonomics place the milker on the cow’s right flank with the bucket centered beneath all four teats.',
    joint: {
      jointId: 'cow_milk_from_pail',
      kind: 'slide',
      axis: [0, 1, 0],
      pivotLocal: [px, 0.14, pz],
      minLimit: 0,
      maxLimit: 1,
      currentValue: milkPailLiters / COW_MILKING_METRICS.pailCapacityLiters,
      dispatchActionId: 'cow_milk',
      actionLabel: 'Milk Into Pail',
    },
  });
  milkingStationPivot.visible = milkingStationVisible;
  root.add(milkingStationPivot);

  // --- Tier 4: Interactive 8-Zone Primal Cuts Educational Overlay (`CowPrimalCutsChart`) ---
  const primalGroup = new THREE.Group();
  primalGroup.name = 'CowPrimalCutsChart';
  const primalZoneMeshes = new Map<PrimalCutId, { mesh: THREE.Mesh; mat: THREE.MeshPhysicalMaterial }>();

  for (const cut of COW_PRIMAL_CUTS) {
    const [zsx, zsy, zsz] = cut.zoneSize;
    const [cx, cy, cz] = cut.zoneCenter;
    const zoneGeo = new THREE.SphereGeometry(0.5, 20, 14);
    zoneGeo.scale(zsx * 0.98, zsy * 0.96, zsz * 0.94);
    ensureUnitNormals(zoneGeo);
    disposables.push(zoneGeo);
    const zoneMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(cut.colorHex),
      emissive: new THREE.Color(cut.colorHex),
      emissiveIntensity: cut.id === selectedCutId ? 0.48 : 0.06,
      roughness: 0.28,
      transparent: true,
      opacity: cut.id === selectedCutId ? 0.46 : 0.15,
      depthWrite: false,
    });
    disposables.push(zoneMat);

    const zMesh = new THREE.Mesh(zoneGeo, zoneMat);
    zMesh.name = `PrimalCutZone_${cut.id}`;
    zMesh.position.set(cx, cy, cz);

    tagInteractivePart(zMesh, {
      partId: `cow_primal_${cut.id}`,
      label: `Primal Cut: ${cut.label}`,
      roleSummary: `${cut.retailCuts} (${cut.tenderness})`,
      materialSpec: cut.anatomicalRegion,
      loadOrRatingSpec: `Best Cooking: ${cut.bestCookingMethod}`,
      proceduralGeometryNote: `Color-coded anatomical zone mapped to exact real-world bovine skeletal landmarks (${cut.shortLabel}).`,
      realWorldMechanismNote: cut.culinaryNote,
      joint: {
        jointId: `select_primal_${cut.id}`,
        kind: 'slide',
        axis: [0, 1, 0],
        pivotLocal: [cx, cy, cz],
        minLimit: 0,
        maxLimit: 1,
        currentValue: cut.id === selectedCutId ? 1 : 0,
        dispatchActionId: `cow_select_cut:${cut.id}`,
        actionLabel: `Inspect ${cut.shortLabel} Cuts`,
      },
    });

    primalGroup.add(zMesh);
    primalZoneMeshes.set(cut.id, { mesh: zMesh, mat: zoneMat });
  }
  primalGroup.visible = primalChartVisible;
  root.add(primalGroup);

  // --- Full 10-Socket VRM 1.0 Anchor Manifest (6 Rideable Saddle Mount Sockets + 4 Dairy Milking Sockets!) ---
  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'cow_rider_sit_bone',
      role: 'sit_bone',
      occupant: 'rider',
      vrmBone: 'hips',
      label: 'Western Saddle Rider Seat',
      gripPose: 'seated',
      position: [0, COW_ANATOMY_METRICS.saddleSeatY + 0.04, COW_ANATOMY_METRICS.saddleSeatZ - 0.02],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'cow_rider_hand_grip_l',
      role: 'hand_grip_l',
      occupant: 'rider',
      vrmBone: 'leftHand',
      label: 'Saddle Horn / Left Rein Grip',
      gripPose: 'power_grip',
      position: [-0.08, COW_ANATOMY_METRICS.saddleSeatY + 0.17, COW_ANATOMY_METRICS.saddleSeatZ + 0.2],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'cow_rider_hand_grip_r',
      role: 'hand_grip_r',
      occupant: 'rider',
      vrmBone: 'rightHand',
      label: 'Saddle Horn / Right Rein Grip',
      gripPose: 'power_grip',
      position: [0.08, COW_ANATOMY_METRICS.saddleSeatY + 0.17, COW_ANATOMY_METRICS.saddleSeatZ + 0.2],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'cow_rider_foot_rest_l',
      role: 'foot_rest_l',
      occupant: 'rider',
      vrmBone: 'leftFoot',
      label: 'Left Brass Stirrup',
      gripPose: 'mount',
      position: [-0.38, COW_ANATOMY_METRICS.saddleSeatY - 0.49, COW_ANATOMY_METRICS.saddleSeatZ + 0.04],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'cow_rider_foot_rest_r',
      role: 'foot_rest_r',
      occupant: 'rider',
      vrmBone: 'rightFoot',
      label: 'Right Brass Stirrup',
      gripPose: 'mount',
      position: [0.38, COW_ANATOMY_METRICS.saddleSeatY - 0.49, COW_ANATOMY_METRICS.saddleSeatZ + 0.04],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'cow_rider_look_target',
      role: 'look_target',
      occupant: 'rider',
      vrmBone: 'head',
      label: 'Forward Pasture Gaze',
      gripPose: 'sightline',
      position: [0, 1.56, 1.45],
      rotationEuler: [0, 0, 0],
    },
    // --- 4 Dedicated VRM 1.0 Dairy Milking Sockets ---
    {
      id: 'cow_milk_stool_sit',
      role: 'passenger_sit_bone',
      occupant: 'passenger_1',
      vrmBone: 'hips',
      label: 'Milking Stool Seat (Right Flank)',
      gripPose: 'seated',
      position: [
        COW_MILKING_METRICS.stoolAnchor[0],
        COW_MILKING_METRICS.stoolSeatHeightM,
        COW_MILKING_METRICS.stoolAnchor[2],
      ],
      rotationEuler: [0, -Math.PI / 2, 0],
    },
    {
      id: 'cow_milk_teat_grip_l',
      role: 'interact_point',
      vrmBone: 'leftHand',
      label: 'Udder Front-Left Teat Milking Socket',
      gripPose: 'pinch',
      position: [...COW_MILKING_SOCKETS[0].position],
      rotationEuler: [0, -Math.PI / 2, 0],
    },
    {
      id: 'cow_milk_teat_grip_r',
      role: 'interact_point',
      vrmBone: 'rightHand',
      label: 'Udder Rear-Right Teat Milking Socket',
      gripPose: 'pinch',
      position: [...COW_MILKING_SOCKETS[3].position],
      rotationEuler: [0, -Math.PI / 2, 0],
    },
    {
      id: 'cow_milk_pail_socket',
      role: 'carry_center',
      vrmBone: 'rightHand',
      label: 'Galvanized Milk Pail Handle Socket',
      gripPose: 'power_grip',
      position: [px, pailH + 0.08, pz + 0.14],
      rotationEuler: [0, 0, 0],
    },
  ];

  const syncVisuals = () => {
    saddlePivot.visible = saddleMounted;
    halterMesh.visible = saddleMounted;
    primalGroup.visible = primalChartVisible;
    milkingStationPivot.visible = milkingStationVisible;

    // Udder gently swells when full of milk!
    const udderScale = 0.88 + udderFullness01 * 0.18;
    udderPivot.scale.set(udderScale, 0.92 + udderFullness01 * 0.12, udderScale);

    // Sync rising milk level & tapered pail radius
    const fill01 = Math.max(0, Math.min(1, milkPailLiters / COW_MILKING_METRICS.pailCapacityLiters));
    milkSurfaceMesh.visible = fill01 > 0.01;
    if (fill01 > 0.01) {
      const milkY = 0.024 + fill01 * (pailH - 0.055);
      const radiusAtY = pailBotR + (pailTopR - pailBotR) * (milkY / pailH) - 0.006;
      milkSurfaceMesh.position.set(px, milkY, pz);
      milkSurfaceMesh.scale.set(radiusAtY, 1, radiusAtY);
      milkSplashMesh.position.set(px, milkY + 0.012, pz);
    } else {
      milkSurfaceMesh.position.set(px, 0.024, pz);
      milkSurfaceMesh.scale.set(pailBotR * 0.9, 1, pailBotR * 0.9);
      milkSplashMesh.position.set(px, 0.036, pz);
    }

    primalZoneMeshes.forEach(({ mat, mesh }, cutId) => {
      const active = cutId === selectedCutId;
      mat.opacity = active ? 0.44 : 0.14;
      mat.emissiveIntensity = active ? 0.42 : 0.05;
      mesh.scale.setScalar(active ? 1.04 : 0.98);
    });
  };
  syncVisuals();

  const milkSocketIds = [
    ...COW_MILKING_SOCKETS.map((s) => s.nodeName),
    'MILKING_PAIL_ANCHOR',
    'MILKING_STOOL_ANCHOR',
  ];

  const interactiveBridge: AssetInteractiveBridge = {
    getState: (): LivestockCowOverlaySnapshot => {
      const activeCut = getPrimalCutById(selectedCutId);
      return {
        kind: 'livestock_cow',
        cowName: breed.label,
        breedId,
        breedNote: breed.originNote,
        weightKg: breed.weightKg,
        dailyYieldLiters: breed.dailyYieldLiters,
        butterfatPct: breed.butterfatPct,
        saddleMounted,
        primalChartVisible,
        milkingStationVisible,
        udderFullness01: Number(udderFullness01.toFixed(2)),
        milkPailLiters: Number(milkPailLiters.toFixed(2)),
        pailCapacityLiters: COW_MILKING_METRICS.pailCapacityLiters,
        totalLitersMilked: Number(totalLitersMilked.toFixed(2)),
        milkingActive: milkingStreamTimer > 0.01,
        milkSocketIds,
        selectedCutId,
        activeCut: {
          id: activeCut.id,
          label: activeCut.label,
          shortLabel: activeCut.shortLabel,
          colorHex: activeCut.colorHex,
          anatomicalRegion: activeCut.anatomicalRegion,
          retailCuts: activeCut.retailCuts,
          tenderness: activeCut.tenderness,
          bestCookingMethod: activeCut.bestCookingMethod,
          culinaryNote: activeCut.culinaryNote,
        },
        cuts: COW_PRIMAL_CUTS.map((c) => ({
          id: c.id,
          shortLabel: c.shortLabel,
          colorHex: c.colorHex,
        })),
        happiness01: Number(happiness01.toFixed(2)),
        petsGiven,
        treatsFed,
        lastEvent,
      };
    },
    dispatchAction: (action: string, payload?: string) => {
      if (action === 'cow_toggle_saddle') {
        saddleMounted = !saddleMounted;
        foleySynth.triggerImpact(1.6, 0.4, { profile: 'hollow_wood', baseFreqHz: 260, resonance: 0.25, decaySec: 0.12 });
        lastEvent = saddleMounted
          ? 'Western Ranch Saddle, bridle halter & brass stirrups mounted — ready for VRM rider!'
          : 'Ranch Saddle & halter removed — pasture-free cow.';
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'cow_toggle_milking_station') {
        milkingStationVisible = !milkingStationVisible;
        foleySynth.triggerImpact(1.5, 0.35, { profile: 'metal_clang', baseFreqHz: 520, resonance: 0.42, decaySec: 0.14 });
        lastEvent = milkingStationVisible
          ? 'Galvanized Milk Pail & 3-Legged Oak Stool snapped onto MILKING_PAIL_ANCHOR & MILKING_STOOL_ANCHOR.'
          : 'Milking pail & stool tucked away (all 4 teat milking sockets remain active).';
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'cow_milk') {
        milkingStationVisible = true;
        const res = stepCowMilkingPull(
          { udderFullness01, milkPailLiters, totalLitersMilked },
          breed,
        );
        udderFullness01 = res.udderFullness01;
        milkPailLiters = res.milkPailLiters;
        totalLitersMilked = res.totalLitersMilked;

        if (res.extractedLiters > 0) {
          milkingStreamTimer = 1.65;
          petJoyTimer = Math.max(petJoyTimer, 0.9);
          foleySynth.triggerImpact(0.95, 0.28, { profile: 'glass_clink', baseFreqHz: 680, resonance: 0.25, decaySec: 0.14 });
          lastEvent = `Milked +${res.extractedLiters.toFixed(1)} L fresh ${breed.butterfatPct.toFixed(1)}% cream (${milkPailLiters.toFixed(1)} / ${COW_MILKING_METRICS.pailCapacityLiters.toFixed(0)} L pail).`;
        } else if (res.pailFull) {
          foleySynth.triggerImpact(1.2, 0.3, { profile: 'metal_clang', baseFreqHz: 440, resonance: 0.3, decaySec: 0.12 });
          lastEvent = `Milk pail is brimming full (${COW_MILKING_METRICS.pailCapacityLiters.toFixed(0)} L)! Empty pail to keep milking.`;
        } else {
          lastEvent = 'Udder is milked dry — feed an orchard apple & sweet hay to replenish milk!';
        }
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'cow_empty_pail') {
        const collected = milkPailLiters;
        milkPailLiters = 0;
        milkingStreamTimer = 0;
        foleySynth.triggerImpact(1.3, 0.32, { profile: 'metal_clang', baseFreqHz: 580, resonance: 0.35, decaySec: 0.14 });
        lastEvent =
          collected > 0.05
            ? `Collected ${collected.toFixed(1)} L of fresh ${breed.label} milk into the dairy churn! Pail rinsed & ready.`
            : 'Galvanized milk pail is already clean & empty.';
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'cow_toggle_primal_chart') {
        primalChartVisible = !primalChartVisible;
        const active = getPrimalCutById(selectedCutId);
        lastEvent = primalChartVisible
          ? `Primal Cuts Chart ON — inspecting ${active.label}: ${active.retailCuts}.`
          : 'Primal Cuts Chart hidden.';
        syncVisuals();
        return { toast: lastEvent };
      }
      if (action === 'cow_select_cut' || action.startsWith('cow_select_cut:')) {
        const nextId = (action.startsWith('cow_select_cut:')
          ? action.slice('cow_select_cut:'.length)
          : payload) as PrimalCutId;
        const found = COW_PRIMAL_CUTS.find((c) => c.id === nextId);
        if (found) {
          selectedCutId = found.id;
          primalChartVisible = true;
          lastEvent = `${found.label} → ${found.retailCuts} (${found.tenderness}).`;
          syncVisuals();
          return { toast: lastEvent };
        }
      }
      if (action === 'cow_pet') {
        petsGiven += 1;
        happiness01 = Math.min(1, happiness01 + 0.06);
        petJoyTimer = 1.6;
        headNodTimer = 1.4;
        foleySynth.triggerImpact(1.1, 0.3, { profile: 'hollow_wood', baseFreqHz: 185, resonance: 0.35, decaySec: 0.16 });
        lastEvent = `Happy moo! ${breed.label} loved the chin scratches (${petsGiven} pets).`;
        return { toast: lastEvent };
      }
      if (action === 'cow_feed_treat') {
        treatsFed += 1;
        happiness01 = Math.min(1, happiness01 + 0.08);
        udderFullness01 = Math.min(1, Number((udderFullness01 + 0.24).toFixed(3)));
        headNodTimer = 2.0;
        foleySynth.triggerImpact(1.4, 0.35, { profile: 'hollow_wood', baseFreqHz: 420, resonance: 0.2, decaySec: 0.1 });
        lastEvent = `Crunch! Fed orchard apple & sweet hay — udder replenished to ${Math.round(udderFullness01 * 100)}%.`;
        syncVisuals();
        return { toast: lastEvent };
      }
    },
  };

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt: number, elapsed: number, explodeM: number) => {
      const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
      petJoyTimer = Math.max(0, petJoyTimer - safeDt);
      headNodTimer = Math.max(0, headNodTimer - safeDt);
      milkingStreamTimer = Math.max(0, milkingStreamTimer - safeDt);

      // Gentle breathing, relaxed tail swish, swaying brass cowbell, and happy head nod
      const tailFreq = petJoyTimer > 0 ? 7.5 : 2.1;
      const tailAmp = petJoyTimer > 0 ? 0.32 : 0.12;
      tailPivot.rotation.z = Math.sin(elapsed * tailFreq) * tailAmp;

      const idleNod = Math.sin(elapsed * 0.9) * 0.038;
      const joyNod = headNodTimer > 0 ? Math.sin(headNodTimer * Math.PI * 3) * 0.15 : 0;
      headPivot.rotation.x = idleNod + joyNod;
      headPivot.rotation.y = Math.sin(elapsed * 0.55) * 0.05;

      // Subtle cowbell pendulum swing
      const bellSwing = (petJoyTimer > 0 ? 0.24 : 0.05) * Math.sin(elapsed * (petJoyTimer > 0 ? 8.2 : 2.3));
      bellPivot.rotation.z = bellSwing;

      // Live animated milk stream jets & froth splash ring during active milking
      const streaming = milkingStationVisible && milkingStreamTimer > 0.01;
      milkStreamsMesh.visible = streaming;
      milkSplashMesh.visible = streaming;
      if (streaming) {
        const pulse = 0.78 + Math.sin(elapsed * 26) * 0.22;
        milkStreamsMesh.scale.set(pulse, 1, pulse);
        const ripple = 0.75 + ((elapsed * 3.8) % 1) * 0.75;
        milkSplashMesh.scale.set(ripple, 1, ripple);
        udderPivot.position.y = uy - Math.abs(Math.sin(elapsed * 14)) * 0.008;
      } else {
        udderPivot.position.y = uy;
      }

      // Explode separates the saddle, primal breakdown chart, and milking station cleanly for inspection
      saddlePivot.position.y = COW_ANATOMY_METRICS.saddleSeatY + explodeM * 0.45;
      primalGroup.position.y = explodeM * 0.18;
      milkingStationPivot.position.x = explodeM * 0.32;
      root.userData.isAnimating = petJoyTimer > 0.01 || headNodTimer > 0.01 || streaming;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
