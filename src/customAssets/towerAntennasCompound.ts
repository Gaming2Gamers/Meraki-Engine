import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import { makeCustomRecipe } from './recipeHelper';

export interface TowerRfArrayParts {
  steelGeo: THREE.BufferGeometry;
  radomeGeo: THREE.BufferGeometry;
  rruGeo: THREE.BufferGeometry;
  dishGeo: THREE.BufferGeometry;
  ledGeo: THREE.BufferGeometry;
  lobeGeo: THREE.BufferGeometry | null;
}

/**
 * Builds a complete multi-tier 5G Massive MIMO sector array + shrouded parabolic microwave backhaul drums.
 * All coordinates are centered around (0, 0, 0) in architectural meters (scale ~1:10 relative to full tower, or 1:1 standalone).
 */
export function buildTowerSectorArrayParts(
  sectorTiers: number,
  mwDishes: number,
  mountRadius: number,
  downtiltDeg: number,
  showRfLobes: boolean,
  scale = 1.0,
): TowerRfArrayParts {
  const steelParts: THREE.BufferGeometry[] = [];
  const radomeParts: THREE.BufferGeometry[] = [];
  const rruParts: THREE.BufferGeometry[] = [];
  const dishParts: THREE.BufferGeometry[] = [];
  const ledParts: THREE.BufferGeometry[] = [];
  const lobeParts: THREE.BufferGeometry[] = [];

  const S = scale;
  const tiers = Math.max(1, Math.min(3, Math.round(sectorTiers)));
  const tiltRad = THREE.MathUtils.degToRad(downtiltDeg);
  const sectorCount = 3;

  // Central attachment collar
  const collarH = (tiers * 0.42 + 0.16) * S;
  const collar = new THREE.CylinderGeometry(mountRadius * 0.85, mountRadius * 0.9, collarH, 16);
  collar.translate(0, -collarH * 0.25, 0);
  steelParts.push(collar);

  for (let t = 0; t < tiers; t++) {
    const tierY = -t * 0.42 * S;
    const armLen = (mountRadius + 0.22) * S;
    const barW = 0.48 * S;

    // Triangular horizontal mounting frame ring
    const ring = new THREE.TorusGeometry(armLen * 0.92, 0.016 * S, 6, 18);
    ring.rotateX(Math.PI / 2);
    ring.translate(0, tierY, 0);
    steelParts.push(ring);

    for (let s = 0; s < sectorCount; s++) {
      const az = (s / sectorCount) * Math.PI * 2 + (t % 2) * 0.18;
      const rotY = new THREE.Matrix4().makeRotationY(az);

      // Standoff radial boom
      const boom = makeChamferedBoxGeo(0.028 * S, 0.028 * S, armLen, 0.004 * S, 1);
      boom.translate(0, tierY, armLen * 0.5);
      boom.applyMatrix4(rotY);
      steelParts.push(boom);

      // Cross T-Arm mounting pipe
      const tBar = new THREE.CylinderGeometry(0.015 * S, 0.015 * S, barW, 8);
      tBar.rotateZ(Math.PI / 2);
      tBar.translate(0, tierY, armLen);
      tBar.applyMatrix4(rotY);
      steelParts.push(tBar);

      // 3 Panel Antennas per Sector (2 tall 4G/LTE octo-port panels + 1 compact 5G C-Band Massive MIMO square)
      const panelOffsets = [-0.17 * S, 0, 0.17 * S];
      panelOffsets.forEach((px, idx) => {
        const is5g = idx === 1;
        const pW = (is5g ? 0.105 : 0.088) * S;
        const pH = (is5g ? 0.19 : 0.34) * S;
        const pD = 0.044 * S;

        // Radome antenna panel with mechanical electrical downtilt
        const panel = makeChamferedBoxGeo(pW, pH, pD, 0.008 * S, 1);
        panel.rotateX(tiltRad);
        panel.translate(px, tierY, armLen + 0.055 * S);
        panel.applyMatrix4(rotY);
        radomeParts.push(panel);

        // Rear mounting clamp bracket
        const clamp = makeChamferedBoxGeo(0.032 * S, 0.032 * S, 0.048 * S, 0.004 * S, 1);
        clamp.translate(px, tierY, armLen + 0.022 * S);
        clamp.applyMatrix4(rotY);
        steelParts.push(clamp);

        // Finned Rear Remote Radio Unit (RRU) with glowing fiber status LED
        if (idx !== 1) {
          const rru = makeChamferedBoxGeo(0.068 * S, 0.125 * S, 0.046 * S, 0.006 * S, 1);
          rru.translate(px, tierY - 0.02 * S, armLen - 0.042 * S);
          rru.applyMatrix4(rotY);
          rruParts.push(rru);

          const led = new THREE.BoxGeometry(0.012 * S, 0.012 * S, 0.012 * S);
          led.translate(px, tierY - 0.072 * S, armLen - 0.064 * S);
          led.applyMatrix4(rotY);
          ledParts.push(led);
        }
      });

      // Optional Volumetric RF Sector Radiation Lobe Cone
      if (showRfLobes && t === 0) {
        const lobeLen = 0.50 * S;
        const lobe = new THREE.ConeGeometry(0.19 * S, lobeLen, 14, 1, true);
        lobe.rotateX(-Math.PI / 2 + tiltRad);
        lobe.translate(0, tierY - Math.sin(tiltRad) * lobeLen * 0.5, armLen + 0.06 * S + lobeLen * 0.5);
        lobe.applyMatrix4(rotY);
        lobeParts.push(lobe);
      }
    }
  }

  // Shrouded Parabolic Microwave Point-to-Point Backhaul Drums
  const dishCount = Math.max(0, Math.min(4, Math.round(mwDishes)));
  const dishBaseY = -tiers * 0.42 * S - 0.12 * S;
  for (let d = 0; d < dishCount; d++) {
    const az = (d / Math.max(1, dishCount)) * Math.PI * 2 + 0.55;
    const rotY = new THREE.Matrix4().makeRotationY(az);
    const dishR = (d % 2 === 0 ? 0.145 : 0.115) * S;
    const dist = (mountRadius + 0.16) * S;

    const strut = makeChamferedBoxGeo(0.024 * S, 0.024 * S, dist, 0.004 * S, 1);
    strut.translate(0, dishBaseY, dist * 0.5);
    strut.applyMatrix4(rotY);
    steelParts.push(strut);

    // Cylindrical high-performance shrouded microwave drum
    const drum = new THREE.CylinderGeometry(dishR, dishR * 0.94, 0.11 * S, 18);
    drum.rotateX(Math.PI / 2);
    drum.translate(0, dishBaseY, dist + 0.055 * S);
    drum.applyMatrix4(rotY);
    dishParts.push(drum);

    // Slight convex radome cover face
    const face = new THREE.CylinderGeometry(dishR * 0.94, dishR * 0.98, 0.018 * S, 18);
    face.rotateX(Math.PI / 2);
    face.translate(0, dishBaseY, dist + 0.115 * S);
    face.applyMatrix4(rotY);
    radomeParts.push(face);

    // Rear waveguide feed horn housing
    const feed = new THREE.CylinderGeometry(dishR * 0.34, dishR * 0.42, 0.065 * S, 12);
    feed.rotateX(Math.PI / 2);
    feed.translate(0, dishBaseY, dist - 0.02 * S);
    feed.applyMatrix4(rotY);
    rruParts.push(feed);
  }

  return {
    steelGeo: mergeStaticGeometries(steelParts),
    radomeGeo: mergeStaticGeometries(radomeParts),
    rruGeo: mergeStaticGeometries(rruParts),
    dishGeo: dishParts.length > 0 ? mergeStaticGeometries(dishParts) : new THREE.BoxGeometry(0.004, 0.004, 0.004),
    ledGeo: mergeStaticGeometries(ledParts),
    lobeGeo: lobeParts.length > 0 ? mergeStaticGeometries(lobeParts) : null,
  };
}

