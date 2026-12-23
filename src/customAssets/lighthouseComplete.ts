import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import {
  buildFresnelLanternParts,
  buildLighthouseSpiralStairParts,
} from './lighthouseOpticsStairs';
import { makeCustomRecipe } from './recipeHelper';

function createDaymarkTexture(
  pattern: number, // 0=Hatteras Spiral, 1=Horizontal Bands, 2=New England Top Band, 3=Checkerboard
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#f2efe6';
  ctx.fillRect(0, 0, 512, 512);

  if (pattern === 0) {
    // Iconic Cape Hatteras diagonal black & white barber-pole spiral
    ctx.fillStyle = '#181c22';
    ctx.beginPath();
    for (let k = -2; k < 6; k++) {
      const x0 = k * 256;
      ctx.moveTo(x0, 0);
      ctx.lineTo(x0 + 128, 0);
      ctx.lineTo(x0 + 128 + 512, 512);
      ctx.lineTo(x0 + 512, 512);
      ctx.closePath();
    }
    ctx.fill();
  } else if (pattern === 1) {
    // Classic maritime red & white horizontal daymark bands
    ctx.fillStyle = '#b42323';
    for (let b = 0; b < 5; b += 2) {
      ctx.fillRect(0, (b / 5) * 512, 512, 512 / 5);
    }
  } else if (pattern === 2) {
    // Whitewashed granite with bold crimson upper band
    ctx.fillStyle = '#a82022';
    ctx.fillRect(0, 48, 512, 130);
    ctx.fillStyle = '#222831';
    ctx.fillRect(0, 440, 512, 72);
  } else {
    // High-contrast coastal diamond checkerboard
    ctx.fillStyle = '#b42323';
    const cell = 64;
    for (let y = 0; y < 512; y += cell) {
      for (let x = 0; x < 512; x += cell) {
        if (((x / cell + y / cell) & 1) === 0) {
          ctx.fillRect(x, y, cell, cell);
        }
      }
    }
  }

  // Subtle weathered masonry mortar courses
  ctx.strokeStyle = 'rgba(30, 35, 42, 0.14)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 512; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(tex);
  return tex;
}

/**
 * Parametric Maritime Lighthouse Beacon — Complete architectural-scale (~1:7) coastal beacon.
 * Features Granite Ashlar Plinth OR Offshore 6-Pile Cast-Iron Screw-Pile Reef Rig,
 * tapered hollow masonry shaft with procedural daymark texture & parametric 0°-150° section cutaway
 * revealing the full cast-iron helical spiral staircase + brass clockwork weight inside,
 * corbeled watch gallery + brass diaphone foghorn trumpets, rotating First-Order Fresnel Lantern Cupola,
 * and optional attached Victorian brick Keeper's Cottage!
 */
