import * as THREE from 'three';
import {
  BagelToppingId,
  BreadSpreadId,
  BreadStyleId,
  computeMaillardToastPalette,
  STANDARD_BREAD_SLICE_ENVELOPE_M,
} from './breadMath';
import { createBreadCrumbTexture, createBreadCrustTexture } from './breadTextures';

/**
 * Builds the iconic mushroom-domed Pullman sandwich bread silhouette (or rustic sourdough oval)
 * in local 2D `(x, y)` centered on X with bottom edge resting cleanly at `y = 0` (`det = +1`).
 *
 * Designed to fit with millimeter precision inside the Countertop Pop-Up Toaster's
 * `FOOD_SOCKET_BREAD_SLOT_1..N` (`11.6 × 11.8 × 1.8 cm`).
 */
export function makeBreadSliceShape(
  style: BreadStyleId,
  widthM: number = STANDARD_BREAD_SLICE_ENVELOPE_M.lengthX,
  heightM: number = STANDARD_BREAD_SLICE_ENVELOPE_M.heightY,
  bitesTaken = 0,
): THREE.Shape {
  const hw = widthM * 0.5;
  const s = new THREE.Shape();

  if (style === 'country_sourdough') {
    // Organic rustic sourdough country-loaf slice (wide flat hearth bottom, high domed crust crown)
    const rBot = 0.014;
    s.moveTo(-hw + rBot, 0);
    s.lineTo(hw - rBot, 0);
    s.quadraticCurveTo(hw, 0, hw, rBot);
    s.bezierCurveTo(hw * 1.03, heightM * 0.45, hw * 0.84, heightM * 0.94, 0, heightM);
    if (bitesTaken >= 2) {
      // Scalloped bite taken out of top-left shoulder
      s.quadraticCurveTo(-hw * 0.36, heightM * 0.95, -hw * 0.32, heightM * 0.72);
      s.quadraticCurveTo(-hw * 0.56, heightM * 0.68, -hw * 0.74, heightM * 0.52);
    } else if (bitesTaken === 1) {
      s.quadraticCurveTo(-hw * 0.45, heightM * 0.96, -hw * 0.52, heightM * 0.78);
      s.quadraticCurveTo(-hw * 0.78, heightM * 0.76, -hw * 0.92, heightM * 0.6);
    }
    s.bezierCurveTo(-hw * 0.88, heightM * 0.88, -hw * 1.02, heightM * 0.44, -hw, rBot);
    s.quadraticCurveTo(-hw, 0, -hw + rBot, 0);
    s.closePath();
    return s;
  }

  // Classic mushroom-domed Pullman sandwich / multigrain slice (iconic pinched waist + puffed crown!)
  const waistY = heightM * 0.68;
  const crownShoulderW = hw * 1.02;
  const bodyW = hw * 0.92;
  const rBot = 0.011;

  s.moveTo(-bodyW + rBot, 0);
  s.lineTo(bodyW - rBot, 0);
  s.quadraticCurveTo(bodyW, 0, bodyW, rBot);
  s.lineTo(bodyW, waistY);
  // Right mushroom shoulder & rounded dome
  s.bezierCurveTo(crownShoulderW, waistY + 0.008, crownShoulderW, heightM * 0.94, hw * 0.48, heightM * 0.985);
  s.quadraticCurveTo(0, heightM * 1.015, -hw * 0.48, heightM * 0.985);
  // Optional bite notch on upper-left corner when eaten
  if (bitesTaken === 1) {
    s.quadraticCurveTo(-hw * 0.52, heightM * 0.82, -hw * 0.76, heightM * 0.78);
    s.lineTo(-bodyW, waistY * 0.96);
  } else if (bitesTaken >= 2) {
    s.quadraticCurveTo(-hw * 0.36, heightM * 0.74, -hw * 0.58, heightM * 0.64);
    s.quadraticCurveTo(-hw * 0.76, heightM * 0.52, -bodyW, waistY * 0.72);
  } else {
    s.bezierCurveTo(-crownShoulderW, heightM * 0.94, -crownShoulderW, waistY + 0.008, -bodyW, waistY);
  }
  s.lineTo(-bodyW, rBot);
  s.quadraticCurveTo(-bodyW, 0, -bodyW + rBot, 0);
  s.closePath();
  return s;
}

export interface LiveBreadSliceInstance {
  group: THREE.Group;
  setToastLevels: (frontToast01: number, backToast01: number) => void;
  setSpreadAndMelt: (spread: BreadSpreadId, melt01: number) => void;
}