export interface TowerBtsCompoundParts {
  concreteGeo: THREE.BufferGeometry;
  steelGeo: THREE.BufferGeometry;
  genGeo: THREE.BufferGeometry;
  accentGeo: THREE.BufferGeometry;
}

/**
 * Builds the ground-level Precast Concrete BTS Equipment Shelter, Dual HVAC packs,
 * Standby Diesel Generator, Galvanized Overhead Waveguide Ice-Bridge, and Perimeter Fence Posts.
 */
export function buildTowerBtsCompoundParts(
  bridgeLen: number,
  includeGenerator: boolean,
  includeFence: boolean,
  scale = 1.0,
): TowerBtsCompoundParts {
  const concreteParts: THREE.BufferGeometry[] = [];
  const steelParts: THREE.BufferGeometry[] = [];
  const genParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];
  const S = scale;

  // 1. Precast Concrete Equipment Shelter Pad + Wall Box + Overhanging Roof Slab
  const pad = makeChamferedBoxGeo(0.74 * S, 0.04 * S, 0.56 * S, 0.008 * S, 1);
  pad.translate(0, 0.02 * S, 0);
  concreteParts.push(pad);

  const walls = makeChamferedBoxGeo(0.64 * S, 0.34 * S, 0.44 * S, 0.012 * S, 1);
  walls.translate(0, 0.21 * S, 0);
  concreteParts.push(walls);

  const roof = makeChamferedBoxGeo(0.70 * S, 0.042 * S, 0.50 * S, 0.010 * S, 1);
  roof.translate(0, 0.39 * S, 0);
  concreteParts.push(roof);

  // Steel security door + rain awning
  const door = makeChamferedBoxGeo(0.13 * S, 0.25 * S, 0.018 * S, 0.003 * S, 1);
  door.translate(-0.14 * S, 0.165 * S, 0.224 * S);
  steelParts.push(door);

  const awning = makeChamferedBoxGeo(0.18 * S, 0.014 * S, 0.075 * S, 0.003 * S, 1);
  awning.rotateX(0.18);
  awning.translate(-0.14 * S, 0.315 * S, 0.255 * S);
  steelParts.push(awning);

  // Dual Wall-Mount Redundant HVAC Condenser Units on side wall
  for (const dz of [-0.10 * S, 0.10 * S]) {
    const hvac = makeChamferedBoxGeo(0.085 * S, 0.20 * S, 0.14 * S, 0.008 * S, 1);
    hvac.translate(0.36 * S, 0.19 * S, dz);
    steelParts.push(hvac);
  }

  // Status beacon / RF warning placard above door
  const placard = makeChamferedBoxGeo(0.07 * S, 0.042 * S, 0.012 * S, 0.002 * S, 1);
  placard.translate(0.08 * S, 0.26 * S, 0.225 * S);
  accentParts.push(placard);

  // 2. Galvanized Waveguide Overhead Ice-Bridge + Coax Cable Trays extending toward -X (tower center)
  const bLen = Math.max(0.28, bridgeLen) * S;
  const bridgeTop = makeChamferedBoxGeo(bLen, 0.022 * S, 0.14 * S, 0.004 * S, 1);
  bridgeTop.translate(-0.32 * S - bLen * 0.5, 0.29 * S, 0);
  steelParts.push(bridgeTop);

  // Coax waveguide pipes running beneath ice-bridge hood
  for (const cz of [-0.036 * S, 0, 0.036 * S]) {
    const cable = new THREE.CylinderGeometry(0.012 * S, 0.012 * S, bLen, 8);
    cable.rotateZ(Math.PI / 2);
    cable.translate(-0.32 * S - bLen * 0.5, 0.262 * S, cz);
    genParts.push(cable);
  }
  // Vertical H-frame support posts under ice-bridge
  const postSteps = Math.max(2, Math.round(bridgeLen / 0.25));
  for (let p = 0; p < postSteps; p++) {
    const px = -0.36 * S - (p / Math.max(1, postSteps - 1)) * (bLen - 0.08 * S);
    for (const pz of [-0.062 * S, 0.062 * S]) {
      const post = new THREE.CylinderGeometry(0.012 * S, 0.012 * S, 0.29 * S, 8);
      post.translate(px, 0.145 * S, pz);
      steelParts.push(post);
    }
  }

  // 3. Standby Diesel Backup Generator + Muffler Stack
  if (includeGenerator) {
    const gPad = makeChamferedBoxGeo(0.36 * S, 0.035 * S, 0.22 * S, 0.006 * S, 1);
    gPad.translate(0.04 * S, 0.018 * S, -0.38 * S);
    concreteParts.push(gPad);

    const gBody = makeChamferedBoxGeo(0.30 * S, 0.19 * S, 0.16 * S, 0.012 * S, 1);
    gBody.translate(0.04 * S, 0.13 * S, -0.38 * S);
    genParts.push(gBody);

    const exhaust = new THREE.CylinderGeometry(0.014 * S, 0.014 * S, 0.14 * S, 8);
    exhaust.translate(0.14 * S, 0.27 * S, -0.38 * S);
    steelParts.push(exhaust);
  }

  // 4. Perimeter Security Fence Corner Posts & Top Rails
  if (includeFence) {
    const minX = -0.36 * S - bLen * 0.35;
    const maxX = 0.48 * S;
    const minZ = -0.56 * S;
    const maxZ = 0.36 * S;
    const corners: Array<[number, number]> = [
      [minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ],
      [(minX + maxX) * 0.5, minZ], [(minX + maxX) * 0.5, maxZ],
      [minX, (minZ + maxZ) * 0.5], [maxX, (minZ + maxZ) * 0.5],
    ];
    for (const [fx, fz] of corners) {
      const post = new THREE.CylinderGeometry(0.010 * S, 0.010 * S, 0.30 * S, 6);
      post.translate(fx, 0.15 * S, fz);
      steelParts.push(post);
    }
    const railBack = new THREE.CylinderGeometry(0.008 * S, 0.008 * S, maxX - minX, 6);
    railBack.rotateZ(Math.PI / 2);
    railBack.translate((minX + maxX) * 0.5, 0.29 * S, minZ);
    steelParts.push(railBack);

    const railFront = new THREE.CylinderGeometry(0.008 * S, 0.008 * S, maxX - minX, 6);
    railFront.rotateZ(Math.PI / 2);
    railFront.translate((minX + maxX) * 0.5, 0.29 * S, maxZ);
    steelParts.push(railFront);
  }

  return {
    concreteGeo: mergeStaticGeometries(concreteParts),
    steelGeo: mergeStaticGeometries(steelParts),
    genGeo: genParts.length > 0 ? mergeStaticGeometries(genParts) : new THREE.BoxGeometry(0.004, 0.004, 0.004),
    accentGeo: mergeStaticGeometries(accentParts),
  };
}

