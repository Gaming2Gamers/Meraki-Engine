import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import { makeCustomRecipe } from './recipeHelper';

export interface FresnelLanternParts {
  ironGeo: THREE.BufferGeometry;
  domeGeo: THREE.BufferGeometry;
  glassCylGeo: THREE.BufferGeometry;
  pedestalBrassGeo: THREE.BufferGeometry;
  lensBrassGeo: THREE.BufferGeometry;
  lensGlassGeo: THREE.BufferGeometry;
  lampCoreGeo: THREE.BufferGeometry;
  beamConeGeo: THREE.BufferGeometry | null;
  lensCenterY: number;
}

/**
 * Builds the Cast-Iron Storm Parapet, Helical-Glazed Lantern Room, Rotating First-Order
 * Catadioptric Fresnel Prism Lens, Brass Pedestal, and Copper/Iron Cupola Dome.
 */
export function buildFresnelLanternParts(
  radius: number,
  showFogBeams: boolean,
  beamLength: number,
  bullseyes: number,
): FresnelLanternParts {
  const ironParts: THREE.BufferGeometry[] = [];
  const domeParts: THREE.BufferGeometry[] = [];
  const pedestalParts: THREE.BufferGeometry[] = [];
  const lensBrassParts: THREE.BufferGeometry[] = [];
  const lensGlassParts: THREE.BufferGeometry[] = [];
  const beamParts: THREE.BufferGeometry[] = [];

  const R = radius;
  const parapetH = R * 0.72;
  const glassH = R * 1.48;
  const domeBaseY = parapetH + glassH;

  // 1. Cast-Iron Storm Parapet Base + Upper Cornice Ring + Helical Diamond Glazing Astragals
  const parapet = new THREE.CylinderGeometry(R, R * 1.03, parapetH, 20);
  parapet.translate(0, parapetH * 0.5, 0);
  ironParts.push(parapet);

  const lowerRim = new THREE.TorusGeometry(R * 1.02, R * 0.045, 8, 24);
  lowerRim.rotateX(Math.PI / 2);
  lowerRim.translate(0, parapetH, 0);
  ironParts.push(lowerRim);

  const upperRim = new THREE.TorusGeometry(R * 1.04, R * 0.055, 8, 24);
  upperRim.rotateX(Math.PI / 2);
  upperRim.translate(0, domeBaseY, 0);
  ironParts.push(upperRim);

  // 10 Diagonal Helical Diamond Glazing Bars (criss-cross astragals characteristic of historic lighthouses)
  const astragalCount = 10;
  const _UP = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < astragalCount; i++) {
    const a0 = (i / astragalCount) * Math.PI * 2;
    const a1 = a0 + (Math.PI * 2) / astragalCount;
    const a2 = a0 - (Math.PI * 2) / astragalCount;
    const pBot = new THREE.Vector3(Math.cos(a0) * R, parapetH, Math.sin(a0) * R);
    for (const aTop of [a1, a2]) {
      const pTop = new THREE.Vector3(Math.cos(aTop) * R, domeBaseY, Math.sin(aTop) * R);
      const dir = new THREE.Vector3().subVectors(pTop, pBot);
      const len = dir.length();
      const mid = new THREE.Vector3().addVectors(pBot, pTop).multiplyScalar(0.5);
      const bar = new THREE.CylinderGeometry(R * 0.018, R * 0.018, len, 6);
      const q = new THREE.Quaternion().setFromUnitVectors(_UP, dir.normalize());
      bar.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
      ironParts.push(bar);
    }
  }

  // 2. Curved Lantern Glass Cylinder (slightly inset inside astragal frame)
  const glassCylGeo = new THREE.CylinderGeometry(R * 0.96, R * 0.96, glassH, 24, 1, true);
  glassCylGeo.translate(0, parapetH + glassH * 0.5, 0);

  // 3. Domed Roof Cupola + Ventilator Ball + Finial Lightning Spire
  const domeH = R * 0.92;
  const domeProf = [
    new THREE.Vector2(R * 1.08, domeBaseY),
    new THREE.Vector2(R * 1.02, domeBaseY + domeH * 0.25),
    new THREE.Vector2(R * 0.78, domeBaseY + domeH * 0.62),
    new THREE.Vector2(R * 0.40, domeBaseY + domeH * 0.88),
    new THREE.Vector2(R * 0.14, domeBaseY + domeH),
    new THREE.Vector2(0.004, domeBaseY + domeH + R * 0.04),
  ];
  const domeBody = new THREE.LatheGeometry(domeProf, 24);
  domeParts.push(domeBody);

  // Ventilator sphere + lightning spire
  const ventNeck = new THREE.CylinderGeometry(R * 0.10, R * 0.13, R * 0.22, 12);
  ventNeck.translate(0, domeBaseY + domeH + R * 0.10, 0);
  domeParts.push(ventNeck);

  const ventBall = new THREE.SphereGeometry(R * 0.19, 14, 10);
  ventBall.translate(0, domeBaseY + domeH + R * 0.32, 0);
  domeParts.push(ventBall);

  const spire = new THREE.CylinderGeometry(R * 0.014, R * 0.036, R * 0.68, 8);
  spire.translate(0, domeBaseY + domeH + R * 0.78, 0);
  domeParts.push(spire);

  // 4. Brass Pedestal Clockwork Table inside Lantern
  const pedH = R * 0.46;
  const ped = new THREE.CylinderGeometry(R * 0.34, R * 0.44, pedH, 16);
  ped.translate(0, parapetH + pedH * 0.5, 0);
  pedestalParts.push(ped);

  const chariotRing = new THREE.TorusGeometry(R * 0.46, R * 0.035, 8, 20);
  chariotRing.rotateX(Math.PI / 2);
  chariotRing.translate(0, parapetH + pedH, 0);
  pedestalParts.push(chariotRing);

  // 5. Rotating First-Order Catadioptric Fresnel Prism Drum (centered around local origin for spin!)
  const lensCenterY = parapetH + pedH + R * 0.56;
  const lensR = R * 0.54;
  const lensH = R * 0.96;

  // Concentric stepped dioptric & catadioptric prism rings
  const ringCount = 9;
  for (let i = 0; i < ringCount; i++) {
    const t = i / (ringCount - 1) - 0.5; // -0.5 to +0.5
    const ry = t * lensH;
    const crownR = lensR * (1.0 - t * t * 0.72);
    const prism = new THREE.TorusGeometry(crownR, R * 0.044, 6, 22);
    prism.rotateX(Math.PI / 2);
    prism.translate(0, ry, 0);
    lensGlassParts.push(prism);
  }

  // Brass vertical meridian struts & bullseye flash panels
  const bCount = Math.max(2, Math.min(6, Math.round(bullseyes)));
  for (let b = 0; b < bCount; b++) {
    const a = (b / bCount) * Math.PI * 2;
    const strut = new THREE.CylinderGeometry(R * 0.022, R * 0.022, lensH * 1.05, 8);
    strut.translate(Math.cos(a) * lensR * 1.02, 0, Math.sin(a) * lensR * 1.02);
    lensBrassParts.push(strut);

    // Bullseye magnifying ring centered between struts
    const ba = a + Math.PI / bCount;
    const bullFrame = new THREE.TorusGeometry(R * 0.22, R * 0.026, 8, 16);
    bullFrame.rotateY(Math.PI / 2 - ba);
    bullFrame.translate(Math.cos(ba) * lensR * 0.98, 0, Math.sin(ba) * lensR * 0.98);
    lensBrassParts.push(bullFrame);

    const bullLens = new THREE.CylinderGeometry(R * 0.19, R * 0.19, R * 0.06, 14);
    bullLens.rotateZ(Math.PI / 2);
    bullLens.rotateY(-ba);
    bullLens.translate(Math.cos(ba) * lensR * 0.96, 0, Math.sin(ba) * lensR * 0.96);
    lensGlassParts.push(bullLens);

    if (showFogBeams && b < 2) {
      const bLen = Math.max(0.42, Math.min(1.4, beamLength));
      const cone = new THREE.ConeGeometry(bLen * 0.19, bLen, 14, 1, true);
      cone.rotateZ(Math.PI / 2);
      cone.translate(lensR + bLen * 0.5, 0, 0);
      cone.rotateY(-ba);
      beamParts.push(cone);
    }
  }
  for (const ry of [-lensH * 0.5, lensH * 0.5]) {
    const capRing = new THREE.TorusGeometry(lensR * 0.82, R * 0.032, 8, 20);
    capRing.rotateX(Math.PI / 2);
    capRing.translate(0, ry, 0);
    lensBrassParts.push(capRing);
  }

  // Glowing Tungsten Oil-Vapor Lamp Mantle Core
  const lampCoreGeo = new THREE.SphereGeometry(R * 0.22, 14, 10);

  return {
    ironGeo: mergeStaticGeometries(ironParts),
    domeGeo: mergeStaticGeometries(domeParts),
    glassCylGeo,
    pedestalBrassGeo: mergeStaticGeometries(pedestalParts),
    lensBrassGeo: mergeStaticGeometries(lensBrassParts),
    lensGlassGeo: mergeStaticGeometries(lensGlassParts),
    lampCoreGeo,
    beamConeGeo: beamParts.length > 0 ? mergeStaticGeometries(beamParts) : null,
    lensCenterY,
  };
}