/**
 * Shared reusable builder for a toaster-compatible 3D bread slice with:
 *  - Separate Crust Rim extrusion + independent Front (+Z) & Back (-Z) cellular crumb faces
 *    so the toaster can brown front and back faces independently (authentic Bagel / dual-coil!)
 *  - Optional 3D cold-to-melted butter pat (`ButterPatPivot`) that flattens & spreads smoothly
 *  - Bottom-center grounded at local `y = 0, x = 0, z = 0` ready for `FOOD_SOCKET_BREAD_SLOT_N`!
 */
export function buildProceduralBreadSliceMesh(
  opts: {
    seed: number;
    style: BreadStyleId;
    thicknessM?: number;
    frontToast01?: number;
    backToast01?: number;
    spread?: BreadSpreadId;
    butterMelt01?: number;
    bitesTaken?: number;
    includeButterPat?: boolean;
  },
  disposables: Array<{ dispose: () => void }>,
): LiveBreadSliceInstance {
  const thicknessM = opts.thicknessM ?? STANDARD_BREAD_SLICE_ENVELOPE_M.thicknessZ;
  const widthM = STANDARD_BREAD_SLICE_ENVELOPE_M.lengthX;
  const heightM = STANDARD_BREAD_SLICE_ENVELOPE_M.heightY;
  let frontToast = opts.frontToast01 ?? 0;
  let backToast = opts.backToast01 ?? frontToast;
  let spread: BreadSpreadId = opts.spread ?? 'none';
  let butterMelt01 = opts.butterMelt01 ?? 0;

  const group = new THREE.Group();
  group.name = 'ProceduralBreadSlice';

  const shape = makeBreadSliceShape(opts.style, widthM, heightM, opts.bitesTaken ?? 0);
  const coreDepth = Math.max(0.008, thicknessM - 0.004);
  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.0018,
    bevelSegments: 2,
    curveSegments: 16,
  });
  extrudeGeo.translate(0, 0, -coreDepth * 0.5);
  extrudeGeo.computeVertexNormals();
  disposables.push(extrudeGeo);

  // Normalize UVs on ShapeGeometry crumb face plates to [0..1] for crisp cellular texture mapping
  const crumbFaceGeo = new THREE.ShapeGeometry(shape, 16);
  const posAttr = crumbFaceGeo.attributes.position;
  const uvArr = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    uvArr[i * 2] = (posAttr.getX(i) + widthM * 0.5) / widthM;
    uvArr[i * 2 + 1] = posAttr.getY(i) / heightM;
  }
  crumbFaceGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  crumbFaceGeo.computeVertexNormals();
  disposables.push(crumbFaceGeo);

  const crustTex = createBreadCrustTexture(
    opts.seed + 13,
    { style: opts.style, toast01: Math.max(frontToast, backToast), flourDust: opts.style === 'country_sourdough' },
    disposables,
  );
  const crustMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map: crustTex ?? null,
    roughness: 0.84,
    metalness: 0.02,
  });

  const frontCrumbTex = createBreadCrumbTexture(
    opts.seed + 1,
    { style: opts.style, toast01: frontToast, spread, butterMelt01 },
    disposables,
  );
  const backCrumbTex = createBreadCrumbTexture(
    opts.seed + 2,
    { style: opts.style, toast01: backToast, spread: 'none', butterMelt01: 0 },
    disposables,
  );

  const frontCrumbMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map: frontCrumbTex.texture ?? null,
    roughness: computeMaillardToastPalette(opts.style, frontToast).toastRoughness,
    metalness: 0.02,
  });
  const backCrumbMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map: backCrumbTex.texture ?? null,
    roughness: computeMaillardToastPalette(opts.style, backToast).toastRoughness,
    metalness: 0.02,
  });
  disposables.push(crustMat, frontCrumbMat, backCrumbMat);

  // Outer crust body (with subtle extruded bevel lip)
  const crustBody = new THREE.Mesh(extrudeGeo, crustMat);
  crustBody.name = 'BreadCrustBody';
  crustBody.castShadow = true;
  crustBody.receiveShadow = true;
  group.add(crustBody);

  // Slightly inset Front (+Z) & Back (-Z) cellular crumb faces offset past bevelThickness (`+0.0022`)
  const faceZ = coreDepth * 0.5 + 0.00215;
  const frontCrumbMesh = new THREE.Mesh(crumbFaceGeo, frontCrumbMat);
  frontCrumbMesh.name = 'BreadFrontCrumbFace';
  frontCrumbMesh.scale.set(0.955, 0.955, 1);
  frontCrumbMesh.position.set(0, heightM * 0.022, faceZ);
  frontCrumbMesh.receiveShadow = true;
  group.add(frontCrumbMesh);

  const backCrumbMesh = new THREE.Mesh(crumbFaceGeo, backCrumbMat);
  backCrumbMesh.name = 'BreadBackCrumbFace';
  backCrumbMesh.scale.set(0.955, 0.955, 1);
  backCrumbMesh.rotation.y = Math.PI;
  backCrumbMesh.position.set(0, heightM * 0.022, -faceZ);
  backCrumbMesh.receiveShadow = true;
  group.add(backCrumbMesh);

  // Sculpted 3D Butter Pat on the front face (only visible when spread === 'butter')
  let butterPatMesh: THREE.Mesh | null = null;
  if (opts.includeButterPat !== false) {
    const patGeo = new THREE.BoxGeometry(0.028, 0.028, 0.0065);
    const patMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#fce284'),
      roughness: 0.24,
      metalness: 0.02,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
    });
    disposables.push(patGeo, patMat);
    butterPatMesh = new THREE.Mesh(patGeo, patMat);
    butterPatMesh.name = 'MeltingButterPat';
    butterPatMesh.position.set(0.004, heightM * 0.52, faceZ + 0.0032);
    butterPatMesh.rotation.z = 0.24;
    butterPatMesh.visible = spread === 'butter';
    group.add(butterPatMesh);
  }

  const syncVisuals = () => {
    frontCrumbTex.redraw({ style: opts.style, toast01: frontToast, spread, butterMelt01 });
    backCrumbTex.redraw({ style: opts.style, toast01: backToast, spread: 'none', butterMelt01: 0 });
    const fPal = computeMaillardToastPalette(opts.style, frontToast);
    const bPal = computeMaillardToastPalette(opts.style, backToast);
    // Melted butter or glossy jam adds specular sheen on top of crisp toasted crumb
    const spreadGloss = spread === 'butter' ? butterMelt01 * 0.34 : spread === 'strawberry_jam' ? 0.42 : 0;
    frontCrumbMat.roughness = Math.max(0.24, fPal.toastRoughness - spreadGloss);
    backCrumbMat.roughness = bPal.toastRoughness;

    if (butterPatMesh) {
      butterPatMesh.visible = spread === 'butter';
      const spreadXY = 1 + butterMelt01 * 0.85;
      const flattenZ = Math.max(0.18, 1 - butterMelt01 * 0.78);
      butterPatMesh.scale.set(spreadXY, spreadXY, flattenZ);
      butterPatMesh.position.z = faceZ + 0.0032 * flattenZ;
    }
  };

  syncVisuals();

  return {
    group,
    setToastLevels: (f: number, b: number) => {
      frontToast = Math.max(0, Math.min(1, f));
      backToast = Math.max(0, Math.min(1, b));
      syncVisuals();
    },
    setSpreadAndMelt: (nextSpread: BreadSpreadId, nextMelt01: number) => {
      spread = nextSpread;
      butterMelt01 = Math.max(0, Math.min(1, nextMelt01));
      syncVisuals();
    },
  };
}