export const TOWER_RF_ARRAY_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'tower_rf_array',
  shortLabel: '5G MIMO & Microwave Head',
  name: '5G Massive MIMO Sector Array & Microwave Backhaul Head',
  category: 'Architecture & Telecom',
  description:
    'Standalone telecom antenna head assembly with 3-sector T-arm mounting booms, 4G/5G Massive MIMO radome panels with electrical downtilt, finned rear RRUs, shrouded microwave drums, and toggleable RF radiation lobes.',
  sliders: [
    { key: 'sectorTiers', label: '5G Sector Tiers', min: 1, max: 3, step: 1, unit: 'tiers' },
    { key: 'mwDishes', label: 'Microwave Drums', min: 0, max: 4, step: 1, unit: 'dishes' },
    { key: 'downtiltDeg', label: 'Electrical Downtilt', min: 0, max: 14, step: 1, unit: '°' },
    { key: 'showRfLobes', label: 'RF Coverage Lobes', min: 0, max: 1, step: 1, unit: '' },
    { key: 'mountRadius', label: 'Standoff Radius', min: 0.14, max: 0.34, step: 0.02, unit: 'm' },
    { key: 'headScale', label: 'Display Scale', min: 0.9, max: 1.8, step: 0.1, unit: 'x' },
  ],
  presets: [
    {
      id: 'rf_head_triple_5g',
      label: '3-Tier 5G C-Band + Backhaul',
      recipe: makeCustomRecipe({
        customAssetId: 'tower_rf_array',
        presetId: 'rf_head_triple_5g',
        name: '3-Tier 5G C-Band + Backhaul Head',
        seed: 8201,
        geometryParams: { sectorTiers: 2, mwDishes: 3, downtiltDeg: 6, showRfLobes: 1, mountRadius: 0.22, headScale: 1.4 },
        baseColor: '#e6ebf2',
        accentColor: '#22d3ee',
        massKg: 185,
        paddingM: 0.01,
      }),
    },
    {
      id: 'rf_head_clean_mimo',
      label: 'Clean Dual-Sector Array',
      recipe: makeCustomRecipe({
        customAssetId: 'tower_rf_array',
        presetId: 'rf_head_clean_mimo',
        name: 'Clean Dual-Sector 5G Array',
        seed: 8202,
        geometryParams: { sectorTiers: 2, mwDishes: 2, downtiltDeg: 4, showRfLobes: 0, mountRadius: 0.2, headScale: 1.4 },
        baseColor: '#eef2f6',
        accentColor: '#38bdf8',
        massKg: 160,
        paddingM: 0.01,
      }),
    },
    {
      id: 'rf_head_microwave_hub',
      label: 'Quad Microwave Backhaul Hub',
      recipe: makeCustomRecipe({
        customAssetId: 'tower_rf_array',
        presetId: 'rf_head_microwave_hub',
        name: 'Quad Microwave Backhaul Hub',
        seed: 8203,
        geometryParams: { sectorTiers: 1, mwDishes: 4, downtiltDeg: 2, showRfLobes: 0, mountRadius: 0.24, headScale: 1.5 },
        baseColor: '#e2e8f0',
        accentColor: '#f59e0b',
        massKg: 210,
        paddingM: 0.01,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const sectorTiers = Math.round(gp.sectorTiers ?? 2);
    const mwDishes = Math.round(gp.mwDishes ?? 3);
    const downtiltDeg = gp.downtiltDeg ?? 6;
    const showRfLobes = (gp.showRfLobes ?? 1) >= 0.5;
    const mountRadius = gp.mountRadius ?? 0.22;
    const headScale = gp.headScale ?? 1.4;

    const disposables: Array<{ dispose: () => void }> = [];
    const built = buildTowerSectorArrayParts(sectorTiers, mwDishes, mountRadius, downtiltDeg, showRfLobes, headScale);

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x8b95a5, metalness: 0.78, roughness: 0.36 });
    const radomeMat = new THREE.MeshPhysicalMaterial({ color: 0xf1f5f9, roughness: 0.26, metalness: 0.06, clearcoat: 0.35 });
    const rruMat = new THREE.MeshStandardMaterial({ color: 0x2a313c, metalness: 0.62, roughness: 0.42 });
    const dishMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ec, metalness: 0.35, roughness: 0.32 });
    const ledMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 1.6, roughness: 0.2 });
    const lobeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });

    disposables.push(
      built.steelGeo, built.radomeGeo, built.rruGeo, built.dishGeo, built.ledGeo,
      steelMat, radomeMat, rruMat, dishMat, ledMat, lobeMat,
    );
    if (built.lobeGeo) disposables.push(built.lobeGeo);

    const root = new THREE.Group();
    root.name = 'tower_rf_array_root';

    const steelGroup = new THREE.Group();
    steelGroup.name = 'rf_mount_steel';
    const sm = new THREE.Mesh(built.steelGeo, steelMat);
    sm.castShadow = true;
    steelGroup.add(sm);

    const panelsGroup = new THREE.Group();
    panelsGroup.name = 'rf_mimo_panels';
    const rm = new THREE.Mesh(built.radomeGeo, radomeMat);
    rm.castShadow = true;
    panelsGroup.add(rm, new THREE.Mesh(built.rruGeo, rruMat), new THREE.Mesh(built.ledGeo, ledMat));

    const dishGroup = new THREE.Group();
    dishGroup.name = 'rf_microwave_drums';
    const dm = new THREE.Mesh(built.dishGeo, dishMat);
    dm.castShadow = true;
    dishGroup.add(dm);

    if (built.lobeGeo) {
      const lobeMesh = new THREE.Mesh(built.lobeGeo, lobeMat);
      lobeMesh.name = 'rf_radiation_lobes';
      lobeMesh.userData.ignoreCollider = true;
      panelsGroup.add(lobeMesh);
    }

    root.add(steelGroup, panelsGroup, dishGroup);

    return {
      root,
      needsContinuousLoop: showRfLobes,
      update(_dt, elapsed, explodeM) {
        panelsGroup.position.y = explodeM * 0.7;
        dishGroup.position.y = -explodeM * 0.6;
        if (showRfLobes) {
          lobeMat.opacity = 0.13 + Math.sin(elapsed * 2.4) * 0.06;
        }
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const s = recipe.geometryParams.headScale ?? 1.4;
    return `
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(${(0.18 * s).toFixed(3)}, ${(0.2 * s).toFixed(3)}, ${(0.85 * s).toFixed(3)}, 16), secondaryMat);
  collar.position.y = ${(0.45 * s).toFixed(3)};
  root.add(collar);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(${(0.14 * s).toFixed(3)}, ${(0.34 * s).toFixed(3)}, ${(0.05 * s).toFixed(3)}), primaryMat);
    panel.position.set(Math.sin(a) * ${(0.42 * s).toFixed(3)}, ${(0.55 * s).toFixed(3)}, Math.cos(a) * ${(0.42 * s).toFixed(3)});
    panel.rotation.y = a;
    root.add(panel);
  }`;
  },
};