export interface LighthouseSpiralStairParts {
  ironGeo: THREE.BufferGeometry;
  brassGeo: THREE.BufferGeometry;
  weightGeo: THREE.BufferGeometry;
}

/**
 * Builds the interior helical Cast-Iron Spiral Staircase, intermediate landings,
 * continuous swept brass handrail, balusters, and descending Fresnel clockwork weight.
 */
export function buildLighthouseSpiralStairParts(
  height: number,
  bottomRadius: number,
  topRadius: number,
  turns: number,
  stepCount: number,
): LighthouseSpiralStairParts {
  const ironParts: THREE.BufferGeometry[] = [];
  const brassParts: THREE.BufferGeometry[] = [];
  const weightParts: THREE.BufferGeometry[] = [];

  const steps = Math.max(18, Math.min(64, Math.round(stepCount)));

  // 1. Central Cast-Iron Column & Clockwork Weight Tube
  const colR = Math.max(0.032, topRadius * 0.22);
  const column = new THREE.CylinderGeometry(colR, colR * 1.15, height, 12);
  column.translate(0, height * 0.5, 0);
  ironParts.push(column);

  const railPts: THREE.Vector3[] = [];
  const totalAng = turns * Math.PI * 2;

  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const y = t * (height - 0.08) + 0.04;
    const ang = t * totalAng;
    const outerR = THREE.MathUtils.lerp(bottomRadius, topRadius, t);
    const treadLen = Math.max(0.08, outerR - colR);
    const treadW = Math.max(0.055, (outerR * 2 * Math.PI) / Math.max(12, steps / turns) * 1.15);

    // Cast-iron perforated wedge tread
    const tread = makeChamferedBoxGeo(treadLen, 0.016, treadW, 0.003, 1);
    tread.translate(colR + treadLen * 0.48, y, 0);
    tread.rotateY(-ang);
    ironParts.push(tread);

    // Outer brass baluster post every 2nd step
    const railR = outerR - 0.022;
    const railH = Math.max(0.11, height * 0.058);
    if (i % 2 === 0 || i === steps - 1) {
      const bal = new THREE.CylinderGeometry(0.0055, 0.0065, railH, 6);
      bal.translate(Math.cos(ang) * railR, y + railH * 0.5, Math.sin(ang) * railR);
      brassParts.push(bal);
    }
    railPts.push(new THREE.Vector3(Math.cos(ang) * railR, y + railH, Math.sin(ang) * railR));
  }

  // Continuous helical brass handrail tube along the staircase
  if (railPts.length >= 4) {
    const railCurve = new THREE.CatmullRomCurve3(railPts);
    const railTube = new THREE.TubeGeometry(railCurve, Math.min(72, steps * 2), 0.009, 7, false);
    brassParts.push(railTube);
  }

  // Intermediate service rest landing ring halfway up
  const midR = (bottomRadius + topRadius) * 0.5;
  const midLanding = new THREE.CylinderGeometry(midR * 0.96, midR * 0.96, 0.022, 18, 1, false, 0, Math.PI * 0.7);
  midLanding.translate(0, height * 0.5, 0);
  ironParts.push(midLanding);

  // Brass Clockwork Drive Weight suspended beside central column
  const weightY = height * 0.42;
  const wCyl = new THREE.CylinderGeometry(colR * 0.85, colR * 0.85, height * 0.14, 12);
  wCyl.translate(-colR * 2.1, weightY, 0);
  weightParts.push(wCyl);

  const wCable = new THREE.CylinderGeometry(0.004, 0.004, height - weightY, 6);
  wCable.translate(-colR * 2.1, weightY + (height - weightY) * 0.5, 0);
  brassParts.push(wCable);

  return {
    ironGeo: mergeStaticGeometries(ironParts),
    brassGeo: mergeStaticGeometries(brassParts),
    weightGeo: mergeStaticGeometries(weightParts),
  };
}