export const LIGHTHOUSE_COMPLETE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'lighthouse_beacon_v2',
  shortLabel: 'Maritime Lighthouse',
  name: 'Parametric Maritime Lighthouse, Fresnel Optics & Spiral Cutaway',
  category: 'Architecture & Maritime',
  description:
    'Complete maritime lighthouse with Granite Plinth or Offshore Screw-Pile Rig, daymark-painted tapered masonry shaft, live cutaway revealing helical cast-iron spiral staircase, corbeled gallery + diaphone foghorns, rotating Fresnel lens cupola, and optional Victorian Keeper\'s Cottage.',
  sliders: [
    { key: 'towerHeightM', label: 'Tower Height', min: 1.9, max: 3.6, step: 0.1, unit: 'm' },
    { key: 'daymarkStyle', label: 'Daymark (0-3 Pattern)', min: 0, max: 3, step: 1, unit: '' },
    { key: 'cutawayDeg', label: 'Shaft Cutaway Angle', min: 0, max: 145, step: 5, unit: '°' },
    { key: 'baseMode', label: 'Base (0=Granite 1=Reef Rig)', min: 0, max: 1, step: 1, unit: '' },
    { key: 'domeFinish', label: 'Cupola (0=Verdigris 1=Red 2=Brass)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'includeCottage', label: 'Keeper\'s Cottage', min: 0, max: 1, step: 1, unit: '' },
    { key: 'showFogBeams', label: 'Searchlight Fog Beams', min: 0, max: 1, step: 1, unit: '' },
    { key: 'spinRpm', label: 'Fresnel Spin Speed', min: 0, max: 10, step: 1, unit: 'rpm' },
  ],
  presets: [
    {
      id: 'lh_hatteras_spiral',
      label: 'Hatteras Spiral Beacon',
      recipe: makeCustomRecipe({
        customAssetId: 'lighthouse_beacon_v2',
        presetId: 'lh_hatteras_spiral',
        name: 'Cape Hatteras Spiral Lighthouse',
        seed: 8501,
        geometryParams: { towerHeightM: 2.4, daymarkStyle: 0, cutawayDeg: 0, baseMode: 0, domeFinish: 1, includeCottage: 1, showFogBeams: 1, spinRpm: 5 },
        baseColor: '#f2efe6',
        accentColor: '#b42323',
        colliderStrategy: 'convex_hull',
        massKg: 48000,
        foleyProfile: 'stone_crunch',
        paddingM: 0.015,
      }),
    },
    {
      id: 'lh_maine_cutaway',
      label: 'Maine Granite Cutaway',
      recipe: makeCustomRecipe({
        customAssetId: 'lighthouse_beacon_v2',
        presetId: 'lh_maine_cutaway',
        name: 'Maine Granite Cutaway Lighthouse',
        seed: 8502,
        geometryParams: { towerHeightM: 2.3, daymarkStyle: 1, cutawayDeg: 115, baseMode: 0, domeFinish: 0, includeCottage: 1, showFogBeams: 1, spinRpm: 6 },
        baseColor: '#edeae0',
        accentColor: '#3d7d6e',
        colliderStrategy: 'convex_hull',
        massKg: 42000,
        foleyProfile: 'stone_crunch',
        paddingM: 0.015,
      }),
    },
    {
      id: 'lh_screw_pile_reef',
      label: 'Screw-Pile Reef Rig',
      recipe: makeCustomRecipe({
        customAssetId: 'lighthouse_beacon_v2',
        presetId: 'lh_screw_pile_reef',
        name: 'Offshore Screw-Pile Reef Lighthouse',
        seed: 8503,
        geometryParams: { towerHeightM: 2.25, daymarkStyle: 2, cutawayDeg: 75, baseMode: 1, domeFinish: 2, includeCottage: 0, showFogBeams: 1, spinRpm: 7 },
        baseColor: '#e8e4d8',
        accentColor: '#c79a3b',
        colliderStrategy: 'convex_hull',
        massKg: 26000,
        paddingM: 0.015,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const totalH = THREE.MathUtils.clamp(gp.towerHeightM ?? 2.4, 1.8, 3.7);
    const daymarkStyle = Math.round(gp.daymarkStyle ?? 0);
    const cutawayDeg = THREE.MathUtils.clamp(gp.cutawayDeg ?? 0, 0, 150);
    const baseMode = Math.round(gp.baseMode ?? 0);
    const domeFinish = Math.round(gp.domeFinish ?? 1);
    const includeCottage = (gp.includeCottage ?? 1) >= 0.5 && baseMode === 0;
    const showFogBeams = (gp.showFogBeams ?? 1) >= 0.5;
    const spinRpm = gp.spinRpm ?? 5;

    const disposables: Array<{ dispose: () => void }> = [];
    const daymarkTex = createDaymarkTexture(daymarkStyle, disposables);

    const plinthParts: THREE.BufferGeometry[] = [];
    const ironParts: THREE.BufferGeometry[] = [];
    const brickParts: THREE.BufferGeometry[] = [];
    const roofParts: THREE.BufferGeometry[] = [];
    const windowGlowParts: THREE.BufferGeometry[] = [];
    const brassParts: THREE.BufferGeometry[] = [];

    const baseR = 0.42;
    const topR = 0.27;
    const plinthH = baseMode === 1 ? 0.66 : 0.34;
    const shaftH = totalH - plinthH - 0.68; // reserve top 0.68m for gallery + Fresnel lantern cupola
    const wallThick = 0.068;

    // 1. Foundation: Granite Ashlar Octagonal Plinth OR Offshore 6-Pile Screw-Pile Reef Rig
    if (baseMode === 0) {
      // Stepped octagonal granite plinth + arched keeper entrance vestibule
      const stepBase = new THREE.CylinderGeometry(baseR * 1.48, baseR * 1.56, 0.14, 8);
      stepBase.translate(0, 0.07, 0);
      plinthParts.push(stepBase);

      const ashlarBody = new THREE.CylinderGeometry(baseR * 1.18, baseR * 1.32, plinthH - 0.12, 8);
      ashlarBody.translate(0, 0.14 + (plinthH - 0.12) * 0.5, 0);
      plinthParts.push(ashlarBody);

      // Granite coping lip
      const coping = new THREE.CylinderGeometry(baseR * 1.24, baseR * 1.18, 0.05, 8);
      coping.translate(0, plinthH, 0);
      plinthParts.push(coping);

      // Arched entrance vestibule facing +Z
      const vest = makeChamferedBoxGeo(0.28, 0.36, 0.24, 0.015, 1);
      vest.translate(0, 0.26, baseR * 1.16);
      plinthParts.push(vest);

      const door = makeChamferedBoxGeo(0.14, 0.24, 0.03, 0.005, 1);
      door.translate(0, 0.21, baseR * 1.28);
      ironParts.push(door);
    } else {
      // Offshore Skeletal 6-Pile Cast-Iron Screw-Pile Reef Rig
      const _UP = new THREE.Vector3(0, 1, 0);
      const pileR = baseR * 1.28;
      const topPts: THREE.Vector3[] = [];
      const botPts: THREE.Vector3[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const pBot = new THREE.Vector3(Math.cos(a) * pileR * 1.12, 0.02, Math.sin(a) * pileR * 1.12);
        const pTop = new THREE.Vector3(Math.cos(a) * pileR * 0.88, plinthH, Math.sin(a) * pileR * 0.88);
        botPts.push(pBot);
        topPts.push(pTop);

        const dir = new THREE.Vector3().subVectors(pTop, pBot);
        const leg = new THREE.CylinderGeometry(0.038, 0.044, dir.length(), 10);
        const q = new THREE.Quaternion().setFromUnitVectors(_UP, dir.clone().normalize());
        leg.applyMatrix4(new THREE.Matrix4().compose(pBot.clone().add(pTop).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
        ironParts.push(leg);

        // Cast-iron auger screw disk footing
        const auger = new THREE.CylinderGeometry(0.11, 0.13, 0.04, 12);
        auger.translate(pBot.x, 0.02, pBot.z);
        ironParts.push(auger);
      }
      // X-Bracing tension tie-rods between screw piles
      for (let i = 0; i < 6; i++) {
        const next = (i + 1) % 6;
        for (const [aPt, bPt] of [[botPts[i], topPts[next]], [botPts[next], topPts[i]]]) {
          const dir = new THREE.Vector3().subVectors(bPt, aPt);
          const rod = new THREE.CylinderGeometry(0.012, 0.012, dir.length(), 6);
          const q = new THREE.Quaternion().setFromUnitVectors(_UP, dir.clone().normalize());
          rod.applyMatrix4(new THREE.Matrix4().compose(aPt.clone().add(bPt).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
          ironParts.push(rod);
        }
      }
      // Octagonal Iron Reef Watch Deck
      const deck = new THREE.CylinderGeometry(baseR * 1.24, baseR * 1.18, 0.08, 8);
      deck.translate(0, plinthH, 0);
      ironParts.push(deck);
    }

    // 2. Tapered Hollow Masonry Shaft with TRUE Wall Thickness & Parametric Cutaway (0° - 150°)
    const cutRad = THREE.MathUtils.degToRad(cutawayDeg);
    const arcLen = Math.PI * 2 - cutRad;
    // Center cutaway toward front-right camera view (+Z/+X)
    const thetaStart = cutRad > 0.01 ? cutRad * 0.5 + 0.35 : 0;

    const outerShaftGeo = new THREE.CylinderGeometry(topR, baseR, shaftH, 32, 1, true, thetaStart, arcLen);
    outerShaftGeo.translate(0, plinthH + shaftH * 0.5, 0);

    // Inner hollow masonry wall (flipped winding inward by inverting radial triangles via BackSide material!)
    const innerShaftGeo = new THREE.CylinderGeometry(topR - wallThick, baseR - wallThick, shaftH, 28, 1, true, thetaStart, arcLen);
    innerShaftGeo.translate(0, plinthH + shaftH * 0.5, 0);

    // Brick Section-Cut Cap Walls sealing the cutaway edges with real thickness!
    if (cutRad > 0.02) {
      for (const edgeAng of [thetaStart, thetaStart + arcLen]) {
        const sinA = Math.sin(edgeAng);
        const cosA = Math.cos(edgeAng);
        const midR = ((baseR + topR) * 0.5) - wallThick * 0.5;
        const slopeTilt = Math.atan2(baseR - topR, shaftH);
        const cutWall = makeChamferedBoxGeo(wallThick, shaftH * 1.01, 0.022, 0.004, 1);
        cutWall.rotateZ(slopeTilt);
        cutWall.rotateY(-edgeAng + Math.PI / 2);
        cutWall.translate(sinA * midR, plinthH + shaftH * 0.5, cosA * midR);
        brickParts.push(cutWall);
      }
    }

    // Recessed stairwell tower slit windows on the un-cut exterior face
    for (let w = 0; w < 3; w++) {
      const t = 0.24 + w * 0.27;
      const wy = plinthH + t * shaftH;
      const wr = THREE.MathUtils.lerp(baseR, topR, t);
      const wa = Math.PI * 1.15 + w * 0.55;
      const frame = makeChamferedBoxGeo(0.08, 0.14, 0.04, 0.006, 1);
      frame.rotateY(-wa);
      frame.translate(Math.sin(wa) * wr, wy, Math.cos(wa) * wr);
      ironParts.push(frame);

      const pane = new THREE.BoxGeometry(0.056, 0.108, 0.046);
      pane.rotateY(-wa);
      pane.translate(Math.sin(wa) * wr, wy, Math.cos(wa) * wr);
      windowGlowParts.push(pane);
    }

    // 3. Corbeled Watch Gallery Deck, Ornate Guardrail & Twin Brass Diaphone Foghorn Trumpets
    const galleryY = plinthH + shaftH;
    const galR = topR + 0.22;

    const corbel = new THREE.CylinderGeometry(galR, topR * 1.02, 0.13, 24);
    corbel.translate(0, galleryY - 0.04, 0);
    ironParts.push(corbel);

    const galDeck = new THREE.CylinderGeometry(galR * 1.03, galR, 0.045, 24);
    galDeck.translate(0, galleryY + 0.045, 0);
    ironParts.push(galDeck);

    // Gallery picket railing
    const topRail = new THREE.TorusGeometry(galR - 0.02, 0.011, 8, 24);
    topRail.rotateX(Math.PI / 2);
    topRail.translate(0, galleryY + 0.21, 0);
    ironParts.push(topRail);

    const midRail = new THREE.TorusGeometry(galR - 0.02, 0.007, 6, 24);
    midRail.rotateX(Math.PI / 2);
    midRail.translate(0, galleryY + 0.13, 0);
    ironParts.push(midRail);

    for (let p = 0; p < 14; p++) {
      const pa = (p / 14) * Math.PI * 2;
      const post = new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6);
      post.translate(Math.cos(pa) * (galR - 0.02), galleryY + 0.13, Math.sin(pa) * (galR - 0.02));
      ironParts.push(post);
    }

    // Twin Brass Diaphone Foghorn Trumpets projecting from gallery parapet
    for (const sgn of [-1, 1]) {
      const horn = new THREE.CylinderGeometry(0.055, 0.018, 0.22, 12);
      horn.rotateX(Math.PI / 2);
      horn.rotateY(sgn * 0.26);
      horn.translate(sgn * 0.14, galleryY + 0.19, galR + 0.05);
      brassParts.push(horn);
    }

    // 4. Modular Sub-Assemblies: Interior Helical Spiral Staircase + Rotating Fresnel Lantern Cupola
    const stair = buildLighthouseSpiralStairParts(
      shaftH + 0.06,
      baseR - wallThick - 0.025,
      topR - wallThick - 0.02,
      2.6,
      36,
    );
    const lantern = buildFresnelLanternParts(topR * 0.88, showFogBeams, 0.68, 4);

    // 5. Optional Attached Victorian Red-Brick Keeper's Cottage
    if (includeCottage) {
      const cx = -(baseR * 1.16 + 0.28);
      const cW = 0.58;
      const cH = 0.40;
      const cD = 0.46;

      const cFound = makeChamferedBoxGeo(cW + 0.05, 0.08, cD + 0.05, 0.01, 1);
      cFound.translate(cx, 0.04, 0);
      plinthParts.push(cFound);

      const cWalls = makeChamferedBoxGeo(cW, cH, cD, 0.012, 1);
      cWalls.translate(cx, 0.09 + cH * 0.5, 0);
      brickParts.push(cWalls);

      // Connecting brick hallway to lighthouse shaft
      const hall = makeChamferedBoxGeo(0.28, 0.38, 0.30, 0.01, 1);
      hall.translate(cx + cW * 0.5 + 0.10, 0.28, 0);
      brickParts.push(hall);

      // Pitched Slate Gable Roof (3-sided triangular prism extruded along X)
      const roofShape = new THREE.Shape();
      roofShape.moveTo(-cD * 0.56, 0);
      roofShape.lineTo(cD * 0.56, 0);
      roofShape.lineTo(0, 0.30);
      roofShape.closePath();
      const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
        depth: cW + 0.08,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.01,
        bevelSegments: 1,
      });
      roofGeo.translate(0, 0, -(cW + 0.08) * 0.5);
      roofGeo.rotateY(Math.PI / 2);
      roofGeo.translate(cx, 0.09 + cH - 0.01, 0);
      roofParts.push(roofGeo);

      // Brick Chimney Stack
      const chimney = makeChamferedBoxGeo(0.11, 0.32, 0.11, 0.008, 1);
      chimney.translate(cx - 0.22, 0.09 + cH + 0.18, -0.10);
      brickParts.push(chimney);

      // Warm lit mullioned cottage windows
      for (const wx of [cx - 0.18, cx + 0.14]) {
        const wf = makeChamferedBoxGeo(0.13, 0.16, 0.03, 0.005, 1);
        wf.translate(wx, 0.36, cD * 0.5 + 0.008);
        ironParts.push(wf);

        const wg = new THREE.BoxGeometry(0.10, 0.13, 0.036);
        wg.translate(wx, 0.36, cD * 0.5 + 0.01);
        windowGlowParts.push(wg);
      }
    }

    const plinthGeo = plinthParts.length > 0 ? mergeStaticGeometries(plinthParts) : new THREE.BoxGeometry(0.004, 0.004, 0.004);
    const ironGeo = mergeStaticGeometries(ironParts);
    const brickGeo = brickParts.length > 0 ? mergeStaticGeometries(brickParts) : new THREE.BoxGeometry(0.004, 0.004, 0.004);
    const roofGeoMerged = roofParts.length > 0 ? mergeStaticGeometries(roofParts) : new THREE.BoxGeometry(0.004, 0.004, 0.004);
    const winGlowGeo = mergeStaticGeometries(windowGlowParts);
    const brassGeo = mergeStaticGeometries(brassParts);

    const domeColors = [0x3d7d6e, 0x9b1c20, 0xc79a3b];
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: daymarkTex ?? null, roughness: 0.72, metalness: 0.06 });
    const innerBrickMat = new THREE.MeshStandardMaterial({ color: 0x8d4a3a, roughness: 0.88, metalness: 0.04, side: THREE.BackSide });
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x964536, roughness: 0.82, metalness: 0.05 });
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x8e9196, roughness: 0.86, metalness: 0.06 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e242d, metalness: 0.74, roughness: 0.38 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x2c3442, roughness: 0.65, metalness: 0.15 });
    const domeMat = new THREE.MeshStandardMaterial({ color: domeColors[domeFinish] ?? 0x9b1c20, metalness: domeFinish === 1 ? 0.45 : 0.78, roughness: domeFinish === 0 ? 0.42 : 0.28 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a442, metalness: 0.88, roughness: 0.22 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xdbf0ff, transparent: true, opacity: 0.28, roughness: 0.08, side: THREE.DoubleSide });
    const prismMat = new THREE.MeshPhysicalMaterial({ color: 0xfff8e2, transparent: true, opacity: 0.75, roughness: 0.06, clearcoat: 1.0 });
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff5c0, emissive: 0xffc857, emissiveIntensity: 2.6, roughness: 0.12 });
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe8a3, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });

    disposables.push(
      outerShaftGeo, innerShaftGeo, plinthGeo, ironGeo, brickGeo, roofGeoMerged, winGlowGeo, brassGeo,
      stair.ironGeo, stair.brassGeo, stair.weightGeo,
      lantern.ironGeo, lantern.domeGeo, lantern.glassCylGeo, lantern.pedestalBrassGeo,
      lantern.lensBrassGeo, lantern.lensGlassGeo, lantern.lampCoreGeo,
      shaftMat, innerBrickMat, brickMat, plinthMat, ironMat, roofMat, domeMat,
      brassMat, glassMat, prismMat, lampMat, beamMat,
    );
    if (lantern.beamConeGeo) disposables.push(lantern.beamConeGeo);

    const root = new THREE.Group();
    root.name = 'lighthouse_beacon_v2_root';

    const baseTier = new THREE.Group();
    baseTier.name = 'lighthouse_plinth_cottage';
    const pm = new THREE.Mesh(plinthGeo, plinthMat);
    const bm = new THREE.Mesh(brickGeo, brickMat);
    const rm = new THREE.Mesh(roofGeoMerged, roofMat);
    pm.castShadow = true;
    pm.receiveShadow = true;
    bm.castShadow = true;
    rm.castShadow = true;
    baseTier.add(pm, bm, rm, new THREE.Mesh(winGlowGeo, lampMat));

    const shaftTier = new THREE.Group();
    shaftTier.name = 'lighthouse_daymark_shaft';
    const outerMesh = new THREE.Mesh(outerShaftGeo, shaftMat);
    outerMesh.castShadow = true;
    outerMesh.receiveShadow = true;
    const ironMesh = new THREE.Mesh(ironGeo, ironMat);
    ironMesh.castShadow = true;
    shaftTier.add(outerMesh, new THREE.Mesh(innerShaftGeo, innerBrickMat), ironMesh, new THREE.Mesh(brassGeo, brassMat));

    const stairTier = new THREE.Group();
    stairTier.name = 'lighthouse_spiral_stair_interior';
    stairTier.position.y = plinthH;
    stairTier.add(
      new THREE.Mesh(stair.ironGeo, ironMat),
      new THREE.Mesh(stair.brassGeo, brassMat),
      new THREE.Mesh(stair.weightGeo, brassMat),
    );

    const lanternTier = new THREE.Group();
    lanternTier.name = 'lighthouse_lantern_cupola';
    lanternTier.position.y = galleryY + 0.06;
    const lIron = new THREE.Mesh(lantern.ironGeo, ironMat);
    const lDome = new THREE.Mesh(lantern.domeGeo, domeMat);
    lIron.castShadow = true;
    lDome.castShadow = true;
    lanternTier.add(
      lIron,
      lDome,
      new THREE.Mesh(lantern.glassCylGeo, glassMat),
      new THREE.Mesh(lantern.pedestalBrassGeo, brassMat),
    );

    const fresnelSpin = new THREE.Group();
    fresnelSpin.name = 'lighthouse_fresnel_spin';
    fresnelSpin.position.y = lantern.lensCenterY;
    fresnelSpin.add(
      new THREE.Mesh(lantern.lensBrassGeo, brassMat),
      new THREE.Mesh(lantern.lensGlassGeo, prismMat),
      new THREE.Mesh(lantern.lampCoreGeo, lampMat),
    );
    if (lantern.beamConeGeo) {
      const bmBeam = new THREE.Mesh(lantern.beamConeGeo, beamMat);
      bmBeam.userData.ignoreCollider = true;
      fresnelSpin.add(bmBeam);
    }
    lanternTier.add(fresnelSpin);

    root.add(baseTier, shaftTier, stairTier, lanternTier);

    const baseLanternY = lanternTier.position.y;

    return {
      root,
      needsContinuousLoop: spinRpm > 0,
      update(_dt, elapsed, explodeM) {
        stairTier.position.x = explodeM * 1.15;
        lanternTier.position.y = baseLanternY + explodeM * 1.05;
        if (spinRpm > 0) {
          fresnelSpin.rotation.y = elapsed * (spinRpm / 60) * Math.PI * 2;
        }
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const h = THREE.MathUtils.clamp(recipe.geometryParams.towerHeightM ?? 3.4, 2.2, 4.1);
    return `
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.48, 8), secondaryMat);
  plinth.position.y = 0.24;
  root.add(plinth);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.54, ${(h - 1.3).toFixed(2)}, 24), primaryMat);
  shaft.position.y = ${(0.48 + (h - 1.3) * 0.5).toFixed(2)};
  root.add(shaft);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.30, 0.62, 18), accentMat);
  lantern.position.y = ${(h - 0.52).toFixed(2)};
  root.add(lantern);`;
  },
};