export const TOWER_BTS_COMPOUND_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'tower_bts_compound',
  shortLabel: 'BTS Shelter & Ice-Bridge',
  name: 'Telecom BTS Equipment Shelter, Generator & Waveguide Ice-Bridge',
  category: 'Architecture & Telecom',
  description:
    'Ground telecom compound featuring precast concrete Base Transceiver Station shelter, dual HVAC units, standby diesel generator, galvanized overhead waveguide ice-bridge with coax bundle, and security fence posts.',
  sliders: [
    { key: 'bridgeLen', label: 'Ice-Bridge Span', min: 0.32, max: 0.9, step: 0.04, unit: 'm' },
    { key: 'includeGenerator', label: 'Diesel Generator', min: 0, max: 1, step: 1, unit: '' },
    { key: 'includeFence', label: 'Perimeter Posts', min: 0, max: 1, step: 1, unit: '' },
    { key: 'compoundScale', label: 'Display Scale', min: 1.0, max: 2.2, step: 0.1, unit: 'x' },
    { key: 'weathering', label: 'Concrete Patina', min: 0, max: 1, step: 0.05, unit: 'x' },
    { key: 'accentTone', label: 'Gen Finish (0=Tan 1=Yellow 2=Slate)', min: 0, max: 2, step: 1, unit: '' },
  ],
  presets: [
    {
      id: 'bts_full_compound',
      label: 'Full BTS + Generator + Bridge',
      recipe: makeCustomRecipe({
        customAssetId: 'tower_bts_compound',
        presetId: 'bts_full_compound',
        name: 'Full BTS Shelter & Ice-Bridge',
        seed: 8251,
        geometryParams: { bridgeLen: 0.56, includeGenerator: 1, includeFence: 1, compoundScale: 1.6, weathering: 0.25, accentTone: 0 },
        baseColor: '#c9c6bc',
        accentColor: '#d97706',
        massKg: 4200,
        foleyProfile: 'stone_crunch',
        paddingM: 0.01,
      }),
    },
    {
      id: 'bts_compact_urban',
      label: 'Compact Urban BTS Shelter',
      recipe: makeCustomRecipe({
        customAssetId: 'tower_bts_compound',
        presetId: 'bts_compact_urban',
        name: 'Compact Urban BTS Shelter',
        seed: 8252,
        geometryParams: { bridgeLen: 0.36, includeGenerator: 0, includeFence: 0, compoundScale: 1.7, weathering: 0.12, accentTone: 2 },
        baseColor: '#d4d4d0',
        accentColor: '#f59e0b',
        massKg: 3100,
        foleyProfile: 'stone_crunch',
        paddingM: 0.01,
      }),
    },
    {
      id: 'bts_heavy_backup',
      label: 'Industrial Yellow Backup Site',
      recipe: makeCustomRecipe({
        customAssetId: 'tower_bts_compound',
        presetId: 'bts_heavy_backup',
        name: 'Industrial Yellow Backup BTS',
        seed: 8253,
        geometryParams: { bridgeLen: 0.72, includeGenerator: 1, includeFence: 1, compoundScale: 1.5, weathering: 0.35, accentTone: 1 },
        baseColor: '#bfbba9',
        accentColor: '#eab308',
        massKg: 4600,
        foleyProfile: 'stone_crunch',
        paddingM: 0.01,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const bridgeLen = gp.bridgeLen ?? 0.56;
    const includeGenerator = (gp.includeGenerator ?? 1) >= 0.5;
    const includeFence = (gp.includeFence ?? 1) >= 0.5;
    const compoundScale = gp.compoundScale ?? 1.6;
    const accentTone = Math.round(gp.accentTone ?? 0);

    const disposables: Array<{ dispose: () => void }> = [];
    const built = buildTowerBtsCompoundParts(bridgeLen, includeGenerator, includeFence, compoundScale);

    const genColors = [0xc9b48a, 0xd99b1e, 0x3b4454];
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0xcbc7bc, roughness: 0.82, metalness: 0.05 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x8b95a3, metalness: 0.76, roughness: 0.38 });
    const genMat = new THREE.MeshStandardMaterial({ color: genColors[accentTone] ?? 0xc9b48a, roughness: 0.42, metalness: 0.48 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.36, metalness: 0.2 });

    disposables.push(built.concreteGeo, built.steelGeo, built.genGeo, built.accentGeo, concreteMat, steelMat, genMat, accentMat);

    const root = new THREE.Group();
    root.name = 'tower_bts_compound_root';

    const shelterTier = new THREE.Group();
    shelterTier.name = 'bts_concrete_shelter';
    const cm = new THREE.Mesh(built.concreteGeo, concreteMat);
    cm.castShadow = true;
    cm.receiveShadow = true;
    shelterTier.add(cm, new THREE.Mesh(built.accentGeo, accentMat));

    const hardwareTier = new THREE.Group();
    hardwareTier.name = 'bts_icebridge_hvac';
    const sm = new THREE.Mesh(built.steelGeo, steelMat);
    sm.castShadow = true;
    hardwareTier.add(sm);

    const genTier = new THREE.Group();
    genTier.name = 'bts_backup_generator';
    const gm = new THREE.Mesh(built.genGeo, genMat);
    gm.castShadow = true;
    genTier.add(gm);

    root.add(shelterTier, hardwareTier, genTier);

    return {
      root,
      needsContinuousLoop: false,
      update(_dt, _elapsed, explodeM) {
        hardwareTier.position.y = explodeM * 0.55;
        genTier.position.z = -explodeM * 0.65;
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const s = recipe.geometryParams.compoundScale ?? 1.6;
    return `
  const shelter = new THREE.Mesh(new THREE.BoxGeometry(${(0.64 * s).toFixed(3)}, ${(0.36 * s).toFixed(3)}, ${(0.44 * s).toFixed(3)}), primaryMat);
  shelter.position.y = ${(0.18 * s).toFixed(3)};
  root.add(shelter);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(${(0.56 * s).toFixed(3)}, ${(0.03 * s).toFixed(3)}, ${(0.14 * s).toFixed(3)}), secondaryMat);
  bridge.position.set(${(-0.6 * s).toFixed(3)}, ${(0.28 * s).toFixed(3)}, 0);
  root.add(bridge);`;
  },
};