export const LIGHTHOUSE_FRESNEL_LANTERN_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'lighthouse_fresnel_lantern',
  shortLabel: 'Fresnel Lens & Cupola',
  name: 'First-Order Catadioptric Fresnel Prism Lens & Glazed Cupola',
  category: 'Architecture & Maritime',
  description:
    'Standalone maritime beacon lantern room with cast-iron parapet, helical diamond glazing astragals, rotating First-Order catadioptric Fresnel glass prism drum, brass clockwork table, and domed cupola.',
  sliders: [
    { key: 'lanternRadius', label: 'Lantern Radius', min: 0.28, max: 0.58, step: 0.02, unit: 'm' },
    { key: 'bullseyes', label: 'Bullseye Flash Panels', min: 2, max: 6, step: 1, unit: 'panels' },
    { key: 'domeFinish', label: 'Cupola (0=Verdigris 1=Red 2=Brass)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'showFogBeams', label: 'Volumetric Fog Beams', min: 0, max: 1, step: 1, unit: '' },
    { key: 'beamLength', label: 'Beam Reach', min: 0.5, max: 1.4, step: 0.05, unit: 'm' },
    { key: 'spinRpm', label: 'Optic Rotation Speed', min: 0, max: 12, step: 1, unit: 'rpm' },
  ],
  presets: [
    {
      id: 'fresnel_verdigris_classic',
      label: 'First-Order Verdigris Dome',
      recipe: makeCustomRecipe({
        customAssetId: 'lighthouse_fresnel_lantern',
        presetId: 'fresnel_verdigris_classic',
        name: 'First-Order Fresnel & Verdigris Cupola',
        seed: 8401,
        geometryParams: { lanternRadius: 0.44, bullseyes: 4, domeFinish: 0, showFogBeams: 1, beamLength: 0.95, spinRpm: 5 },
        materialPreset: 'optical_glass',
        baseColor: '#3b7a6b',
        accentColor: '#f5b041',
        colliderStrategy: 'convex_hull',
        massKg: 1450,
        foleyProfile: 'glass_clink',
        paddingM: 0.01,
      }),
    },
    {
      id: 'fresnel_crimson_iron',
      label: 'Crimson Cast-Iron Lantern',
      recipe: makeCustomRecipe({
        customAssetId: 'lighthouse_fresnel_lantern',
        presetId: 'fresnel_crimson_iron',
        name: 'Crimson Cast-Iron Fresnel Lantern',
        seed: 8402,
        geometryParams: { lanternRadius: 0.46, bullseyes: 6, domeFinish: 1, showFogBeams: 1, beamLength: 1.05, spinRpm: 7 },
        materialPreset: 'optical_glass',
        baseColor: '#9e1c20',
        accentColor: '#fbbf24',
        colliderStrategy: 'convex_hull',
        massKg: 1580,
        foleyProfile: 'glass_clink',
        paddingM: 0.01,
      }),
    },
    {
      id: 'fresnel_gilded_museum',
      label: 'Gilded Brass Museum Optic',
      recipe: makeCustomRecipe({
        customAssetId: 'lighthouse_fresnel_lantern',
        presetId: 'fresnel_gilded_museum',
        name: 'Gilded Brass Museum Fresnel Optic',
        seed: 8403,
        geometryParams: { lanternRadius: 0.48, bullseyes: 4, domeFinish: 2, showFogBeams: 0, beamLength: 0.8, spinRpm: 4 },
        materialPreset: 'optical_glass',
        baseColor: '#c89b3c',
        accentColor: '#fde68a',
        colliderStrategy: 'convex_hull',
        massKg: 1320,
        foleyProfile: 'glass_clink',
        paddingM: 0.01,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const radius = gp.lanternRadius ?? 0.44;
    const bullseyes = Math.round(gp.bullseyes ?? 4);
    const domeFinish = Math.round(gp.domeFinish ?? 0);
    const showFogBeams = (gp.showFogBeams ?? 1) >= 0.5;
    const beamLength = gp.beamLength ?? 0.95;
    const spinRpm = gp.spinRpm ?? 5;

    const disposables: Array<{ dispose: () => void }> = [];
    const built = buildFresnelLanternParts(radius, showFogBeams, beamLength, bullseyes);

    const domeColors = [0x3d7d6e, 0x9b1c20, 0xc79a3b];
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1f252e, metalness: 0.72, roughness: 0.38 });
    const domeMat = new THREE.MeshStandardMaterial({ color: domeColors[domeFinish] ?? 0x3d7d6e, metalness: domeFinish === 1 ? 0.45 : 0.78, roughness: domeFinish === 0 ? 0.44 : 0.28 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a442, metalness: 0.88, roughness: 0.22 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xdbf0ff, transparent: true, opacity: 0.26, roughness: 0.08, metalness: 0.05, side: THREE.DoubleSide });
    const prismGlassMat = new THREE.MeshPhysicalMaterial({ color: 0xfff8e2, transparent: true, opacity: 0.72, roughness: 0.06, metalness: 0.12, clearcoat: 1.0 });
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff5c0, emissive: 0xffc857, emissiveIntensity: 2.8, roughness: 0.1 });
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe8a3, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });

    disposables.push(
      built.ironGeo, built.domeGeo, built.glassCylGeo, built.pedestalBrassGeo,
      built.lensBrassGeo, built.lensGlassGeo, built.lampCoreGeo,
      ironMat, domeMat, brassMat, glassMat, prismGlassMat, lampMat, beamMat,
    );
    if (built.beamConeGeo) disposables.push(built.beamConeGeo);

    const root = new THREE.Group();
    root.name = 'lighthouse_fresnel_lantern_root';

    const roomTier = new THREE.Group();
    roomTier.name = 'lantern_glazed_room';
    const im = new THREE.Mesh(built.ironGeo, ironMat);
    im.castShadow = true;
    roomTier.add(im, new THREE.Mesh(built.glassCylGeo, glassMat), new THREE.Mesh(built.pedestalBrassGeo, brassMat));

    const domeTier = new THREE.Group();
    domeTier.name = 'lantern_cupola_dome';
    const dm = new THREE.Mesh(built.domeGeo, domeMat);
    dm.castShadow = true;
    domeTier.add(dm);

    const lensSpinGroup = new THREE.Group();
    lensSpinGroup.name = 'fresnel_lens_spin';
    lensSpinGroup.position.y = built.lensCenterY;
    lensSpinGroup.add(
      new THREE.Mesh(built.lensBrassGeo, brassMat),
      new THREE.Mesh(built.lensGlassGeo, prismGlassMat),
      new THREE.Mesh(built.lampCoreGeo, lampMat),
    );
    if (built.beamConeGeo) {
      const beamMesh = new THREE.Mesh(built.beamConeGeo, beamMat);
      beamMesh.userData.ignoreCollider = true;
      lensSpinGroup.add(beamMesh);
    }

    root.add(roomTier, lensSpinGroup, domeTier);

    return {
      root,
      needsContinuousLoop: spinRpm > 0,
      update(_dt, elapsed, explodeM) {
        domeTier.position.y = explodeM * 1.1;
        lensSpinGroup.position.y = built.lensCenterY + explodeM * 0.45;
        if (spinRpm > 0) {
          lensSpinGroup.rotation.y = elapsed * (spinRpm / 60) * Math.PI * 2;
        }
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const r = recipe.geometryParams.lanternRadius ?? 0.44;
    return `
  const base = new THREE.Mesh(new THREE.CylinderGeometry(${r.toFixed(3)}, ${(r * 1.03).toFixed(3)}, ${(r * 0.72).toFixed(3)}, 20), secondaryMat);
  base.position.y = ${(r * 0.36).toFixed(3)};
  root.add(base);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(${(r * 0.54).toFixed(3)}, ${(r * 0.54).toFixed(3)}, ${(r * 0.96).toFixed(3)}, 18), accentMat);
  lens.position.y = ${(r * 1.46).toFixed(3)};
  root.add(lens);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(${(r * 1.02).toFixed(3)}, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), primaryMat);
  dome.position.y = ${(r * 2.2).toFixed(3)};
  root.add(dome);`;
  },
};

