import * as THREE from 'three';
import { GeneratedAssetHandle } from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { PartSocket, ProceduralRecipe } from '../../types/recipe';
import {
  createChamferedBoxGeometry,
  createChamferedCylinderGeometry,
  createRoundedPlateGeometry,
} from '../../utils/chamferGeometry';
import {
  buildParallelTransportTube,
  clamp,
  createPlankWoodTexture,
  groundGroupToZero,
  hash01,
  safeMergeGeos,
} from './maritimeShared';

function makeLocalCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Procedural 400D Marine Ripstop Oxford Nylon weave + double-stitched seam texture.
 * Returns null safely in headless Node unit tests.
 */
function createRipstopNylonTexture(baseHex: string, seed: number): THREE.CanvasTexture | null {
  const c = makeLocalCanvas(256, 256);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle fabric tonal sheen variation
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, 'rgba(255,255,255,0.08)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.02)');
  grad.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Fine ripstop crosshatch reinforcement grid
  const step = 12;
  for (let x = 0; x < 256; x += step) {
    ctx.fillStyle = x % (step * 2) === 0 ? 'rgba(255,255,255,0.085)' : 'rgba(0,0,0,0.075)';
    ctx.fillRect(x, 0, 1, 256);
  }
  for (let y = 0; y < 256; y += step) {
    ctx.fillStyle = y % (step * 2) === 0 ? 'rgba(255,255,255,0.085)' : 'rgba(0,0,0,0.075)';
    ctx.fillRect(0, y, 256, 1);
  }

  // Micro fiber grain
  for (let i = 0; i < 320; i++) {
    const gx = hash01(i * 3 + 1, seed) * 256;
    const gy = hash01(i * 3 + 2, seed) * 256;
    ctx.fillStyle = hash01(i * 5 + 3, seed) > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Double-stitched bar-tack seam lines
  ctx.strokeStyle = 'rgba(15,18,24,0.28)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  for (const sy of [64, 128, 192]) {
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(256, sy);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 2.5);
  return tex;
}

/**
 * Procedural SOLAS / G2G Yacht stencil nameplate plaque for the Type IV Ring Buoy.
 */
function createSolasStencilTexture(bgHex: string): THREE.CanvasTexture | null {
  const c = makeLocalCanvas(512, 128);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 108);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SOLAS · G2G YACHT', 256, 52);

  ctx.fillStyle = 'rgba(241,245,249,0.88)';
  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('USCG TYPE IV · MOB RESCUE', 256, 94);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. BOAT OAR & CANOE / KAYAK PADDLE (standalone asset: boat_oar_paddle_v1)
// ─────────────────────────────────────────────────────────────────────────────
function buildSculptedBlade(width: number, length: number, thick = 0.016): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.18, 0);
  shape.quadraticCurveTo(-width * 0.56, length * 0.35, -width * 0.48, length * 0.88);
  shape.quadraticCurveTo(-width * 0.42, length, 0, length);
  shape.quadraticCurveTo(width * 0.42, length, width * 0.48, length * 0.88);
  shape.quadraticCurveTo(width * 0.56, length * 0.35, width * 0.18, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thick,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -thick * 0.5);
  geo.computeVertexNormals();
  return geo;
}

