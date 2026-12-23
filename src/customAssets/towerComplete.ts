import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import {
  buildTowerBtsCompoundParts,
  buildTowerSectorArrayParts,
} from './towerAntennasCompound';
import { makeCustomRecipe } from './recipeHelper';

const _UP = new THREE.Vector3(0, 1, 0);

function pushStrut(
  target: THREE.BufferGeometry[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  radialSegs = 6,
): void {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 0.002) return;
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const geo = new THREE.CylinderGeometry(radius, radius, len, radialSegs);
  const q = new THREE.Quaternion().setFromUnitVectors(_UP, dir.normalize());
  geo.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
  target.push(geo);
}

/**
 * Parametric Radio, Microwave & 5G Cell Tower — Complete architectural-scale (~1:11) telecommunications tower.
 * Supports 3-Leg Lattice, 4-Leg FAA Broadcast, 5G Tapered Monopole, and Guyed AM/FM Mast classes,
 * batched X-Brace / K-Frame / Warren steel truss webs, FAA 7-band orange/white aviation paint,
 * elevated circular service platform, multi-tier 5G Massive MIMO array, shrouded microwave backhaul drums,
 * flashing FAA L-864 obstruction strobe, and ground BTS equipment shelter with overhead waveguide ice-bridge.
 */
export const RADIO_TOWER_COMPLETE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'radio_tower_v2',
  shortLabel: '5G Radio & Cell Tower',
  name: 'Parametric 5G Cell, Microwave & Broadcast Radio Tower',
  category: 'Architecture & Telecom',
  description:
    'Complete architectural-scale telecom tower supporting 3-Leg Lattice, 4-Leg FAA Broadcast, 5G Monopole, and Guyed Mast classes with space-frame truss bracing, multi-tier 5G Massive MIMO sectors, microwave drums, flashing L-864 strobe, and ground BTS compound.',
  sliders: [
    { key: 'towerClass', label: 'Class (0=3L 1=4L 2=Mono 3=Guyed)', min: 0, max: 3, step: 1, unit: '' },
    { key: 'towerHeightM', label: 'Scaled Height', min: 2.0, max: 4.0, step: 0.1, unit: 'm' },
    { key: 'braceStyle', label: 'Web (0=X 1=K-Frame 2=Warren)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'finishMode', label: 'Paint (0=Galv 1=FAA 2=Stealth)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'sectorTiers', label: '5G Sector Tiers', min: 1, max: 3, step: 1, unit: 'tiers' },
    { key: 'mwDishes', label: 'Microwave Drums', min: 0, max: 4, step: 1, unit: 'dishes' },
    { key: 'showRfLobes', label: 'RF Coverage Lobes', min: 0, max: 1, step: 1, unit: '' },
    { key: 'includeBts', label: 'Ground BTS Shelter', min: 0, max: 1, step: 1, unit: '' },
  ],
  presets: [
    {
      id: 'tower_3leg_5g',
      label: '3-Leg 5G Lattice',
      recipe: makeCustomRecipe({
        customAssetId: 'radio_tower_v2',
        presetId: 'tower_3leg_5g',
        name: '3-Leg 5G Lattice Cell Tower',
        seed: 8301,
        geometryParams: { towerClass: 0, towerHeightM: 2.55, braceStyle: 0, finishMode: 0, sectorTiers: 2, mwDishes: 3, showRfLobes: 1, includeBts: 1 },
        baseColor: '#a2adb9',
        accentColor: '#ff4810',
        colliderStrategy: 'convex_hull',
        massKg: 14500,
        paddingM: 0.015,
      }),
    },
    {
      id: 'tower_4leg_faa',
      label: 'FAA 4-Leg Broadcast',
      recipe: makeCustomRecipe({
        customAssetId: 'radio_tower_v2',
        presetId: 'tower_4leg_faa',
        name: 'FAA 4-Leg Aviation Broadcast Tower',
        seed: 8302,
        geometryParams: { towerClass: 1, towerHeightM: 2.75, braceStyle: 1, finishMode: 1, sectorTiers: 2, mwDishes: 4, showRfLobes: 0, includeBts: 1 },
        baseColor: '#f24b18',
        accentColor: '#ff2020',
        colliderStrategy: 'convex_hull',
        massKg: 21000,
        paddingM: 0.015,
      }),
    },
    {
      id: 'tower_5g_monopole',
      label: '5G Urban Monopole',
      recipe: makeCustomRecipe({
        customAssetId: 'radio_tower_v2',
        presetId: 'tower_5g_monopole',
        name: '5G Urban Tapered Monopole',
        seed: 8303,
        geometryParams: { towerClass: 2, towerHeightM: 2.45, braceStyle: 2, finishMode: 2, sectorTiers: 3, mwDishes: 2, showRfLobes: 1, includeBts: 1 },
        baseColor: '#4c5766',
        accentColor: '#22d3ee',
        colliderStrategy: 'convex_hull',
        massKg: 9800,
        paddingM: 0.015,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const towerClass = Math.round(gp.towerClass ?? 0); // 0=3-Leg, 1=4-Leg, 2=Monopole, 3=Guyed
    const H = THREE.MathUtils.clamp(gp.towerHeightM ?? 2.55, 1.9, 4.2);
    const braceStyle = Math.round(gp.braceStyle ?? 0);
    const finishMode = Math.round(gp.finishMode ?? 0); // 0=Galv, 1=FAA Orange/White, 2=Stealth Slate
    const sectorTiers = Math.round(gp.sectorTiers ?? 2);
    const mwDishes = Math.round(gp.mwDishes ?? 3);
    const showRfLobes = (gp.showRfLobes ?? 1) >= 0.5;
    const includeBts = (gp.includeBts ?? 1) >= 0.5;

    const disposables: Array<{ dispose: () => void }> = [];

    const bandAParts: THREE.BufferGeometry[] = []; // Primary metal / FAA Orange
    const bandBParts: THREE.BufferGeometry[] = []; // Secondary metal / FAA White
    const darkMetalParts: THREE.BufferGeometry[] = []; // Ladder, coax riser, guy wires, base anchor bolts
    const concreteParts: THREE.BufferGeometry[] = []; // Base plinth footings

    // Base geometry dimensions scaled cleanly for crisp viewport framing
    const legs = towerClass === 1 ? 4 : 3;
    const baseR = towerClass === 2 ? 0.13 : towerClass === 3 ? 0.14 : towerClass === 1 ? 0.44 : 0.40;
    const topR = towerClass === 2 ? 0.065 : towerClass === 3 ? 0.14 : 0.12;

    // 1. Reinforced Concrete Plinth Base & Anchor Flanges
    const plinth = makeChamferedBoxGeo(baseR * 2.5 + 0.18, 0.10, baseR * 2.5 + 0.18, 0.018, 1);
    plinth.translate(0, 0.05, 0);
    concreteParts.push(plinth);

    const bayCount = towerClass === 3 ? 10 : 8;
    const startY = 0.10;
    const mastH = H - 0.40; // reserve top 0.40m for FM spire & beacon

    if (towerClass === 2) {
      // Tapered 12-sided Polygonal Galvanized 5G Monopole with Slip-Joint Collars
      const segs = 7;
      for (let i = 0; i < segs; i++) {
        const t0 = i / segs;
        const t1 = (i + 1) / segs;
        const y0 = startY + t0 * mastH;
        const y1 = startY + t1 * mastH;
        const r0 = THREE.MathUtils.lerp(baseR, topR, t0);
        const r1 = THREE.MathUtils.lerp(baseR, topR, t1);
        const target = finishMode === 1 && i % 2 === 1 ? bandBParts : bandAParts;
        const segGeo = new THREE.CylinderGeometry(r1, r0, y1 - y0 + 0.01, 12);
        segGeo.translate(0, (y0 + y1) * 0.5, 0);
        target.push(segGeo);

        // Slip-joint reinforcement flange ring
        if (i > 0) {
          const fl = new THREE.CylinderGeometry(r0 * 1.12, r0 * 1.12, 0.028, 12);
          fl.translate(0, y0, 0);
          darkMetalParts.push(fl);
        }
      }
      // Base bolted mounting flange ring
      const baseFlange = new THREE.CylinderGeometry(baseR * 1.55, baseR * 1.55, 0.04, 16);
      baseFlange.translate(0, startY + 0.02, 0);
      darkMetalParts.push(baseFlange);
    } else {
      // Space-Frame Steel Lattice (3-Leg, 4-Leg, or Uniform Guyed Mast)
      const ringPts = (t: number): THREE.Vector3[] => {
        const r = THREE.MathUtils.lerp(baseR, topR, t);
        const y = startY + t * mastH;
        const pts: THREE.Vector3[] = [];
        for (let l = 0; l < legs; l++) {
          const a = (l / legs) * Math.PI * 2 + (legs === 4 ? Math.PI * 0.25 : 0);
          pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
        }
        return pts;
      };

      for (let b = 0; b < bayCount; b++) {
        const t0 = b / bayCount;
        const t1 = (b + 1) / bayCount;
        const p0 = ringPts(t0);
        const p1 = ringPts(t1);
        const faaBand = Math.floor((b / bayCount) * 7);
        const target = finishMode === 1 && faaBand % 2 === 1 ? bandBParts : bandAParts;

        const legRad = THREE.MathUtils.lerp(0.026, 0.015, t0);
        const webRad = legRad * 0.54;

        for (let l = 0; l < legs; l++) {
          const next = (l + 1) % legs;
          // Main corner leg chord
          pushStrut(target, p0[l], p1[l], legRad, 7);
          // Horizontal girt at top of bay
          pushStrut(target, p1[l], p1[next], webRad * 1.05, 6);

          if (braceStyle === 0) {
            // Classic X-Brace
            pushStrut(target, p0[l], p1[next], webRad, 5);
            pushStrut(target, p0[next], p1[l], webRad, 5);
          } else if (braceStyle === 1) {
            // K-Frame Chevron
            const midBot = new THREE.Vector3().addVectors(p0[l], p0[next]).multiplyScalar(0.5);
            pushStrut(target, midBot, p1[l], webRad, 5);
            pushStrut(target, midBot, p1[next], webRad, 5);
            pushStrut(target, p0[l], p0[next], webRad * 0.9, 5);
          } else {
            // Warren Alternating Zig-Zag
            if (b % 2 === 0) pushStrut(target, p0[l], p1[next], webRad * 1.1, 5);
            else pushStrut(target, p0[next], p1[l], webRad * 1.1, 5);
          }
        }
      }

      // Base anchor pedestals for each lattice leg
      for (const lp of ringPts(0)) {
        const foot = makeChamferedBoxGeo(0.11, 0.06, 0.11, 0.008, 1);
        foot.translate(lp.x, startY + 0.02, lp.z);
        darkMetalParts.push(foot);
      }

      // Guy wires for Class 3 (Guyed AM/FM Mast) anchored cleanly within compact radius for tight colliders
      if (towerClass === 3) {
        const guyR = 0.92;
        for (let g = 0; g < 3; g++) {
          const ga = (g / 3) * Math.PI * 2;
          const anchor = new THREE.Vector3(Math.cos(ga) * guyR, 0.08, Math.sin(ga) * guyR);
          const anchorBlock = makeChamferedBoxGeo(0.14, 0.10, 0.14, 0.012, 1);
          anchorBlock.translate(anchor.x, 0.05, anchor.z);
          concreteParts.push(anchorBlock);

          for (const hFrac of [0.42, 0.72, 0.94]) {
            const topPt = new THREE.Vector3(Math.cos(ga) * topR, startY + mastH * hFrac, Math.sin(ga) * topR);
            pushStrut(darkMetalParts, anchor, topPt, 0.0055, 5);
          }
        }
      }
    }

    // 2. Internal Climbing Ladder & Coax Waveguide Riser Trunk
    const ladderX = topR * 0.65;
    for (const lz of [-0.025, 0.025]) {
      const rail = new THREE.CylinderGeometry(0.006, 0.006, mastH, 6);
      rail.translate(ladderX, startY + mastH * 0.5, lz);
      darkMetalParts.push(rail);
    }
    const rungCount = Math.floor(mastH / 0.12);
    for (let r = 0; r < rungCount; r++) {
      const rung = new THREE.CylinderGeometry(0.004, 0.004, 0.054, 5);
      rung.rotateX(Math.PI / 2);
      rung.translate(ladderX, startY + 0.08 + r * 0.12, 0);
      darkMetalParts.push(rung);
    }
    // Thick bundled coax feeder trunk running up the core
    const feeder = new THREE.CylinderGeometry(0.026, 0.028, mastH * 0.95, 8);
    feeder.translate(-topR * 0.35, startY + mastH * 0.475, 0);
    darkMetalParts.push(feeder);

    // 3. Elevated Circular Work Platform + Guardrails below the 5G Antenna Head
    const platY = startY + mastH - 0.18;
    const platR = topR + 0.24;
    const deck = new THREE.CylinderGeometry(platR, platR * 0.95, 0.028, 18);
    deck.translate(0, platY, 0);
    darkMetalParts.push(deck);

    const railRing = new THREE.TorusGeometry(platR - 0.015, 0.008, 6, 20);
    railRing.rotateX(Math.PI / 2);
    railRing.translate(0, platY + 0.14, 0);
    darkMetalParts.push(railRing);
    for (let p = 0; p < 8; p++) {
      const pa = (p / 8) * Math.PI * 2;
      const post = new THREE.CylinderGeometry(0.006, 0.006, 0.14, 6);
      post.translate(Math.cos(pa) * (platR - 0.015), platY + 0.07, Math.sin(pa) * (platR - 0.015));
      darkMetalParts.push(post);
    }

    // 4. Top FM Dipole Broadcast Spire & Lightning Arrestor + FAA L-864 Obstruction Beacon
    const spireY = startY + mastH;
    const spireH = 0.36;
    const spirePole = new THREE.CylinderGeometry(0.008, 0.018, spireH, 10);
    spirePole.translate(0, spireY + spireH * 0.5, 0);
    bandAParts.push(spirePole);

    for (let d = 0; d < 4; d++) {
      const dy = spireY + 0.08 + d * 0.065;
      const da = d * (Math.PI * 0.5);
      const dipole = new THREE.CylinderGeometry(0.004, 0.004, 0.13, 6);
      dipole.rotateZ(Math.PI / 2);
      dipole.rotateY(da);
      dipole.translate(Math.cos(da) * 0.032, dy, -Math.sin(da) * 0.032);
      darkMetalParts.push(dipole);
    }

    const beaconGeo = new THREE.SphereGeometry(0.032, 12, 10);
    beaconGeo.translate(0, spireY + spireH + 0.022, 0);

    // 5. Modular Sub-Assemblies: 5G Sector Array Head + Ground BTS Shelter Compound
    const rfHead = buildTowerSectorArrayParts(sectorTiers, mwDishes, topR + 0.045, 6, showRfLobes, 0.76);
    const bts = includeBts ? buildTowerBtsCompoundParts(0.36, true, false, 0.84) : null;

    const bandAGeo = mergeStaticGeometries(bandAParts);
    const bandBGeo = bandBParts.length > 0 ? mergeStaticGeometries(bandBParts) : new THREE.BoxGeometry(0.004, 0.004, 0.004);
    const darkGeo = mergeStaticGeometries(darkMetalParts);
    const concreteGeo = mergeStaticGeometries(concreteParts);

    // Finish palettes
    const matAColor = finishMode === 1 ? 0xf24b18 : finishMode === 2 ? 0x4b5563 : 0x9aa5b4;
    const matBColor = finishMode === 1 ? 0xf5f7fa : finishMode === 2 ? 0x374151 : 0x8a95a5;
    const matAMetal = finishMode === 1 ? 0.35 : 0.76;

    const bandAMat = new THREE.MeshStandardMaterial({ color: matAColor, metalness: matAMetal, roughness: 0.36 });
    const bandBMat = new THREE.MeshStandardMaterial({ color: matBColor, metalness: matAMetal, roughness: 0.36 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x333c48, metalness: 0.78, roughness: 0.42 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0xc8c4b8, roughness: 0.85, metalness: 0.05 });
    const radomeMat = new THREE.MeshPhysicalMaterial({ color: 0xf1f5f9, roughness: 0.25, metalness: 0.05, clearcoat: 0.35 });
    const dishMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ec, metalness: 0.35, roughness: 0.32 });
    const ledMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 1.5, roughness: 0.2 });
    const beaconMat = new THREE.MeshStandardMaterial({ color: 0xff2418, emissive: 0xff2200, emissiveIntensity: 2.2, roughness: 0.18 });
    const lobeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const genMat = new THREE.MeshStandardMaterial({ color: 0xc9b48a, roughness: 0.42, metalness: 0.45 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.2 });

    disposables.push(
      bandAGeo, bandBGeo, darkGeo, concreteGeo, beaconGeo,
      rfHead.steelGeo, rfHead.radomeGeo, rfHead.rruGeo, rfHead.dishGeo, rfHead.ledGeo,
      bandAMat, bandBMat, darkMat, concreteMat, radomeMat, dishMat, ledMat, beaconMat, lobeMat, genMat, accentMat,
    );
    if (rfHead.lobeGeo) disposables.push(rfHead.lobeGeo);
    if (bts) disposables.push(bts.concreteGeo, bts.steelGeo, bts.genGeo, bts.accentGeo);

    const root = new THREE.Group();
    root.name = 'radio_tower_v2_root';

    const structureTier = new THREE.Group();
    structureTier.name = 'tower_mast_structure';
    const mA = new THREE.Mesh(bandAGeo, bandAMat);
    const mB = new THREE.Mesh(bandBGeo, bandBMat);
    const mD = new THREE.Mesh(darkGeo, darkMat);
    const mC = new THREE.Mesh(concreteGeo, concreteMat);
    mA.castShadow = true;
    mB.castShadow = true;
    mD.castShadow = true;
    mC.receiveShadow = true;
    structureTier.add(mA, mB, mD, mC);

    const beaconGroup = new THREE.Group();
    beaconGroup.name = 'tower_faa_beacon';
    beaconGroup.add(new THREE.Mesh(beaconGeo, beaconMat));
    structureTier.add(beaconGroup);

    const rfHeadTier = new THREE.Group();
    rfHeadTier.name = 'tower_5g_head_array';
    rfHeadTier.position.set(0, startY + mastH - 0.12, 0);
    rfHeadTier.add(
      new THREE.Mesh(rfHead.steelGeo, darkMat),
      new THREE.Mesh(rfHead.radomeGeo, radomeMat),
      new THREE.Mesh(rfHead.rruGeo, darkMat),
      new THREE.Mesh(rfHead.dishGeo, dishMat),
      new THREE.Mesh(rfHead.ledGeo, ledMat),
    );
    if (rfHead.lobeGeo) {
      const lm = new THREE.Mesh(rfHead.lobeGeo, lobeMat);
      lm.userData.ignoreCollider = true;
      rfHeadTier.add(lm);
    }

    const btsTier = new THREE.Group();
    btsTier.name = 'tower_bts_shelter_compound';
    if (bts) {
      btsTier.position.set(baseR + 0.56, 0, 0);
      const bConc = new THREE.Mesh(bts.concreteGeo, concreteMat);
      bConc.castShadow = true;
      bConc.receiveShadow = true;
      btsTier.add(
        bConc,
        new THREE.Mesh(bts.steelGeo, bandAMat),
        new THREE.Mesh(bts.genGeo, genMat),
        new THREE.Mesh(bts.accentGeo, accentMat),
      );
    }

    root.add(structureTier, rfHeadTier, btsTier);

    const baseRfY = rfHeadTier.position.y;
    const baseBtsX = btsTier.position.x;

    return {
      root,
      needsContinuousLoop: true,
      update(_dt, elapsed, explodeM) {
        rfHeadTier.position.y = baseRfY + explodeM * 1.1;
        if (bts) btsTier.position.x = baseBtsX + explodeM * 1.25;
        // Authentic FAA L-864 aviation obstruction strobe flash (40 FPM)
        const flash = Math.pow(Math.max(0, Math.sin(elapsed * 4.2)), 6);
        beaconMat.emissiveIntensity = 0.4 + flash * 3.8;
        if (showRfLobes) {
          lobeMat.opacity = 0.12 + Math.sin(elapsed * 2.2) * 0.05;
        }
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const H = THREE.MathUtils.clamp(recipe.geometryParams.towerHeightM ?? 3.9, 2.4, 4.9);
    return `
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 1.2), secondaryMat);
  base.position.y = 0.06;
  root.add(base);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.46, ${(H - 0.6).toFixed(2)}, 6), primaryMat);
  mast.position.y = ${(0.12 + (H - 0.6) * 0.5).toFixed(2)};
  root.add(mast);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), accentMat);
  beacon.position.y = ${(H - 0.1).toFixed(2)};
  root.add(beacon);`;
  },
};