export const LIGHTHOUSE_SPIRAL_STAIR_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'lighthouse_spiral_stair',
  shortLabel: 'Helical Spiral Staircase',
  name: 'Cast-Iron Lighthouse Helical Spiral Staircase & Clockwork Weight',
  category: 'Architecture & Maritime',
  description:
    'Interior cast-iron helical spiral staircase with central fluted column, chamfered radial treads, swept brass handrail & balusters, rest landing, and suspended brass Fresnel clockwork weight.',
  sliders: [
    { key: 'heightM', label: 'Stairwell Height', min: 1.4, max: 3.4, step: 0.1, unit: 'm' },
    { key: 'bottomRadius', label: 'Base Radius', min: 0.28, max: 0.56, step: 0.02, unit: 'm' },
    { key: 'topRadius', label: 'Top Taper Radius', min: 0.2, max: 0.44, step: 0.02, unit: 'm' },
    { key: 'turns', label: 'Helical Turns', min: 1.5, max: 4.0, step: 0.25, unit: 'turns' },
    { key: 'stepCount', label: 'Step Treads', min: 22, max: 56, step: 2, unit: 'steps' },
    { key: 'clockSpeed', label: 'Weight Drop Sim', min: 0, max: 1, step: 0.1, unit: 'x' },
  ],
  presets: [
    {
      id: 'stair_classic_3turn',
      label: 'Classic 3-Turn Cast-Iron',
      recipe: makeCustomRecipe({
        customAssetId: 'lighthouse_spiral_stair',
        presetId: 'stair_classic_3turn',
        name: 'Classic 3-Turn Spiral Staircase',
        seed: 8451,
        geometryParams: { heightM: 2.3, bottomRadius: 0.44, topRadius: 0.30, turns: 2.75, stepCount: 40, clockSpeed: 0.4 },
        baseColor: '#252b34',
        accentColor: '#e5b84b',
        massKg: 1800,
        paddingM: 0.01,
      }),
    },
    {
      id: 'stair_tall_hatteras',
      label: 'Tall Tapered Tower Core',
      recipe: makeCustomRecipe({
        customAssetId: 'lighthouse_spiral_stair',
        presetId: 'stair_tall_hatteras',
        name: 'Tall Tapered Spiral Stair Core',
        seed: 8452,
        geometryParams: { heightM: 3.0, bottomRadius: 0.48, topRadius: 0.26, turns: 3.5, stepCount: 50, clockSpeed: 0.5 },
        baseColor: '#1f252e',
        accentColor: '#f5b041',
        massKg: 2400,
        paddingM: 0.01,
      }),
    },
    {
      id: 'stair_compact_reef',
      label: 'Compact Reef Watch Stair',
      recipe: makeCustomRecipe({
        customAssetId: 'lighthouse_spiral_stair',
        presetId: 'stair_compact_reef',
        name: 'Compact Reef Watch Spiral Stair',
        seed: 8453,
        geometryParams: { heightM: 1.6, bottomRadius: 0.36, topRadius: 0.34, turns: 1.75, stepCount: 26, clockSpeed: 0.3 },
        baseColor: '#2d3540',
        accentColor: '#fbbf24',
        massKg: 1100,
        paddingM: 0.01,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const heightM = gp.heightM ?? 2.3;
    const bottomRadius = gp.bottomRadius ?? 0.44;
    const topRadius = gp.topRadius ?? 0.30;
    const turns = gp.turns ?? 2.75;
    const stepCount = Math.round(gp.stepCount ?? 40);
    const clockSpeed = gp.clockSpeed ?? 0.4;

    const disposables: Array<{ dispose: () => void }> = [];
    const built = buildLighthouseSpiralStairParts(heightM, bottomRadius, topRadius, turns, stepCount);

    const ironMat = new THREE.MeshStandardMaterial({ color: 0x262d36, metalness: 0.78, roughness: 0.40 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a442, metalness: 0.88, roughness: 0.22 });
    disposables.push(built.ironGeo, built.brassGeo, built.weightGeo, ironMat, brassMat);

    const root = new THREE.Group();
    root.name = 'lighthouse_spiral_stair_root';

    const stairTier = new THREE.Group();
    stairTier.name = 'spiral_cast_iron_treads';
    const im = new THREE.Mesh(built.ironGeo, ironMat);
    im.castShadow = true;
    stairTier.add(im);

    const railTier = new THREE.Group();
    railTier.name = 'spiral_brass_handrail';
    const bm = new THREE.Mesh(built.brassGeo, brassMat);
    bm.castShadow = true;
    railTier.add(bm);

    const weightTier = new THREE.Group();
    weightTier.name = 'clockwork_weight_tier';
    weightTier.add(new THREE.Mesh(built.weightGeo, brassMat));

    root.add(stairTier, railTier, weightTier);

    return {
      root,
      needsContinuousLoop: clockSpeed > 0,
      update(_dt, elapsed, explodeM) {
        railTier.position.y = explodeM * 0.7;
        weightTier.position.y = Math.sin(elapsed * 0.9 * clockSpeed) * heightM * 0.14 - explodeM * 0.3;
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const h = recipe.geometryParams.heightM ?? 2.3;
    const r = recipe.geometryParams.bottomRadius ?? 0.44;
    return `
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, ${h.toFixed(2)}, 12), primaryMat);
  col.position.y = ${(h * 0.5).toFixed(2)};
  root.add(col);
  for (let i = 0; i < 32; i++) {
    const t = i / 32;
    const a = t * Math.PI * 5.5;
    const step = new THREE.Mesh(new THREE.BoxGeometry(${(r * 0.82).toFixed(3)}, 0.018, 0.08), secondaryMat);
    step.position.set(Math.cos(a) * ${(r * 0.5).toFixed(3)}, t * ${h.toFixed(2)}, Math.sin(a) * ${(r * 0.5).toFixed(3)});
    step.rotation.y = -a;
    root.add(step);
  }`;
  },
};