export interface LiveBagelHalfInstance {
  group: THREE.Group;
  setToastLevel: (cutToast01: number) => void;
  setSpread: (spread: BreadSpreadId, melt01: number) => void;
}

/**
 * Shared reusable builder for a toaster-compatible Halved Artisan Bagel (`11.0 × 11.0 × 2.4 cm`).
 * Cut crumb face sits on `+Z` (or `-Z` if `cutSideSign === -1`) so when mounted inside the toaster
 * in Bagel Mode, the cut face points inward toward the glowing inner Nichrome heating elements!
 */
export function buildProceduralBagelHalfMesh(
  opts: {
    seed: number;
    topping: BagelToppingId;
    cutToast01?: number;
    spread?: BreadSpreadId;
    butterMelt01?: number;
    cutSideSign?: 1 | -1;
  },
  disposables: Array<{ dispose: () => void }>,
): LiveBagelHalfInstance {
  const cutSign = opts.cutSideSign ?? 1;
  let toast01 = opts.cutToast01 ?? 0;
  let spread: BreadSpreadId = opts.spread ?? 'none';
  let melt01 = opts.butterMelt01 ?? 0;

  const group = new THREE.Group();
  group.name = 'ProceduralBagelHalf';

  const outerR = 0.055; // 11.0 cm diameter authentic NY boiled bagel
  const holeR = 0.014;
  const majorR = (outerR + holeR) * 0.5;
  const tubeR = (outerR - holeR) * 0.5;

  // Dome half-torus boiled crust (clamped along Z so flat cut side sits at z = 0)
  const crustGeo = new THREE.TorusGeometry(majorR, tubeR, 14, 28);
  const pos = crustGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    // Flatten the cut-face hemisphere to z = 0 and puff the domed crust slightly
    if (cutSign > 0) {
      pos.setZ(i, z > 0 ? 0 : z * 1.12);
    } else {
      pos.setZ(i, z < 0 ? 0 : z * 1.12);
    }
  }
  crustGeo.translate(0, outerR, 0);
  crustGeo.computeVertexNormals();
  disposables.push(crustGeo);

  // Flat sliced crumb annulus (`RingGeometry`) sitting on the cut plane (z = ±0.0006)
  const cutFaceGeo = new THREE.RingGeometry(holeR * 0.96, outerR * 0.98, 28, 1);
  // Map UVs radially to [0..1]
  const cPos = cutFaceGeo.attributes.position;
  const cUv = new Float32Array(cPos.count * 2);
  for (let i = 0; i < cPos.count; i++) {
    cUv[i * 2] = (cPos.getX(i) + outerR) / (outerR * 2);
    cUv[i * 2 + 1] = (cPos.getY(i) + outerR) / (outerR * 2);
  }
  cutFaceGeo.setAttribute('uv', new THREE.BufferAttribute(cUv, 2));
  cutFaceGeo.computeVertexNormals();
  disposables.push(cutFaceGeo);

  const crustTex = createBreadCrustTexture(
    opts.seed + 31,
    { bagelTopping: opts.topping, toast01 },
    disposables,
  );
  const crustMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: crustTex ?? null,
    roughness: 0.44, // Boiled bagel crust has a signature malted sheen!
    metalness: 0.02,
    clearcoat: 0.35,
    clearcoatRoughness: 0.32,
  });

  const cutCrumbTex = createBreadCrumbTexture(
    opts.seed + 41,
    { style: 'pullman_white', toast01, spread, butterMelt01: melt01, isBagelCutFace: true },
    disposables,
  );
  const cutCrumbMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    map: cutCrumbTex.texture ?? null,
    roughness: 0.84,
    metalness: 0.02,
  });

  // Optional 3D thick whipped cream-cheese schmear ring
  const schmearGeo = new THREE.TorusGeometry(majorR, tubeR * 0.62, 10, 24);
  schmearGeo.scale(1, 1, 0.24);
  schmearGeo.translate(0, outerR, cutSign * 0.0042);
  const schmearMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#faf6ec'),
    roughness: 0.34,
    metalness: 0.01,
    clearcoat: 0.25,
  });
  disposables.push(crustMat, cutCrumbMat, schmearGeo, schmearMat);

  const crustMesh = new THREE.Mesh(crustGeo, crustMat);
  crustMesh.name = 'BagelBoiledCrust';
  crustMesh.castShadow = true;
  crustMesh.receiveShadow = true;
  group.add(crustMesh);

  const cutMesh = new THREE.Mesh(cutFaceGeo, cutCrumbMat);
  cutMesh.name = 'BagelSlicedCutFace';
  cutMesh.position.set(0, outerR, cutSign * 0.0006);
  if (cutSign < 0) cutMesh.rotation.y = Math.PI;
  cutMesh.receiveShadow = true;
  group.add(cutMesh);

  const schmearMesh = new THREE.Mesh(schmearGeo, schmearMat);
  schmearMesh.name = 'WhippedCreamCheeseSchmear';
  schmearMesh.visible = spread === 'cream_cheese';
  group.add(schmearMesh);

  const sync = () => {
    cutCrumbTex.redraw({
      style: 'pullman_white',
      toast01,
      spread,
      butterMelt01: melt01,
      isBagelCutFace: true,
    });
    const pal = computeMaillardToastPalette('pullman_white', toast01);
    cutCrumbMat.roughness = spread === 'butter' ? Math.max(0.28, pal.toastRoughness - melt01 * 0.35) : pal.toastRoughness;
    schmearMesh.visible = spread === 'cream_cheese';
  };
  sync();

  return {
    group,
    setToastLevel: (t: number) => {
      toast01 = Math.max(0, Math.min(1, t));
      sync();
    },
    setSpread: (nextSpread: BreadSpreadId, nextMelt01: number) => {
      spread = nextSpread;
      melt01 = Math.max(0, Math.min(1, nextMelt01));
      sync();
    },
  };
}