export function buildOarPaddleAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'BoatOarPaddle';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const gp = recipe.geometryParams;
  const archetype = Math.round(clamp(gp.archetype ?? 0, 0, 2)); // 0=Rowboat Oar, 1=Canoe Paddle, 2=Kayak Double-Blade
  const lengthM = clamp(gp.lengthM ?? (archetype === 2 ? 2.2 : archetype === 0 ? 2.05 : 1.52), 1.2, 2.5);
  const hideDisplayStand = (gp.hideDisplayStand ?? 0) >= 0.5;

  const woodTex = createPlankWoodTexture(recipe.materialParams.baseColor, '#4e3116', recipe.seed, 6);
  if (woodTex) track(woodTex);

  const shaftMat = track(
    new THREE.MeshPhysicalMaterial({
      color: archetype === 2 ? recipe.materialParams.baseColor : woodTex ? '#ffffff' : recipe.materialParams.baseColor,
      ...(archetype !== 2 && woodTex ? { map: woodTex } : {}),
      roughness: archetype === 2 ? 0.32 : 0.36,
      metalness: archetype === 2 ? 0.35 : 0.04,
      clearcoat: 0.65,
    }),
  );

  const bladeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: archetype === 2 ? recipe.materialParams.accentColor : woodTex ? '#ffffff' : recipe.materialParams.baseColor,
      ...(archetype !== 2 && woodTex ? { map: woodTex } : {}),
      roughness: archetype === 2 ? 0.28 : 0.38,
      metalness: archetype === 2 ? 0.08 : 0.04,
      clearcoat: 0.6,
    }),
  );

  const leatherMat = track(new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.82 }));
  const brassMat = track(new THREE.MeshStandardMaterial({ color: '#cfa042', roughness: 0.24, metalness: 0.92 }));
  const gripMat = track(new THREE.MeshStandardMaterial({ color: '#1b1f27', roughness: 0.72 }));

  if (!hideDisplayStand) {
    // Chamfered hardwood presentation bracket grounded at y = 0
    const standMat = track(new THREE.MeshPhysicalMaterial({ color: '#2b2019', roughness: 0.42, clearcoat: 0.35 }));
    const standGeos: THREE.BufferGeometry[] = [];
    const base = createChamferedBoxGeometry(0.24, 0.026, 0.36, 0.005, 2);
    base.translate(0, 0.013, 0);
    standGeos.push(base);
    const collar = createChamferedCylinderGeometry(0.032, 0.038, 0.02, 16, 0.003);
    collar.translate(0, 0.034, 0);
    standGeos.push(collar);
    const peg = createChamferedCylinderGeometry(0.014, 0.016, 0.14, 14, 0.002);
    peg.translate(0, 0.102, 0);
    standGeos.push(peg);
    const standMerged = safeMergeGeos(standGeos);
    if (standMerged) {
      const sm = new THREE.Mesh(track(standMerged), standMat);
      sm.name = 'OarDisplayStand';
      sm.castShadow = true;
      sm.receiveShadow = true;
      root.add(sm);
    }
  }

  const paddleRig = new THREE.Group();
  paddleRig.name = 'PaddleAssembly';
  paddleRig.position.set(0, hideDisplayStand ? 0 : 0.16, 0);
  paddleRig.rotation.z = hideDisplayStand ? 0 : -0.18;
  root.add(paddleRig);

  if (archetype === 0) {
    // Classic Wooden Rowboat Oar: leather oarlock collar + chamfered brass tip band + palm grip
    const shaftLen = lengthM * 0.72;
    const shaft = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.019, 0.022, shaftLen, 16, 0.002)),
      shaftMat,
    );
    shaft.position.y = lengthM * 0.56;
    shaft.castShadow = true;
    paddleRig.add(shaft);

    const bladeGeo = track(buildSculptedBlade(0.165, lengthM * 0.34, 0.016));
    bladeGeo.rotateZ(Math.PI);
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.y = lengthM * 0.35;
    blade.castShadow = true;
    paddleRig.add(blade);

    const tipBand = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.142, 0.022, 0.028, 0.004, 2)),
      brassMat,
    );
    tipBand.position.y = lengthM * 0.016;
    paddleRig.add(tipBand);

    const sleeve = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.026, 0.026, 0.17, 16, 0.003)),
      leatherMat,
    );
    sleeve.position.y = lengthM * 0.68;
    paddleRig.add(sleeve);
    const button = new THREE.Mesh(track(new THREE.TorusGeometry(0.029, 0.006, 10, 18)), brassMat);
    button.rotation.x = Math.PI * 0.5;
    button.position.y = lengthM * 0.75;
    paddleRig.add(button);

    const grip = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.02, 0.017, 0.16, 14, 0.003)),
      gripMat,
    );
    grip.position.y = lengthM * 0.96;
    paddleRig.add(grip);
  } else if (archetype === 1) {
    // Canoe Paddle with ergonomic T-Grip & broad flat blade
    const shaftLen = lengthM * 0.68;
    const shaft = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.016, 0.018, shaftLen, 16, 0.002)),
      shaftMat,
    );
    shaft.position.y = lengthM * 0.62;
    shaft.castShadow = true;
    paddleRig.add(shaft);

    const bladeGeo = track(buildSculptedBlade(0.21, lengthM * 0.38, 0.014));
    bladeGeo.rotateZ(Math.PI);
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.y = lengthM * 0.38;
    blade.castShadow = true;
    paddleRig.add(blade);

    const tipBand = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.172, 0.024, 0.024, 0.004, 2)),
      brassMat,
    );
    tipBand.position.y = lengthM * 0.013;
    paddleRig.add(tipBand);

    const tGrip = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.016, 0.016, 0.14, 14, 0.003)),
      shaftMat,
    );
    tGrip.rotation.z = Math.PI * 0.5;
    tGrip.position.y = lengthM * 0.98;
    paddleRig.add(tGrip);
  } else {
    // Double-Blade Kayak Paddle (offset feathered blades + drip rings!)
    const shaftLen = lengthM * 0.62;
    const shaft = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.015, 0.015, shaftLen, 16, 0.002)),
      shaftMat,
    );
    shaft.position.y = lengthM * 0.5;
    shaft.castShadow = true;
    paddleRig.add(shaft);

    const botBladeGeo = track(buildSculptedBlade(0.17, lengthM * 0.24, 0.012));
    botBladeGeo.rotateZ(Math.PI);
    const botBlade = new THREE.Mesh(botBladeGeo, bladeMat);
    botBlade.position.y = lengthM * 0.24;
    botBlade.castShadow = true;
    paddleRig.add(botBlade);

    const topBladeGeo = track(buildSculptedBlade(0.17, lengthM * 0.24, 0.012));
    const topBlade = new THREE.Mesh(topBladeGeo, bladeMat);
    topBlade.position.y = lengthM * 0.76;
    topBlade.rotation.y = 0.72;
    topBlade.castShadow = true;
    paddleRig.add(topBlade);

    for (const dy of [lengthM * 0.34, lengthM * 0.66]) {
      const drip = new THREE.Mesh(track(new THREE.TorusGeometry(0.032, 0.008, 10, 18)), gripMat);
      drip.rotation.x = Math.PI * 0.5;
      drip.position.y = dy;
      paddleRig.add(drip);
    }
    const ferrule = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.019, 0.019, 0.12, 14, 0.0025)),
      gripMat,
    );
    ferrule.position.y = lengthM * 0.5;
    paddleRig.add(ferrule);
  }

  groundGroupToZero(root, true);
  const rigBaseY = paddleRig.position.y;

  const vrmAnchors = [
    {
      id: 'anchor_paddle_grip_r',
      role: 'hand_grip_r' as const,
      position: [0.06, lengthM * 0.58, 0] as [number, number, number],
      rotationEuler: [0, 0, 0] as [number, number, number],
      label: 'Primary Shaft Grip',
    },
    {
      id: 'anchor_paddle_grip_l',
      role: 'hand_grip_l' as const,
      position: [0.12, lengthM * 0.85, 0] as [number, number, number],
      rotationEuler: [0, 0, 0] as [number, number, number],
      label: 'Upper / T-Grip Hand',
    },
  ];

  return {
    root,
    vrmAnchors,
    needsContinuousLoop: false,
    update: (_dt, _elapsed, explodeM) => {
      paddleRig.position.y = rigBaseY + clamp(explodeM, 0, 0.35) * 0.35;
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. MARINE LIFE VEST / PFD & THROWABLE RING BUOY (safety_life_vest_v1)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Builds an anatomically contoured front chest buoyancy lobe (`sx = -1` left, `sx = +1` right)
 * with ergonomic V-neck taper, deep outer armhole scallop, rounded hem, and smooth beveling.
 */
function buildSculptedChestLobeGeo(
  sx: -1 | 1,
  width: number,
  height: number,
  coreDepth: number,
  bevel: number,
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;

  // Define right-side lobe (+X) in CCW 2D profile, then mirror X vertices cleanly if sx < 0
  const pts: Array<[number, number]> = [
    [-hw * 0.84, -hh + 0.025], // inner bottom corner
    [-hw * 0.56, -hh], // bottom inner curve
    [hw * 0.62, -hh], // bottom outer curve
    [hw * 0.96, -hh + 0.038], // outer lower flank
    [hw, -hh * 0.06], // outer waist rib
    [hw * 0.56, hh * 0.34], // deep ergonomic armhole scallop
    [hw * 0.46, hh * 0.86], // outer shoulder strap top
    [hw * 0.14, hh], // shoulder peak
    [-hw * 0.24, hh * 0.96], // inner shoulder collar
    [-hw * 0.82, hh * 0.28], // V-neck chest taper
    [-hw * 0.9, -hh * 0.38], // center zipper/buckle edge
  ];

  const shape = new THREE.Shape();
  if (sx > 0) {
    shape.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      const curr = pts[i];
      const next = pts[(i + 1) % pts.length];
      const mx = (curr[0] + next[0]) * 0.5;
      const my = (curr[1] + next[1]) * 0.5;
      shape.quadraticCurveTo(curr[0], curr[1], mx, my);
    }
  } else {
    // Reverse order when mirroring X so 2D contour remains strictly CCW (det = +1)
    const rev = [...pts].reverse().map(([x, y]) => [-x, y] as [number, number]);
    shape.moveTo(rev[0][0], rev[0][1]);
    for (let i = 1; i < rev.length; i++) {
      const curr = rev[i];
      const next = rev[(i + 1) % rev.length];
      const mx = (curr[0] + next[0]) * 0.5;
      const my = (curr[1] + next[1]) * 0.5;
      shape.quadraticCurveTo(curr[0], curr[1], mx, my);
    }
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.9,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.translate(0, 0, -coreDepth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an ergonomic contoured back buoyancy torso slab with tapered shoulder yoke & waist cutouts.
 */
function buildSculptedBackPanelGeo(
  width: number,
  height: number,
  coreDepth: number,
  bevel: number,
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;

  const shape = new THREE.Shape();
  shape.moveTo(-hw * 0.78, -hh);
  shape.lineTo(hw * 0.78, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh * 0.62);
  shape.lineTo(hw * 0.96, hh * 0.08);
  shape.quadraticCurveTo(hw * 0.66, hh * 0.42, hw * 0.62, hh * 0.88);
  shape.quadraticCurveTo(hw * 0.55, hh, hw * 0.3, hh);
  shape.quadraticCurveTo(0, hh * 0.86, -hw * 0.3, hh);
  shape.quadraticCurveTo(-hw * 0.55, hh, -hw * 0.62, hh * 0.88);
  shape.quadraticCurveTo(-hw * 0.66, hh * 0.42, -hw * 0.96, hh * 0.08);
  shape.lineTo(-hw, -hh * 0.62);
  shape.quadraticCurveTo(-hw, -hh, -hw * 0.78, -hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.translate(0, 0, -coreDepth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a plush horseshoe-shaped Type II floating headrest collar (`det = +1` planar extrusion).
 */
function buildPillowedHeadrestCollarGeo(
  outerR: number,
  innerR: number,
  thickness: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const segs = 20;
  const startAng = Math.PI * 0.16;
  const endAng = Math.PI * 0.84;

  // Outer horseshoe arc (back of neck is at +Y in 2D -> -Z after rotateX(-PI/2))
  for (let i = 0; i <= segs; i++) {
    const a = startAng + (endAng - startAng) * (i / segs);
    const r = outerR * (1 + Math.sin((i / segs) * Math.PI) * 0.12);
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  // Rounded left lobe tip + inner neck arc + rounded right lobe tip
  for (let i = segs; i >= 0; i--) {
    const a = startAng + (endAng - startAng) * (i / segs);
    const x = Math.cos(a) * innerR;
    const y = Math.sin(a) * innerR * 0.94;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const bevel = Math.min(0.018, thickness * 0.32);
  const core = Math.max(0.01, thickness - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: core,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.9,
    bevelSegments: 3,
    curveSegments: 12,
  });
  // Map 2D (+X, +Y) -> 3D (+X, -Z) so horseshoe wraps behind the neck (-Z) with lobes pointing forward (+Z)
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -core * 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a 3D molded Trident side-release squeeze buckle assembly (female housing + dual squeeze prongs + strap keeper).
 */
function buildTridentBuckleGeos(yPos: number, zPos: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];

  // Female center buckle body with chamfered edges
  const housing = createChamferedBoxGeometry(0.044, 0.046, 0.018, 0.004, 2);
  housing.translate(0.008, yPos, zPos);
  parts.push(housing);

  // Male locking base bar on left
  const maleBase = createChamferedBoxGeometry(0.024, 0.046, 0.016, 0.0035, 2);
  maleBase.translate(-0.026, yPos, zPos);
  parts.push(maleBase);

  // Top & bottom curved squeeze release prongs visible in side notches
  for (const sy of [-1, 1]) {
    const prong = createChamferedBoxGeometry(0.026, 0.009, 0.015, 0.0025, 1);
    prong.translate(-0.004, yPos + sy * 0.022, zPos);
    parts.push(prong);
  }

  // Dual vertical strap adjustment tri-glide keepers flanking buckle
  for (const sx of [-1, 1]) {
    const keeper = createChamferedBoxGeometry(0.011, 0.044, 0.016, 0.0025, 1);
    keeper.translate(sx * 0.068, yPos, zPos - 0.003);
    parts.push(keeper);
  }

  return parts;
}

export function buildLifeVestAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'MarineLifeVest';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const gp = recipe.geometryParams;
  const archetype = Math.round(clamp(gp.archetype ?? 0, 0, 2)); // 0=Type II Offshore PFD, 1=Angler Tactical PFD, 2=SOLAS Ring Buoy
  const sizeScale = clamp(gp.sizeScale ?? 1.0, 0.85, 1.25);
  const cinchFit = clamp(gp.cinchFit ?? 0.35, 0, 1);
  const strobeActive = clamp(gp.strobeActive ?? 0, 0, 1);
  const hideDisplayStand = (gp.hideDisplayStand ?? 0) >= 0.5;

  const nylonTex = createRipstopNylonTexture(recipe.materialParams.baseColor, recipe.seed);
  if (nylonTex) track(nylonTex);

  const pocketTex = createRipstopNylonTexture(recipe.materialParams.accentColor, recipe.seed + 77);
  if (pocketTex) track(pocketTex);

  const foamMat = track(
    new THREE.MeshPhysicalMaterial({
      color: nylonTex && archetype !== 2 ? '#ffffff' : recipe.materialParams.baseColor,
      ...(nylonTex && archetype !== 2 ? { map: nylonTex } : {}),
      roughness: archetype === 2 ? 0.42 : 0.68,
      metalness: 0.02,
      clearcoat: archetype === 2 ? 0.45 : 0.08,
      sheen: archetype === 2 ? 0.1 : 0.5,
      sheenRoughness: 0.6,
    }),
  );
  const strapMat = track(
    new THREE.MeshStandardMaterial({ color: '#181b22', roughness: 0.82, metalness: 0.08 }),
  );
  const neopreneMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#202631',
      roughness: 0.78,
      metalness: 0.04,
      sheen: 0.35,
    }),
  );
  const buckleMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#11141a',
      roughness: 0.28,
      metalness: 0.22,
      clearcoat: 0.45,
    }),
  );
  const reflectiveMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#eef4fa',
      roughness: 0.16,
      metalness: 0.88,
      clearcoat: 0.75,
      emissive: '#a5bdd6',
      emissiveIntensity: 0.22,
    }),
  );
  const stainlessMat = track(
    new THREE.MeshStandardMaterial({
      color: '#dce4ee',
      roughness: 0.18,
      metalness: 0.95,
    }),
  );
  const whistleMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#ff4d12',
      roughness: 0.24,
      metalness: 0.05,
      clearcoat: 0.7,
    }),
  );
  const strobeDomeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: strobeActive >= 0.5 ? '#ffffff' : '#fef08a',
      roughness: 0.12,
      metalness: 0.05,
      emissive: strobeActive >= 0.5 ? '#fff7ed' : '#f59e0b',
      emissiveIntensity: strobeActive >= 0.5 ? 1.8 : 0.35,
      clearcoat: 0.9,
    }),
  );
  const pocketMat = track(
    new THREE.MeshPhysicalMaterial({
      color: pocketTex ? '#ffffff' : recipe.materialParams.accentColor,
      ...(pocketTex ? { map: pocketTex } : {}),
      roughness: 0.74,
      metalness: 0.04,
      sheen: 0.35,
    }),
  );
  const ropeMat = track(
    new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.88, metalness: 0.02 }),
  );
  const standMat = track(
    new THREE.MeshStandardMaterial({ color: '#28303d', roughness: 0.38, metalness: 0.82 }),
  );

  // Optional chamfered steel studio display stand (omitted automatically when snapped onto a boat rail!)
  if (!hideDisplayStand) {
    const standGroup = new THREE.Group();
    standGroup.name = 'LifeVestDisplayStand';

    const standGeos: THREE.BufferGeometry[] = [];
    const baseDisc = createChamferedCylinderGeometry(0.175, 0.188, 0.024, 28, 0.004);
    baseDisc.translate(0, 0.012, 0);
    standGeos.push(baseDisc);

    const baseCollar = createChamferedCylinderGeometry(0.036, 0.046, 0.028, 20, 0.004);
    baseCollar.translate(0, 0.036, -0.02);
    standGeos.push(baseCollar);

    const postH = archetype === 2 ? 0.44 : 0.72 * sizeScale;
    const post = createChamferedCylinderGeometry(0.015, 0.018, postH, 16, 0.002);
    post.translate(0, 0.04 + postH * 0.5, -0.02);
    standGeos.push(post);

    if (archetype !== 2) {
      // Contoured chamfered coat-hanger shoulder crossbar supporting the PFD
      const bar = createChamferedBoxGeometry(0.28 * sizeScale, 0.022, 0.026, 0.005, 2);
      bar.translate(0, 0.04 + postH - 0.02, -0.01);
      standGeos.push(bar);
    } else {
      // Ring buoy cradle saddle hook
      const cradle = new THREE.TorusGeometry(0.085, 0.012, 10, 20, Math.PI);
      cradle.rotateZ(Math.PI);
      cradle.translate(0, 0.22 * sizeScale, -0.01);
      standGeos.push(cradle);
    }

    const mergedStand = safeMergeGeos(standGeos);
    if (mergedStand) {
      const standMesh = new THREE.Mesh(track(mergedStand), standMat);
      standMesh.castShadow = true;
      standMesh.receiveShadow = true;
      standGroup.add(standMesh);
    }
    root.add(standGroup);
  }

  const vestGroup = new THREE.Group();
  vestGroup.name = 'LifeVestRig';
  vestGroup.scale.setScalar(sizeScale);
  root.add(vestGroup);

  const explodeParts: Array<{ obj: THREE.Object3D; dx: number; dy: number; dz: number }> = [];
  let localMountPlugPos = new THREE.Vector3(0, 0.52, -0.15);

  if (archetype === 2) {
    // ── Archetype 2: Type IV SOLAS Throwable Rescue Ring Buoy ────────────────
    vestGroup.position.set(0, hideDisplayStand ? 0.42 * sizeScale : 0.52 * sizeScale, 0);

    const outerMajorR = 0.315;
    const tubeR = 0.088;

    const ring = new THREE.Mesh(
      track(new THREE.TorusGeometry(outerMajorR, tubeR, 24, 52)),
      foamMat,
    );
    ring.castShadow = true;
    ring.receiveShadow = true;
    vestGroup.add(ring);

    // Molded inner/outer seam welt ring for crisp marine molding detail
    const seamWelt = new THREE.Mesh(
      track(new THREE.TorusGeometry(outerMajorR + tubeR - 0.003, 0.0055, 8, 52)),
      pocketMat,
    );
    vestGroup.add(seamWelt);

    // 4 Wrap-around SOLAS Retroreflective Collar Bands
    const bandGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const band = new THREE.TorusGeometry(tubeR + 0.0035, 0.016, 10, 24);
      band.rotateX(Math.PI * 0.5);
      band.rotateZ(a + Math.PI * 0.5);
      band.translate(Math.cos(a) * outerMajorR, Math.sin(a) * outerMajorR, 0);
      bandGeos.push(band);
    }
    const mergedBands = safeMergeGeos(bandGeos);
    if (mergedBands) {
      const bandsMesh = new THREE.Mesh(track(mergedBands), reflectiveMat);
      vestGroup.add(bandsMesh);
      explodeParts.push({ obj: bandsMesh, dx: 0, dy: 0, dz: 0.08 });
    }

    // 4 Molded Webbing Becket Collars + Stainless Eyelets holding the perimeter grab line
    const becketGeos: THREE.BufferGeometry[] = [];
    const eyeletGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const becket = new THREE.TorusGeometry(tubeR + 0.005, 0.012, 10, 22);
      becket.scale(1.0, 1.0, 1.55);
      becket.rotateX(Math.PI * 0.5);
      becket.rotateZ(a + Math.PI * 0.5);
      becket.translate(Math.cos(a) * outerMajorR, Math.sin(a) * outerMajorR, 0);
      becketGeos.push(becket);

      const eyeR = outerMajorR + tubeR + 0.014;
      const eyelet = new THREE.TorusGeometry(0.017, 0.0045, 8, 16);
      eyelet.rotateY(Math.PI * 0.5);
      eyelet.rotateZ(a);
      eyelet.translate(Math.cos(a) * eyeR, Math.sin(a) * eyeR, 0);
      eyeletGeos.push(eyelet);
    }
    const mergedBeckets = safeMergeGeos(becketGeos);
    if (mergedBeckets) {
      vestGroup.add(new THREE.Mesh(track(mergedBeckets), strapMat));
    }
    const mergedEyelets = safeMergeGeos(eyeletGeos);
    if (mergedEyelets) {
      vestGroup.add(new THREE.Mesh(track(mergedEyelets), stainlessMat));
    }

    // Twist-free Parallel-Transport Braided Floating Grab-Line Loops (4 scalloped catenary arcs)
    const grabPts: THREE.Vector3[] = [];
    const samples = 64;
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const a = t * Math.PI * 2;
      const scallop = Math.abs(Math.sin(a * 2));
      const rWave = outerMajorR + tubeR + 0.016 + scallop * 0.055;
      const zWave = Math.sin(a * 4) * 0.012;
      grabPts.push(new THREE.Vector3(Math.cos(a) * rWave, Math.sin(a) * rWave, zWave));
    }
    const grabRopeGeo = track(buildParallelTransportTube(grabPts, () => 0.0115, 10, true));
    const ropeMesh = new THREE.Mesh(grabRopeGeo, ropeMat);
    ropeMesh.castShadow = true;
    vestGroup.add(ropeMesh);
    explodeParts.push({ obj: ropeMesh, dx: 0, dy: 0, dz: 0.14 });

    // Chamfered SOLAS · G2G YACHT Stencil Identification Plaque on upper arc
    const stencilTex = createSolasStencilTexture(recipe.materialParams.baseColor);
    if (stencilTex) track(stencilTex);
    const plaqueMat = track(
      new THREE.MeshPhysicalMaterial({
        color: stencilTex ? '#ffffff' : '#f8fafc',
        ...(stencilTex ? { map: stencilTex } : {}),
        roughness: 0.32,
        clearcoat: 0.5,
      }),
    );
    const plaque = new THREE.Mesh(
      track(createRoundedPlateGeometry(0.21, 0.054, 0.008, 0.012, 0.002)),
      plaqueMat,
    );
    plaque.position.set(0, outerMajorR, tubeR + 0.002);
    plaque.rotation.x = -0.14;
    vestGroup.add(plaque);

    // Tethered Floating MOB Strobe Pod on starboard becket
    const strobeGroup = new THREE.Group();
    strobeGroup.position.set(outerMajorR + tubeR + 0.048, 0.08, 0.025);
    const strobeBody = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.018, 0.021, 0.078, 16, 0.004)),
      whistleMat,
    );
    strobeGroup.add(strobeBody);
    const strobeLens = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.017, 16, 12)),
      strobeDomeMat,
    );
    strobeLens.position.y = 0.042;
    strobeGroup.add(strobeLens);
    vestGroup.add(strobeGroup);
    explodeParts.push({ obj: strobeGroup, dx: 0.12, dy: 0.04, dz: 0.08 });

    // Rear stainless rail-hanger bracket socket location (back face of top becket)
    localMountPlugPos.set(0, outerMajorR, -(tubeR + 0.012));
  } else {
    // ── Archetype 0 & 1: Sculpted Wearable Marine Life Vest (PFD) ────────────
    vestGroup.position.set(0, hideDisplayStand ? 0.25 * sizeScale : 0.48 * sizeScale, 0);
    const frontY = 0.06;
    const isAngler = archetype === 1;

    // Cinch fit pulls left/right chest panels & waist ribs slightly inward
    const chestSpreadX = (isAngler ? 0.114 : 0.112) - cinchFit * 0.012;
    const chestZ = 0.106 - cinchFit * 0.008;
    const lobeH = isAngler ? 0.39 : 0.375;
    const lobeW = isAngler ? 0.188 : 0.184;
    const lobeCoreD = isAngler ? 0.044 : 0.052;
    const lobeBevel = 0.015;

    // 1. Left & Right Sculpted Beveled Front Chest Buoyancy Lobes
    for (const sx of [-1, 1] as const) {
      const lobeRig = new THREE.Group();
      lobeRig.position.set(sx * chestSpreadX, frontY, chestZ);
      lobeRig.rotation.y = sx * -0.19;

      const lobeGeo = track(buildSculptedChestLobeGeo(sx, lobeW, lobeH, lobeCoreD, lobeBevel));
      const lobeMesh = new THREE.Mesh(lobeGeo, foamMat);
      lobeMesh.castShadow = true;
      lobeMesh.receiveShadow = true;
      lobeRig.add(lobeMesh);

      // Articulated horizontal foam flex-rib bolsters on front face (signature USCG PFD sculpting!)
      const bolsterYs = isAngler ? [0.095] : [0.085, -0.025, -0.115];
      const bolsterGeos: THREE.BufferGeometry[] = [];
      for (const by of bolsterYs) {
        const bw = by > 0.05 ? lobeW * 0.62 : lobeW * 0.78;
        const bGeo = createRoundedPlateGeometry(bw, 0.052, 0.014, 0.014, 0.004);
        bGeo.translate(sx * -0.006, by, lobeCoreD * 0.5 + lobeBevel + 0.003);
        bolsterGeos.push(bGeo);
      }
      const mergedBolsters = safeMergeGeos(bolsterGeos);
      if (mergedBolsters) {
        const bm = new THREE.Mesh(track(mergedBolsters), foamMat);
        bm.castShadow = true;
        lobeRig.add(bm);
      }

      // SOLAS Retroreflective Shoulder Patch (offset by depth + bevelThickness so bevels never bury it!)
      const solasZ = lobeCoreD * 0.5 + lobeBevel + 0.007;
      const solas = new THREE.Mesh(
        track(createRoundedPlateGeometry(0.115, 0.036, 0.006, 0.006, 0.0015)),
        reflectiveMat,
      );
      solas.position.set(sx * -0.004, lobeH * 0.31, solasZ);
      lobeRig.add(solas);

      // Angler Tactical PFD: 3D Chamfered Zippered Bellows Tackle Pockets + Lash Tab + Stainless D-Rings
      if (isAngler) {
        const pockZ = lobeCoreD * 0.5 + lobeBevel + 0.022;
        const pocketGroup = new THREE.Group();
        pocketGroup.position.set(sx * 0.004, -0.068, pockZ);

        const pockBody = new THREE.Mesh(
          track(createChamferedBoxGeometry(0.138, 0.148, 0.042, 0.009, 2)),
          pocketMat,
        );
        pockBody.castShadow = true;
        pocketGroup.add(pockBody);

        // Contrast front utility slip pocket + perimeter zipper track + metal zipper pull
        const frontSlip = new THREE.Mesh(
          track(createRoundedPlateGeometry(0.118, 0.092, 0.01, 0.012, 0.003)),
          neopreneMat,
        );
        frontSlip.position.set(0, -0.016, 0.022);
        pocketGroup.add(frontSlip);

        const zipTrack = new THREE.Mesh(
          track(createChamferedBoxGeometry(0.126, 0.008, 0.045, 0.002, 1)),
          buckleMat,
        );
        zipTrack.position.set(0, 0.066, 0);
        pocketGroup.add(zipTrack);

        const zipPull = new THREE.Mesh(
          track(createChamferedBoxGeometry(0.012, 0.024, 0.008, 0.002, 1)),
          stainlessMat,
        );
        zipPull.position.set(sx * -0.045, 0.056, 0.025);
        pocketGroup.add(zipPull);

        lobeRig.add(pocketGroup);

        // Stainless gear D-ring suspended under pocket webbing loop
        const dRing = new THREE.Mesh(
          track(new THREE.TorusGeometry(0.016, 0.0036, 8, 16)),
          stainlessMat,
        );
        dRing.position.set(sx * 0.01, -0.158, pockZ - 0.008);
        lobeRig.add(dRing);

        // 4-way Hypalon Knife/Plier Lash Tab on left chest (`sx = -1`)
        if (sx === -1) {
          const lashTab = new THREE.Mesh(
            track(createRoundedPlateGeometry(0.044, 0.044, 0.007, 0.008, 0.002)),
            buckleMat,
          );
          lashTab.rotation.z = Math.PI * 0.25;
          lashTab.position.set(-0.008, 0.052, solasZ + 0.004);
          lobeRig.add(lashTab);
        }
      }

      vestGroup.add(lobeRig);
      explodeParts.push({ obj: lobeRig, dx: sx * 0.09, dy: 0, dz: 0.13 });
    }

    // 2. Tethered High-Vis Pealess Marine Safety Whistle on Right Chest (`+X`)
    const whistleGroup = new THREE.Group();
    whistleGroup.position.set(chestSpreadX - 0.032, frontY + 0.048, chestZ + 0.056);
    whistleGroup.rotation.set(0.12, -0.22, -0.28);
    const wBody = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.018, 0.046, 0.014, 0.0035, 2)),
      whistleMat,
    );
    whistleGroup.add(wBody);
    const wChambers = new THREE.Mesh(
      track(createChamferedCylinderGeometry(0.009, 0.009, 0.022, 12, 0.002)),
      whistleMat,
    );
    wChambers.rotation.z = Math.PI * 0.5;
    wChambers.position.set(0, -0.012, 0.004);
    whistleGroup.add(wChambers);

    const lanyardPts = [
      new THREE.Vector3(-0.01, 0.075, -0.012),
      new THREE.Vector3(-0.016, 0.045, 0.008),
      new THREE.Vector3(-0.006, 0.024, 0.002),
    ];
    const lanyard = new THREE.Mesh(
      track(buildParallelTransportTube(lanyardPts, () => 0.0022, 6, true)),
      whistleMat,
    );
    whistleGroup.add(lanyard);
    vestGroup.add(whistleGroup);
    explodeParts.push({ obj: whistleGroup, dx: 0.12, dy: 0.03, dz: 0.18 });

    // 3. Shoulder Water-Activated MOB Strobe Beacon on Left Shoulder (`-X`)
    const strobePod = new THREE.Group();
    strobePod.position.set(-chestSpreadX - 0.01, frontY + 0.205, 0.035);
    const podBase = new THREE.Mesh(
      track(createChamferedBoxGeometry(0.034, 0.024, 0.048, 0.005, 2)),
      whistleMat,
    );
    strobePod.add(podBase);
    const podDome = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.013, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6)),
      strobeDomeMat,
    );
    podDome.position.y = 0.012;
    strobePod.add(podDome);
    vestGroup.add(strobePod);
    explodeParts.push({ obj: strobePod, dx: -0.08, dy: 0.08, dz: 0.05 });

    // 4. Sculpted Contoured Back Buoyancy Torso Panel + Rescue Haul Loop + Rail Mount D-Ring
    const backZ = -0.118 + cinchFit * 0.008;
    const backCoreD = 0.046;
    const backBevel = 0.014;
    const backRig = new THREE.Group();
    backRig.position.set(0, frontY + 0.015, backZ);

    const backPanel = new THREE.Mesh(
      track(buildSculptedBackPanelGeo(0.365, 0.425, backCoreD, backBevel)),
      foamMat,
    );
    backPanel.castShadow = true;
    backPanel.receiveShadow = true;
    backRig.add(backPanel);

    // Back SOLAS retroreflective safety strip
    const backSolas = new THREE.Mesh(
      track(createRoundedPlateGeometry(0.22, 0.036, 0.006, 0.006, 0.0015)),
      reflectiveMat,
    );
    backSolas.position.set(0, 0.11, -(backCoreD * 0.5 + backBevel + 0.003));
    backRig.add(backSolas);

    // Top Rescue Grab / Drag Haul Loop + Stainless Boat-Rail Snap D-Ring
    const grabLoop = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.038, 0.007, 10, 20, Math.PI)),
      strapMat,
    );
    grabLoop.position.set(0, 0.195, -(backCoreD * 0.5 + backBevel + 0.004));
    backRig.add(grabLoop);

    const railDRing = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.022, 0.0045, 10, 18)),
      stainlessMat,
    );
    railDRing.position.set(0, 0.145, -(backCoreD * 0.5 + backBevel + 0.008));
    backRig.add(railDRing);

    vestGroup.add(backRig);
    explodeParts.push({ obj: backRig, dx: 0, dy: 0, dz: -0.16 });

    localMountPlugPos.set(0, frontY + 0.16, backZ - (backCoreD * 0.5 + backBevel + 0.012));

    // 5. Plush Pillowed Hinged Headrest Flotation Collar (Type II signature safety collar!)
    if (!isAngler) {
      const collarGroup = new THREE.Group();
      collarGroup.position.set(0, frontY + 0.235, -0.018);
      collarGroup.rotation.x = -0.32;

      const collarMesh = new THREE.Mesh(
        track(buildPillowedHeadrestCollarGeo(0.178, 0.088, 0.068)),
        foamMat,
      );
      collarMesh.castShadow = true;
      collarMesh.receiveShadow = true;
      collarGroup.add(collarMesh);

      // Dual SOLAS reflective strips on top of the headrest collar lobes
      for (const sx of [-1, 1]) {
        const cSolas = new THREE.Mesh(
          track(createRoundedPlateGeometry(0.056, 0.032, 0.006, 0.006, 0.0015)),
          reflectiveMat,
        );
        cSolas.rotation.x = -Math.PI * 0.5;
        cSolas.rotation.z = sx * -0.35;
        cSolas.position.set(sx * 0.118, 0.022, -0.075);
        collarGroup.add(cSolas);
      }

      vestGroup.add(collarGroup);
      explodeParts.push({ obj: collarGroup, dx: 0, dy: 0.1, dz: -0.08 });
    }

    // 6. Contoured Padded Neoprene Shoulder Yoke Straps (smooth parallel-transport arch over shoulders)
    const shoulderGeos: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      const archPts = [
        new THREE.Vector3(sx * chestSpreadX, frontY + 0.175, chestZ - 0.01),
        new THREE.Vector3(sx * (chestSpreadX + 0.004), frontY + 0.214, 0.035),
        new THREE.Vector3(sx * (chestSpreadX + 0.004), frontY + 0.218, -0.03),
        new THREE.Vector3(sx * (chestSpreadX - 0.004), frontY + 0.18, backZ + 0.015),
      ];
      const padArch = buildParallelTransportTube(archPts, () => (isAngler ? 0.024 : 0.019), 10, true);
      padArch.scale(1.35, 0.48, 1.0);
      shoulderGeos.push(padArch);
    }
    const mergedShoulders = safeMergeGeos(shoulderGeos);
    if (mergedShoulders) {
      const shMesh = new THREE.Mesh(track(mergedShoulders), isAngler ? neopreneMat : strapMat);
      shMesh.castShadow = true;
      vestGroup.add(shMesh);
    }

    // 7. Dual Wrap-Around Webbing Belts + 3D Molded Trident Side-Release Squeeze Buckles
    const beltYs = isAngler ? [frontY + 0.012, frontY - 0.135] : [frontY + 0.028, frontY - 0.078];
    const beltFrontZ = chestZ + lobeCoreD * 0.5 + lobeBevel + 0.006;
    const beltBackZ = backZ - (backCoreD * 0.5 + backBevel) + 0.01;
    const beltSideX = 0.205 - cinchFit * 0.014;

    const beltStrapGeos: THREE.BufferGeometry[] = [];
    const buckleGeos: THREE.BufferGeometry[] = [];

    for (const by of beltYs) {
      // Smooth continuous oval webbing belt wrapping front -> sides -> back
      const loopPts: THREE.Vector3[] = [];
      const loopSegs = 28;
      const centerZ = (beltFrontZ + beltBackZ) * 0.5;
      const radZ = (beltFrontZ - beltBackZ) * 0.5;
      for (let i = 0; i <= loopSegs; i++) {
        const a = (i / loopSegs) * Math.PI * 2;
        // Superellipse contour hugging the vest front, sides, and back panel
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const px = Math.sign(ca) * Math.pow(Math.abs(ca), 0.72) * beltSideX;
        const pz = centerZ + Math.sign(sa) * Math.pow(Math.abs(sa), 0.78) * radZ;
        loopPts.push(new THREE.Vector3(px, by, pz));
      }
      const beltTube = buildParallelTransportTube(loopPts, () => 0.014, 8, true);
      beltStrapGeos.push(beltTube);

      // Add 3D Trident squeeze buckle at front center
      buckleGeos.push(...buildTridentBuckleGeos(by, beltFrontZ + 0.007));
    }

    const mergedBelts = safeMergeGeos(beltStrapGeos);
    if (mergedBelts) {
      const beltMesh = new THREE.Mesh(track(mergedBelts), strapMat);
      beltMesh.castShadow = true;
      vestGroup.add(beltMesh);
    }

    const mergedBuckles = safeMergeGeos(buckleGeos);
    if (mergedBuckles) {
      const buckleMesh = new THREE.Mesh(track(mergedBuckles), buckleMat);
      buckleMesh.castShadow = true;
      vestGroup.add(buckleMesh);
      explodeParts.push({ obj: buckleMesh, dx: 0, dy: 0, dz: 0.22 });
    }
  }

  groundGroupToZero(root, true);
  root.updateMatrixWorld(true);

  // Transform exact rear mount point into grounded `root` space so boat rail snaps have < 1mm error!
  const mountWorld = localMountPlugPos.clone();
  vestGroup.localToWorld(mountWorld);
  root.worldToLocal(mountWorld);
  const r4 = (v: number): number => Number(v.toFixed(4));

  const partSockets: PartSocket[] = [
    {
      id: 'pfd_rail_mount_plug',
      socketId: 'boat_safety_locker',
      role: 'plug',
      label: archetype === 2 ? 'Ring Buoy Rail Cradle Bracket' : 'Rear Rescue D-Ring Rail Hanger',
      protocol: 'USCG Quick-Release Cockpit Rail Safety Mount',
      position: [r4(mountWorld.x), r4(mountWorld.y), r4(mountWorld.z)],
      axis: [0, 0, -1],
      rotationEuler: [0, Math.PI, 0],
      connectsToId: 'boat_gaming2gamers_yacht_v1',
      interfaceSpec: { clearanceM: 0.004 },
    },
  ];

  const box = new THREE.Box3().setFromObject(root);
  const midY = r4((box.min.y + box.max.y) * 0.54);

  const restPositions = explodeParts.map((ep) => ep.obj.position.clone());

  const vrmAnchors = [
    {
      id: 'anchor_pfd_chest',
      role: 'strap_mount' as const,
      position: [0, midY, 0] as [number, number, number],
      rotationEuler: [0, 0, 0] as [number, number, number],
      label: archetype === 2 ? 'Ring Buoy Throw Harness' : 'Torso / Chest Harness Mount',
    },
    {
      id: 'anchor_pfd_grab',
      role: 'hand_grip_r' as const,
      position: [r4(0.21 * sizeScale), midY, r4(0.11 * sizeScale)] as [number, number, number],
      rotationEuler: [0, 0, 0] as [number, number, number],
      label: archetype === 2 ? 'Perimeter Braided Grab Rope' : 'Rescue Haul / Carry Handle',
    },
  ];

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: strobeActive >= 0.5,
    update: (_dt, elapsed, explodeM) => {
      const ex = clamp(explodeM, 0, 0.45);
      for (let i = 0; i < explodeParts.length; i++) {
        const ep = explodeParts[i];
        ep.obj.position.x = restPositions[i].x + ep.dx * ex * 2.4;
        ep.obj.position.y = restPositions[i].y + ep.dy * ex * 2.4;
        ep.obj.position.z = restPositions[i].z + ep.dz * ex * 2.4;
      }
      if (strobeActive >= 0.5) {
        const pulse = Math.pow(Math.max(0, Math.sin(elapsed * 7.5)), 6);
        strobeDomeMat.emissiveIntensity = 0.45 + pulse * 2.6;
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
