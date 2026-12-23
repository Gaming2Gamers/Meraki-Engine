import * as THREE from 'three';
import { GeneratedAssetHandle } from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { WalkableZone } from '../../physics/walkableSurface';
import { PartSocket, ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import {
  createChamferedBoxGeometry,
  createChamferedCylinderGeometry,
  createCrownedYachtRoofGeometry,
  createRoundedPlateGeometry,
} from '../../utils/chamferGeometry';
import {
  buildParallelTransportTube,
  clamp,
  createPlankWoodTexture,
  ensureOutwardWinding,
  groundGroupToZero,
  lerp,
  safeMergeGeos,
} from './maritimeShared';

function makeYachtCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Procedural illuminated "GAMING2GAMERS ∞" superstructure wing nameplate texture.
 */
function createG2GWingBadgeTexture(accentHex: string, bgHex: string): THREE.CanvasTexture | null {
  const c = makeYachtCanvas(1024, 192);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 1024, 192);

  // Subtle brushed dark titanium gradient
  const grad = ctx.createLinearGradient(0, 0, 1024, 192);
  grad.addColorStop(0, 'rgba(255,255,255,0.08)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0.06)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 192);

  // Illuminated neon perimeter trim line
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 996, 164);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 66px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GAMING2GAMERS ∞', 512, 82);

  ctx.fillStyle = accentHex;
  ctx.font = '700 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('SANCTUARY · ELYSIUM FLEET · CAT-A OCEAN', 512, 142);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural Dual-Monitor Gaming2Gamers LAN Battle-Station HUD texture (3D viewport + squad telemetry + code/chat).
 */
function createLanMonitorScreenTexture(accentHex: string, secondaryHex: string): THREE.CanvasTexture | null {
  const c = makeYachtCanvas(512, 256);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const bg = ctx.createLinearGradient(0, 0, 512, 256);
  bg.addColorStop(0, '#060b16');
  bg.addColorStop(0.55, '#0c162c');
  bg.addColorStop(1, '#120b24');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Perspective cyber wireframe horizon grid in main game viewport
  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 1.5;
  for (let y = 135; y <= 245; y += 18) {
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(350, y);
    ctx.stroke();
  }
  for (let x = 24; x <= 344; x += 36) {
    ctx.beginPath();
    ctx.moveTo(182, 118);
    ctx.lineTo(x, 246);
    ctx.stroke();
  }
  ctx.globalAlpha = 1.0;

  // Tactical crosshair & 3D sanctuary avatar diamond
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(182, 116, 36, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = secondaryHex;
  ctx.beginPath();
  ctx.moveTo(182, 68);
  ctx.lineTo(214, 116);
  ctx.lineTo(182, 164);
  ctx.lineTo(150, 116);
  ctx.closePath();
  ctx.stroke();

  // Header badge
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('G2G ∞ ELYSIUM LAN · 240 FPS · 11ms SATCOM', 18, 28);

  // Right pane: Squad Voice / Stream Telemetry bars
  ctx.fillStyle = 'rgba(15,23,42,0.88)';
  ctx.fillRect(362, 14, 136, 228);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2;
  ctx.strokeRect(362, 14, 136, 228);

  const barColors = [accentHex, secondaryHex, '#22c55e', '#38bdf8', '#f59e0b'];
  for (let i = 0; i < 5; i++) {
    const by = 44 + i * 38;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(376, by, 108, 16);
    ctx.fillStyle = barColors[i];
    ctx.fillRect(376, by, 54 + ((i * 19) % 50), 16);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural Glass-Bridge Marine Radar PPI + Bathymetric Chartplotter MFD screen texture.
 */
function createBridgeMfdTexture(accentHex: string): THREE.CanvasTexture | null {
  const c = makeYachtCanvas(512, 192);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#041019';
  ctx.fillRect(0, 0, 512, 192);

  // Left MFD: X-Band Marine Radar PPI rings & sweep
  const rx = 112;
  const ry = 96;
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 1.6;
  for (const r of [24, 48, 72]) {
    ctx.beginPath();
    ctx.arc(rx, ry, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(16,185,129,0.28)';
  ctx.beginPath();
  ctx.moveTo(rx, ry);
  ctx.arc(rx, ry, 72, -0.55, 0.15);
  ctx.closePath();
  ctx.fill();

  // Middle MFD: Bathymetric GPS Chartplotter track
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(204, 18, 148, 156);
  ctx.beginPath();
  ctx.moveTo(222, 154);
  ctx.quadraticCurveTo(268, 92, 334, 38);
  ctx.stroke();

  // Right MFD: Twin Pod-Drive RPM & Depth Telemetry
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('HDG 042°T', 372, 44);
  ctx.fillStyle = accentHex;
  ctx.fillText('SPD 28.4 KT', 372, 78);
  ctx.fillStyle = '#34d399';
  ctx.fillText('DEP 46.2 M', 372, 112);
  ctx.fillStyle = '#facc15';
  ctx.fillText('STARLINK OK', 372, 146);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural circular "G2G ∞" VTOL Drone / Mini-Helipad landing deck marking.
 */
function createDroneHelipadTexture(accentHex: string): THREE.CanvasTexture | null {
  const c = makeYachtCanvas(512, 512);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#141923';
  ctx.fillRect(0, 0, 512, 512);

  // Outer warning dashed ring
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 14;
  ctx.setLineDash([34, 18]);
  ctx.beginPath();
  ctx.arc(256, 256, 224, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Inner illuminated cyan/violet alignment ring
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(256, 256, 174, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp H + G2G ∞ center callsign
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 132px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', 256, 234);

  ctx.fillStyle = accentHex;
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.fillText('G2G ∞ VTOL', 256, 344);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface YachtHullSpec {
  hullLen: number;
  zTransom: number;
  zBow: number;
  beam: number;
  keelYAt: (s: number) => number;
  chineYAt: (s: number) => number;
  sheerYAt: (s: number) => number;
  deckEdgeYAt: (s: number) => number;
  chineHalfWAt: (s: number) => number;
  sheerHalfWAt: (s: number) => number;
  zAt: (s: number) => number;
}

function makeYachtHullSpec(L: number, B: number, isExplorer: boolean): YachtHullSpec {
  const zTransom = -L * 0.405;
  const zBow = L * 0.5;
  const hullLen = zBow - zTransom;
  const halfB = B * 0.5;

  const beamEnv = (s: number): number => {
    if (s < 0.55) {
      // Full planing/fast-displacement aft beam tapering slightly toward transom
      const t = s / 0.55;
      return lerp(0.88, 1.0, Math.sin(t * Math.PI * 0.5));
    }
    // Sleek parabolic entry tapering smoothly to razor plumb bow
    const u = clamp((1.0 - s) / 0.45, 0, 1);
    return Math.pow(u, 0.68);
  };

  return {
    hullLen,
    zTransom,
    zBow,
    beam: B,
    zAt: (s: number) => lerp(zTransom, zBow, s),
    keelYAt: (s: number) => {
      // Flat aft planing run rising gently at forefoot toward plumb stem
      const bowRise = s > 0.72 ? Math.pow((s - 0.72) / 0.28, 1.85) * 0.36 : 0;
      const aftRocker = s < 0.14 ? (0.14 - s) * 0.22 : 0;
      return 0.22 + bowRise + aftRocker;
    },
    chineYAt: (s: number) => {
      return 0.64 + Math.pow(s, 1.45) * 0.42;
    },
    sheerYAt: (s: number) => {
      // High forward explorer/superyacht sheer flare
      const bowFlare = Math.pow(s, 1.6) * (isExplorer ? 0.62 : 0.46);
      const aftDrop = (1 - s) * 0.08;
      return 1.56 + bowFlare - aftDrop;
    },
    deckEdgeYAt: (s: number) => {
      const bowFlare = Math.pow(s, 1.6) * (isExplorer ? 0.62 : 0.46);
      const aftDrop = (1 - s) * 0.08;
      return 1.46 + bowFlare - aftDrop;
    },
    chineHalfWAt: (s: number) => Math.max(0.035, halfB * 0.86 * beamEnv(s)),
    sheerHalfWAt: (s: number) => Math.max(0.04, halfB * beamEnv(s)),
  };
}

/**
 * Builds a closed, watertight, positive-volume lofted superyacht hull with hard planing chine,
 * flared plumb bow, solid recessed main-deck & foredeck top cap, and transom closure.
 */
function buildWatertightSuperyachtHull(spec: YachtHullSpec): THREE.BufferGeometry {
  const stations = 26;
  // Cross-section ring of 14 vertices around perimeter (CCW looking from +Z):
  // 0: keel centerline, 1..3: stbd (+X) deadrise & chine step, 4..5: stbd flared topside & gunwale,
  // 6: stbd recessed deck sole, 7: centerline deck crown, 8: port recessed deck sole,
  // 9..10: port gunwale & topside, 11..13: port chine & deadrise
  const ringCount = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= stations; i++) {
    const s = i / stations;
    const z = spec.zAt(s);
    const yKeel = spec.keelYAt(s);
    const yChine = spec.chineYAt(s);
    const ySheer = spec.sheerYAt(s);
    const yDeck = s > 0.64 ? ySheer - 0.06 : 1.32;
    const wChine = spec.chineHalfWAt(s);
    const wSheer = spec.sheerHalfWAt(s);
    const wBulwarkIn = Math.max(0.02, wSheer - 0.11);

    const ring: Array<[number, number]> = [
      [0, yKeel],
      [wChine * 0.52, lerp(yKeel, yChine, 0.52)],
      [wChine * 0.96, yChine - 0.02],
      [wChine * 1.02, yChine + 0.03], // crisp spray-rail chine step
      [lerp(wChine, wSheer, 0.62), lerp(yChine, ySheer, 0.56)],
      [wSheer, ySheer],
      [wBulwarkIn, yDeck],
      [0, yDeck + 0.02],
      [-wBulwarkIn, yDeck],
      [-wSheer, ySheer],
      [-lerp(wChine, wSheer, 0.62), lerp(yChine, ySheer, 0.56)],
      [-wChine * 1.02, yChine + 0.03],
      [-wChine * 0.96, yChine - 0.02],
      [-wChine * 0.52, lerp(yKeel, yChine, 0.52)],
    ];

    for (let j = 0; j < ringCount; j++) {
      positions.push(ring[j][0], ring[j][1], z);
      uvs.push(j / ringCount, s);
    }
  }

  for (let i = 0; i < stations; i++) {
    const r0 = i * ringCount;
    const r1 = (i + 1) * ringCount;
    for (let j = 0; j < ringCount; j++) {
      const jNext = (j + 1) % ringCount;
      const a = r0 + j;
      const b = r0 + jNext;
      const c = r1 + j;
      const d = r1 + jNext;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Watertight Aft Transom Cap (station 0)
  const aftCenterIdx = positions.length / 3;
  const aftMidY = (spec.keelYAt(0) + 1.32) * 0.5;
  positions.push(0, aftMidY, spec.zAt(0));
  uvs.push(0.5, 0);
  for (let j = 0; j < ringCount; j++) {
    const jNext = (j + 1) % ringCount;
    indices.push(aftCenterIdx, j, jNext);
  }

  // Watertight Plumb-Bow Stem Cap (station N)
  const bowCenterIdx = positions.length / 3;
  const lastRing = stations * ringCount;
  const bowMidY = (spec.keelYAt(1) + spec.sheerYAt(1)) * 0.5;
  positions.push(0, bowMidY, spec.zAt(1));
  uvs.push(0.5, 1);
  for (let j = 0; j < ringCount; j++) {
    const jNext = (j + 1) % ringCount;
    indices.push(bowCenterIdx, lastRing + jNext, lastRing + j);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return ensureOutwardWinding(geo);
}

/**
 * Builds the flagship 1:1 meter-scale Walk-In Gaming2Gamers Superyacht (`boat_gaming2gamers_yacht_v1`).
 */
export function buildGaming2GamersYachtAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'Gaming2GamersSuperyacht';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const gp = recipe.geometryParams;
  // 0 = G2G Sanctuary Flagship, 1 = Midnight Stealth Esports, 2 = Leviathan Expedition Explorer
  const archetype = Math.round(clamp(gp.archetype ?? 0, 0, 2));
  const lengthM = clamp(gp.lengthM ?? 14.2, 11.0, 18.0);
  const beamM = clamp(gp.beamM ?? lengthM * 0.302, 3.2, 5.4);
  const ledGlow = clamp(gp.ledGlow ?? 0.85, 0, 1.5);
  const radarSpin = (gp.radarSpin ?? 1) >= 0.5;
  const oceanMotion = (gp.waterBob ?? 1) >= 0.5;

  const isStealth = archetype === 1;
  const isExplorer = archetype === 2;

  const hullSpec = makeYachtHullSpec(lengthM, beamM, isExplorer);

  // ── Coherent Superyacht Studio PBR Palette ─────────────────────────────────
  const primaryHullColor = recipe.materialParams.baseColor;
  const accentLedHex =
    recipe.materialParams.accentColor || (isStealth ? '#a855f7' : isExplorer ? '#38bdf8' : '#06b6d4');
  const secondaryLedHex = isStealth ? '#f59e0b' : '#a855f7';

  const teakTex = createPlankWoodTexture('#a97442', '#3d2512', recipe.seed, 18);
  if (teakTex) {
    teakTex.repeat.set(3, 8);
    track(teakTex);
  }

  const hullMat = track(
    new THREE.MeshPhysicalMaterial({
      color: primaryHullColor,
      roughness: isStealth ? 0.22 : 0.14,
      metalness: isStealth ? 0.45 : 0.08,
      clearcoat: 0.94,
      clearcoatRoughness: 0.08,
    }),
  );

  const superWhiteMat = track(
    new THREE.MeshPhysicalMaterial({
      color: isStealth ? '#1b202b' : '#f4f7fb',
      roughness: 0.16,
      metalness: isStealth ? 0.38 : 0.05,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    }),
  );

  const carbonMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#141821',
      roughness: 0.28,
      metalness: 0.52,
      clearcoat: 0.65,
    }),
  );

  const antifoulMat = track(
    new THREE.MeshStandardMaterial({
      color: isExplorer ? '#0f172a' : '#0b0f17',
      roughness: 0.48,
      metalness: 0.22,
    }),
  );

  const teakMat = track(
    new THREE.MeshPhysicalMaterial({
      color: teakTex ? '#ffffff' : '#a97442',
      ...(teakTex ? { map: teakTex } : {}),
      roughness: 0.44,
      metalness: 0.03,
      clearcoat: 0.28,
    }),
  );

  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: '#dfe7f0',
      roughness: 0.14,
      metalness: 0.96,
    }),
  );

  const bronzePropMat = track(
    new THREE.MeshStandardMaterial({
      color: '#d4a146',
      roughness: 0.22,
      metalness: 0.92,
    }),
  );

  const loungeLeatherMat = track(
    new THREE.MeshPhysicalMaterial({
      color: isStealth ? '#252a36' : '#eae6df',
      roughness: 0.58,
      metalness: 0.03,
      sheen: 0.42,
    }),
  );

  const gamingChairMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#171c26',
      roughness: 0.52,
      metalness: 0.08,
      sheen: 0.35,
    }),
  );

  const ledMat = track(
    new THREE.MeshStandardMaterial({
      color: accentLedHex,
      emissive: accentLedHex,
      emissiveIntensity: 0.55 + ledGlow * 1.45,
      roughness: 0.18,
      metalness: 0.1,
    }),
  );

  const spaWaterMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#22d3ee',
      emissive: '#0891b2',
      emissiveIntensity: 0.35 + ledGlow * 0.45,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.82,
    }),
  );

  // Software-WebGL safe tinted yacht glass (skips expensive multi-pass FBO transmission on SwiftShader!)
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#0c1e33',
      roughness: 0.06,
      metalness: 0.12,
      transmission: isSoftwareGl ? 0 : 0.62,
      ior: 1.5,
      thickness: 0.04,
      transparent: true,
      opacity: isSoftwareGl ? 0.36 : 0.68,
      depthWrite: false,
      clearcoat: 1.0,
    }),
  );

  const radomeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: isStealth ? '#28303e' : '#f8fafc',
      roughness: 0.2,
      metalness: 0.08,
      clearcoat: 0.85,
    }),
  );

  const rovYellowMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#facc15',
      roughness: 0.22,
      metalness: 0.12,
      clearcoat: 0.85,
    }),
  );

  const yachtRig = new THREE.Group();
  yachtRig.name = 'YachtRig';
  root.add(yachtRig);

  // 4 Explodable Construction Tiers
  const hullTier = new THREE.Group();
  hullTier.name = 'HullAndSwimPlatform';
  const mainDeckTier = new THREE.Group();
  mainDeckTier.name = 'MainDeckAndGamingLounge';
  const flybridgeTier = new THREE.Group();
  flybridgeTier.name = 'FlybridgeAndDronePad';
  const radarArchTier = new THREE.Group();
  radarArchTier.name = 'RadarArchAndSatcom';

  yachtRig.add(hullTier, mainDeckTier, flybridgeTier, radarArchTier);

  const addMerged = (
    parent: THREE.Group,
    geos: THREE.BufferGeometry[],
    mat: THREE.Material,
    name: string,
    castShadow = true,
  ): THREE.Mesh | null => {
    const merged = safeMergeGeos(geos);
    if (!merged) return null;
    const m = new THREE.Mesh(track(merged), mat);
    m.name = name;
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Key vertical & longitudinal elevation stations
  const swimPlatformY = 0.64;
  const mainDeckY = 1.33;
  const saloonCeilY = 3.44;
  const flybridgeY = 3.5;
  const hardtopY = 5.64;

  const swimAftZ = -lengthM * 0.5;
  const swimFwdZ = hullSpec.zTransom + 0.06;
  const saloonAftZ = -lengthM * 0.195;
  const saloonFwdZ = lengthM * 0.175;
  const halfBeam = beamM * 0.5;
  const saloonHalfW = halfBeam - 0.44; // leaves 0.44m walk-around side decks port & starboard!

  // ═══════════════════════════════════════════════════════════════════════════
  // TIER 0: HULL, SWIM PLATFORM, PROPULSION, CLEATS & GUNWALE ROD/SAFETY MOUNTS
  // ═══════════════════════════════════════════════════════════════════════════
  const hullPrimaryGeos: THREE.BufferGeometry[] = [];
  const hullAntifoulGeos: THREE.BufferGeometry[] = [];
  const hullTeakGeos: THREE.BufferGeometry[] = [];
  const hullChromeGeos: THREE.BufferGeometry[] = [];
  const hullLedGeos: THREE.BufferGeometry[] = [];
  const hullCarbonGeos: THREE.BufferGeometry[] = [];

  // 1. Watertight lofted superyacht hull
  hullPrimaryGeos.push(buildWatertightSuperyachtHull(hullSpec));

  // Centerline deep-V skeg keel + twin rudder skegs defining y=0 baseline
  const skegLen = lengthM * 0.52;
  const centerSkeg = createChamferedBoxGeometry(0.16, 0.22, skegLen, 0.03, 2);
  centerSkeg.translate(0, 0.14, -lengthM * 0.05);
  hullAntifoulGeos.push(centerSkeg);

  // Bootstripe waterline accent LED/carbon belt + 6 Panoramic Hull Owner-Suite Windows
  for (const sx of [-1, 1] as const) {
    const rubPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) {
      const s = i / 20;
      rubPts.push(
        new THREE.Vector3(
          sx * (hullSpec.sheerHalfWAt(s) + 0.018),
          hullSpec.sheerYAt(s) - 0.02,
          hullSpec.zAt(s),
        ),
      );
    }
    hullChromeGeos.push(buildParallelTransportTube(rubPts, () => 0.026, 8, true));

    // 3 Recessed Panoramic Smoked-Glass Hull Portlights per side
    for (const sWin of [0.24, 0.42, 0.58]) {
      const wz = hullSpec.zAt(sWin);
      const wy = lerp(hullSpec.chineYAt(sWin), hullSpec.sheerYAt(sWin), 0.52);
      const wx = sx * (lerp(hullSpec.chineHalfWAt(sWin), hullSpec.sheerHalfWAt(sWin), 0.55) - 0.01);
      const bezel = createChamferedBoxGeometry(0.06, 0.28, 1.05, 0.015, 2);
      bezel.rotateY(sx * (sWin > 0.5 ? -0.14 : -0.03));
      bezel.translate(wx, wy, wz);
      hullCarbonGeos.push(bezel);
    }

    // Bow Thruster Tunnel Ring (`s = 0.74`, seated cleanly above forefoot keel curve)
    const sThr = 0.74;
    const thrY = lerp(hullSpec.keelYAt(sThr), hullSpec.chineYAt(sThr), 0.62);
    const thrX = sx * (lerp(0.05, hullSpec.chineHalfWAt(sThr), 0.62) + 0.01);
    const thrRing = new THREE.TorusGeometry(0.105, 0.018, 8, 18);
    thrRing.rotateY(Math.PI * 0.5);
    thrRing.translate(thrX, thrY, hullSpec.zAt(sThr));
    hullChromeGeos.push(thrRing);
  }

  // Twin Underwater Shafts, Struts, Hydrofoil Rudders & Live-Spinning 5-Blade Skewed Bronze Props
  const propZ = hullSpec.zTransom + 0.88;
  const rudderZ = hullSpec.zTransom + 0.34;
  const propOffsetX = beamM * 0.21;
  const propPivots: THREE.Group[] = [];

  for (const sx of [-1, 1] as const) {
    const px = sx * propOffsetX;
    // Inclined prop shaft
    const shaft = createChamferedCylinderGeometry(0.034, 0.034, 1.45, 12, 0.004);
    shaft.rotateX(Math.PI * 0.5 - 0.16);
    shaft.translate(px, 0.27, propZ + 0.62);
    hullChromeGeos.push(shaft);

    // V-Strut bracket
    const strut = createChamferedBoxGeometry(0.045, 0.28, 0.16, 0.008, 1);
    strut.translate(px, 0.28, propZ + 0.09);
    hullAntifoulGeos.push(strut);

    // Hydrofoil spade rudder grounded cleanly near y = 0.03m
    const rudder = createChamferedBoxGeometry(0.055, 0.38, 0.32, 0.014, 2);
    rudder.translate(px, 0.22, rudderZ);
    hullAntifoulGeos.push(rudder);

    // Animated 5-Blade Skewed Marine Propeller
    const propPivot = new THREE.Group();
    propPivot.position.set(px, 0.16, propZ - 0.06);
    const bladeGeos: THREE.BufferGeometry[] = [];
    const hub = createChamferedCylinderGeometry(0.048, 0.062, 0.16, 14, 0.01);
    hub.rotateX(Math.PI * 0.5);
    bladeGeos.push(hub);
    for (let b = 0; b < 5; b++) {
      const ang = (b / 5) * Math.PI * 2;
      const blade = createRoundedPlateGeometry(0.095, 0.155, 0.014, 0.035, 0.003);
      blade.rotateY(0.52 * sx);
      blade.translate(0, 0.105, 0);
      blade.rotateZ(ang);
      bladeGeos.push(blade);
    }
    addMerged(propPivot, bladeGeos, bronzePropMat, `BronzeProp_${sx > 0 ? 'Stbd' : 'Port'}`);
    hullTier.add(propPivot);
    propPivots.push(propPivot);
  }

  // 4 Underwater Transom Wake LED Flood Bars
  for (const lx of [-0.95, -0.34, 0.34, 0.95]) {
    const ledBar = createChamferedBoxGeometry(0.32, 0.055, 0.04, 0.01, 1);
    ledBar.translate(lx, 0.42, hullSpec.zTransom - 0.015);
    hullLedGeos.push(ledBar);
  }

  // 2. Aft Beach-Club Swim Platform + Teak Planking + Telescoping Swim Ladder + Twin Boarding Stairs
  const swimLen = swimFwdZ - swimAftZ;
  const swimWidth = beamM * 0.86;
  const swimZMid = (swimAftZ + swimFwdZ) * 0.5;

  const swimHullBase = createChamferedBoxGeometry(swimWidth, 0.22, swimLen, 0.055, 2);
  swimHullBase.translate(0, swimPlatformY - 0.11, swimZMid);
  hullPrimaryGeos.push(swimHullBase);

  const swimTeakSole = createChamferedBoxGeometry(swimWidth - 0.14, 0.032, swimLen - 0.12, 0.008, 1);
  swimTeakSole.translate(0, swimPlatformY + 0.014, swimZMid);
  hullTeakGeos.push(swimTeakSole);

  // Under-lip ambient LED cove along swim platform stern edge
  const swimLedStrip = createChamferedBoxGeometry(swimWidth - 0.24, 0.024, 0.03, 0.005, 1);
  swimLedStrip.translate(0, swimPlatformY - 0.02, swimAftZ + 0.01);
  hullLedGeos.push(swimLedStrip);

  // Port-stern 316-Stainless Telescoping Swim Ladder
  for (const lx of [-swimWidth * 0.34 - 0.14, -swimWidth * 0.34 + 0.14]) {
    const rail = createChamferedCylinderGeometry(0.016, 0.016, 0.62, 10, 0.002);
    rail.rotateX(0.24);
    rail.translate(lx, swimPlatformY - 0.22, swimAftZ - 0.06);
    hullChromeGeos.push(rail);
  }
  for (let r = 0; r < 3; r++) {
    const rung = createChamferedBoxGeometry(0.28, 0.02, 0.045, 0.004, 1);
    rung.translate(-swimWidth * 0.34, swimPlatformY - 0.12 - r * 0.16, swimAftZ - 0.03 - r * 0.038);
    hullTeakGeos.push(rung);
  }

  // Twin Port & Starboard Teak Transom Boarding Staircases (Swim Platform 0.64m -> Main Aft Deck 1.33m)
  const stairSteps = 4;
  for (const sx of [-1, 1] as const) {
    const stairX = sx * (beamM * 0.33);
    for (let st = 0; st < stairSteps; st++) {
      const t = (st + 0.5) / stairSteps;
      const stepY = lerp(swimPlatformY, mainDeckY, (st + 1) / stairSteps);
      const stepZ = lerp(swimFwdZ - 0.12, hullSpec.zTransom + 0.68, t);
      const riser = createChamferedBoxGeometry(0.56, stepY - swimPlatformY + 0.08, 0.24, 0.018, 1);
      riser.translate(stairX, (swimPlatformY + stepY) * 0.5 - 0.04, stepZ);
      hullPrimaryGeos.push(riser);

      const tread = createChamferedBoxGeometry(0.54, 0.026, 0.23, 0.005, 1);
      tread.translate(stairX, stepY + 0.012, stepZ);
      hullTeakGeos.push(tread);
    }
  }

  // Center Aft Transom Bulwark Gate + Stainless Stern Safety Rail (hosts `yacht_safety_rail_mount`!)
  const transomGateW = beamM * 0.42;
  const transomWall = createChamferedBoxGeometry(transomGateW, 0.76, 0.18, 0.035, 2);
  transomWall.translate(0, mainDeckY + 0.34, hullSpec.zTransom + 0.18);
  hullPrimaryGeos.push(transomWall);

  const sternSafetyRail = createChamferedCylinderGeometry(0.02, 0.02, transomGateW * 0.88, 12, 0.002);
  sternSafetyRail.rotateZ(Math.PI * 0.5);
  const safetyRailY = mainDeckY + 0.84;
  const safetyRailZ = hullSpec.zTransom + 0.12;
  sternSafetyRail.translate(0, safetyRailY, safetyRailZ);
  hullChromeGeos.push(sternSafetyRail);
  for (const postX of [-transomGateW * 0.36, 0, transomGateW * 0.36]) {
    const post = createChamferedCylinderGeometry(0.016, 0.018, 0.2, 10, 0.002);
    post.translate(postX, mainDeckY + 0.76, safetyRailZ);
    hullChromeGeos.push(post);
  }

  // 4 Chamfered 316-Stainless Horn Mooring Cleats (2 Swim Platform, 2 Bow)
  const cleatCoords: Array<[number, number, number]> = [
    [-swimWidth * 0.42, swimPlatformY + 0.04, swimAftZ + 0.16],
    [swimWidth * 0.42, swimPlatformY + 0.04, swimAftZ + 0.16],
    [-0.42, hullSpec.sheerYAt(0.93) + 0.02, hullSpec.zAt(0.93)],
    [0.42, hullSpec.sheerYAt(0.93) + 0.02, hullSpec.zAt(0.93)],
  ];
  for (const [cx, cy, cz] of cleatCoords) {
    const horn = createChamferedBoxGeometry(0.055, 0.032, 0.22, 0.008, 2);
    horn.translate(cx, cy + 0.03, cz);
    hullChromeGeos.push(horn);
    const foot = createChamferedBoxGeometry(0.045, 0.035, 0.11, 0.006, 1);
    foot.translate(cx, cy + 0.008, cz);
    hullChromeGeos.push(foot);
  }

  // Twin Aft Gunwale 30° Stainless Trolling Rod Holders (exact mechanical mate for `fish_rod_pole_v1`!)
  const rodHolderZ = hullSpec.zTransom + 1.05;
  const rodHolderS = clamp((rodHolderZ - hullSpec.zTransom) / hullSpec.hullLen, 0.05, 0.3);
  const rodHolderX = hullSpec.sheerHalfWAt(rodHolderS) - 0.055;
  const rodHolderY = hullSpec.sheerYAt(rodHolderS) + 0.02;

  const stbdHolderDir = new THREE.Vector3(0.32, 0.86, -0.39).normalize();
  const portHolderDir = new THREE.Vector3(-0.32, 0.86, -0.39).normalize();

  for (const [sx, dir] of [
    [1, stbdHolderDir],
    [-1, portHolderDir],
  ] as const) {
    const tube = createChamferedCylinderGeometry(0.034, 0.03, 0.24, 14, 0.004);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    tube.applyQuaternion(q);
    tube.translate(sx * rodHolderX - dir.x * 0.09, rodHolderY - dir.y * 0.09, rodHolderZ - dir.z * 0.09);
    hullChromeGeos.push(tube);

    const flange = createChamferedCylinderGeometry(0.052, 0.052, 0.016, 16, 0.003);
    flange.applyQuaternion(q);
    flange.translate(sx * rodHolderX, rodHolderY, rodHolderZ);
    hullChromeGeos.push(flange);
  }

  addMerged(hullTier, hullPrimaryGeos, hullMat, 'YachtHullShell');
  addMerged(hullTier, hullAntifoulGeos, antifoulMat, 'YachtUnderbodySkegs');
  addMerged(hullTier, hullTeakGeos, teakMat, 'SwimPlatformAndStairTeak');
  addMerged(hullTier, hullChromeGeos, chromeMat, 'HullStainlessHardware');
  addMerged(hullTier, hullLedGeos, ledMat, 'UnderwaterAndTransomLeds', false);
  addMerged(hullTier, hullCarbonGeos, carbonMat, 'HullPortlightBezels');

  // ═══════════════════════════════════════════════════════════════════════════
  // TIER 1: MAIN DECK, WALK-IN 6-RIG LAN SANCTUARY SALOON, BRIDGE & FOREDECK SPA
  // ═══════════════════════════════════════════════════════════════════════════
  const mainSuperGeos: THREE.BufferGeometry[] = [];
  const mainTeakGeos: THREE.BufferGeometry[] = [];
  const mainCarbonGeos: THREE.BufferGeometry[] = [];
  const mainChromeGeos: THREE.BufferGeometry[] = [];
  const mainLeatherGeos: THREE.BufferGeometry[] = [];
  const mainChairGeos: THREE.BufferGeometry[] = [];
  const mainLedGeos: THREE.BufferGeometry[] = [];
  const mainGlassGeos: THREE.BufferGeometry[] = [];

  // 1. Planked Burmese Teak Main Deck Sole (Aft Cockpit + LAN Saloon Floor + Side Walkways)
  const mainDeckLen = lengthM * 0.62;
  const mainDeckZMid = -lengthM * 0.08;
  const mainTeakSole = createChamferedBoxGeometry(beamM * 0.84, 0.036, mainDeckLen, 0.008, 1);
  mainTeakSole.translate(0, mainDeckY + 0.016, mainDeckZMid);
  mainTeakGeos.push(mainTeakSole);

  // 2. Aft Al-Fresco Cocktail Lounge U-Sofa & Chamfered High-Gloss Teak Dining Table
  const aftLoungeZ = hullSpec.zTransom + 1.15;
  const aftSofaBack = createChamferedBoxGeometry(transomGateW * 0.92, 0.44, 0.56, 0.06, 2);
  aftSofaBack.translate(0, mainDeckY + 0.24, aftLoungeZ - 0.52);
  mainLeatherGeos.push(aftSofaBack);

  const aftBolster = createChamferedBoxGeometry(transomGateW * 0.9, 0.34, 0.22, 0.055, 2);
  aftBolster.translate(0, mainDeckY + 0.58, aftLoungeZ - 0.68);
  mainLeatherGeos.push(aftBolster);

  // Chamfered High-Gloss Teak Cocktail Table on Dual Stainless Pedestals
  const aftTableTop = createRoundedPlateGeometry(1.36, 0.68, 0.045, 0.12, 0.01);
  aftTableTop.rotateX(-Math.PI * 0.5);
  aftTableTop.translate(0, mainDeckY + 0.72, aftLoungeZ + 0.08);
  mainTeakGeos.push(aftTableTop);

  for (const tx of [-0.42, 0.42]) {
    const ped = createChamferedCylinderGeometry(0.038, 0.048, 0.68, 14, 0.004);
    ped.translate(tx, mainDeckY + 0.36, aftLoungeZ + 0.08);
    mainChromeGeos.push(ped);
  }

  // 3. True Hollow Superstructure Architecture (Sculpted Mullions + Panoramic Glass + Wide-Open Aft Saloon Doorway!)
  const saloonLen = saloonFwdZ - saloonAftZ;
  const saloonWallH = saloonCeilY - mainDeckY;
  const saloonZMid = (saloonAftZ + saloonFwdZ) * 0.5;

  // Port & Starboard Lower Sill Coamings + Structural Wing Buttress Mullions + Panoramic Window Bays
  for (const sx of [-1, 1] as const) {
    const wallX = sx * saloonHalfW;
    // Lower sill coaming (`0.58m` high so monitors & desks glow clearly above it through glass!)
    const sill = createChamferedBoxGeometry(0.14, 0.58, saloonLen, 0.025, 2);
    sill.translate(wallX, mainDeckY + 0.29, saloonZMid);
    mainSuperGeos.push(sill);

    // Upper header fascia beam supporting flybridge deck
    const header = createChamferedBoxGeometry(0.16, 0.24, saloonLen + 0.4, 0.03, 2);
    header.translate(wallX, saloonCeilY - 0.12, saloonZMid);
    mainSuperGeos.push(header);

    // 4 Raked aerodynamic carbon/white structural mullions framing 3 huge panoramic saloon windows
    for (let m = 0; m < 4; m++) {
      const mz = lerp(saloonAftZ + 0.08, saloonFwdZ - 0.12, m / 3);
      const mullion = createChamferedBoxGeometry(0.15, saloonWallH - 0.6, 0.24, 0.025, 2);
      mullion.rotateX(-0.14);
      mullion.translate(wallX, mainDeckY + 0.52 + (saloonWallH - 0.6) * 0.5, mz);
      if (m === 0 || m === 3) mainSuperGeos.push(mullion);
      else mainCarbonGeos.push(mullion);
    }

    // Continuous panoramic side saloon glass (`depthWrite: false` so LAN rigs shine right through!)
    const sideGlass = new THREE.BoxGeometry(0.03, saloonWallH - 0.82, saloonLen - 0.36);
    sideGlass.translate(wallX, mainDeckY + 0.58 + (saloonWallH - 0.82) * 0.5, saloonZMid);
    mainGlassGeos.push(sideGlass);

    // Aft Saloon Door Jambs leaving a wide `1.56m` clear center walk-in entrance!
    const jambW = Math.max(0.28, saloonHalfW - 0.78);
    const aftJamb = createChamferedBoxGeometry(jambW, saloonWallH, 0.14, 0.025, 2);
    aftJamb.translate(sx * (0.78 + jambW * 0.5), mainDeckY + saloonWallH * 0.5, saloonAftZ);
    mainSuperGeos.push(aftJamb);

    // Open retracted glass sliding door leaf parked neatly inside jamb
    const doorLeaf = new THREE.BoxGeometry(0.62, saloonWallH - 0.18, 0.035);
    doorLeaf.translate(sx * 1.06, mainDeckY + (saloonWallH - 0.18) * 0.5 + 0.04, saloonAftZ + 0.06);
    mainGlassGeos.push(doorLeaf);

    const doorHandle = createChamferedCylinderGeometry(0.014, 0.014, 0.58, 10, 0.002);
    doorHandle.translate(sx * 0.8, mainDeckY + 1.05, saloonAftZ + 0.09);
    mainChromeGeos.push(doorHandle);
  }

  // Forward Raked Panoramic Pilothouse Windshield (`30°` backward aerodynamic yacht rake into flybridge brow)
  const windH = 1.34;
  const windZ = saloonFwdZ + 0.36;
  const windY = mainDeckY + 1.38;
  const fwdApron = createChamferedBoxGeometry(saloonHalfW * 2, 0.86, 0.86, 0.05, 2);
  fwdApron.translate(0, mainDeckY + 0.43, saloonFwdZ + 0.34);
  mainSuperGeos.push(fwdApron);

  const windshieldGlass = new THREE.BoxGeometry(saloonHalfW * 1.9, windH, 0.036);
  windshieldGlass.rotateX(-0.52);
  windshieldGlass.translate(0, windY, windZ);
  mainGlassGeos.push(windshieldGlass);

  for (const mx of [-saloonHalfW + 0.07, 0, saloonHalfW - 0.07]) {
    const pillar = createChamferedBoxGeometry(0.095, windH + 0.04, 0.1, 0.018, 1);
    pillar.rotateX(-0.52);
    pillar.translate(mx, windY, windZ);
    mainCarbonGeos.push(pillar);
  }

  // 4. WALK-IN "GAMING2GAMERS" 6-RIG RGB DUAL-MONITOR LAN & VR SANCTUARY SALOON!
  const lanScreenTex = createLanMonitorScreenTexture(accentLedHex, secondaryLedHex);
  if (lanScreenTex) track(lanScreenTex);
  const lanScreenMat = track(
    new THREE.MeshStandardMaterial({
      color: lanScreenTex ? '#ffffff' : '#0ea5e9',
      ...(lanScreenTex ? { map: lanScreenTex, emissiveMap: lanScreenTex } : {}),
      emissive: '#ffffff',
      emissiveIntensity: 0.95,
      roughness: 0.16,
      metalness: 0.08,
    }),
  );
  const lanScreenGeos: THREE.BufferGeometry[] = [];

  const rigStationsZ = [
    saloonAftZ + saloonLen * 0.2,
    saloonAftZ + saloonLen * 0.45,
    saloonAftZ + saloonLen * 0.7,
  ];
  const deskY = mainDeckY + 0.74;

  for (const sx of [-1, 1] as const) {
    // Continuous Floating Carbon Esports Desk along port & starboard saloon walls + RGB Underglow Cove
    const deskLen = saloonLen * 0.72;
    const deskZMid = saloonAftZ + saloonLen * 0.45;
    const deskX = sx * (saloonHalfW - 0.36);

    const deskSlab = createChamferedBoxGeometry(0.58, 0.044, deskLen, 0.012, 2);
    deskSlab.translate(deskX, deskY, deskZMid);
    mainCarbonGeos.push(deskSlab);

    const deskLed = createChamferedBoxGeometry(0.035, 0.024, deskLen - 0.08, 0.005, 1);
    deskLed.translate(deskX - sx * 0.27, deskY - 0.02, deskZMid);
    mainLedGeos.push(deskLed);

    // Ceiling RGB Sanctuary Light Strips overhead inside Saloon
    const ceilLed = createChamferedBoxGeometry(0.04, 0.025, saloonLen * 0.84, 0.005, 1);
    ceilLed.translate(sx * 0.56, saloonCeilY - 0.06, saloonZMid);
    mainLedGeos.push(ceilLed);

    // 3 Battle-Stations per side = 6 Full RGB Dual-Monitor LAN Battle-Stations!
    for (const rz of rigStationsZ) {
      // Chamfered Tempered-Glass Mini-ITX Gaming PC Tower with Glowing GPU/Fan Bar
      const pcX = deskX + sx * 0.06;
      const pcZ = rz + 0.38;
      const pcTower = createChamferedBoxGeometry(0.2, 0.38, 0.34, 0.018, 2);
      pcTower.translate(pcX, deskY + 0.21, pcZ);
      mainCarbonGeos.push(pcTower);

      const pcRgbBar = createChamferedBoxGeometry(0.025, 0.3, 0.24, 0.004, 1);
      pcRgbBar.translate(pcX - sx * 0.095, deskY + 0.21, pcZ);
      mainLedGeos.push(pcRgbBar);

      // Dual Angled Widescreen Gaming Monitors on VESA Arm
      const vesaPost = createChamferedCylinderGeometry(0.018, 0.022, 0.34, 10, 0.002);
      vesaPost.translate(deskX + sx * 0.16, deskY + 0.18, rz - 0.04);
      mainChromeGeos.push(vesaPost);

      for (const mOff of [-0.23, 0.17]) {
        const tiltYaw = -sx * Math.PI * 0.5 + (mOff < 0 ? 0.16 : -0.16) * sx;
        const bezel = createChamferedBoxGeometry(0.42, 0.26, 0.024, 0.006, 1);
        bezel.rotateY(tiltYaw);
        bezel.translate(deskX + sx * 0.08, deskY + 0.25, rz + mOff);
        mainCarbonGeos.push(bezel);

        // Crisp illuminated G2G HUD screen plane offset cleanly in front of bezel (+local Z before yaw)
        const scr = new THREE.PlaneGeometry(0.39, 0.23);
        scr.translate(0, 0, 0.015);
        scr.rotateY(tiltYaw);
        scr.translate(deskX + sx * 0.08, deskY + 0.25, rz + mOff);
        lanScreenGeos.push(scr);
      }

      // RGB Mechanical Keyboard Deck
      const kb = createChamferedBoxGeometry(0.16, 0.018, 0.36, 0.004, 1);
      kb.translate(deskX - sx * 0.12, deskY + 0.03, rz - 0.03);
      mainCarbonGeos.push(kb);

      // Ergonomic Esports Bucket Chair facing the monitors (leaving clear `1.05m` central walk-aisle!)
      const chairX = deskX - sx * 0.52;
      const seat = createChamferedBoxGeometry(0.46, 0.075, 0.46, 0.02, 2);
      seat.translate(chairX, mainDeckY + 0.46, rz - 0.03);
      mainChairGeos.push(seat);

      const backrest = createChamferedBoxGeometry(0.085, 0.68, 0.44, 0.024, 2);
      backrest.rotateZ(sx * 0.08);
      backrest.translate(chairX - sx * 0.2, mainDeckY + 0.82, rz - 0.03);
      mainChairGeos.push(backrest);

      const headrestAccent = createChamferedBoxGeometry(0.095, 0.12, 0.24, 0.02, 1);
      headrestAccent.translate(chairX - sx * 0.22, mainDeckY + 1.08, rz - 0.03);
      mainLedGeos.push(headrestAccent);

      const chairPed = createChamferedCylinderGeometry(0.028, 0.036, 0.42, 10, 0.003);
      chairPed.translate(chairX, mainDeckY + 0.22, rz - 0.03);
      mainChromeGeos.push(chairPed);

      const starBase = createChamferedCylinderGeometry(0.24, 0.26, 0.03, 12, 0.005);
      starBase.translate(chairX, mainDeckY + 0.025, rz - 0.03);
      mainCarbonGeos.push(starBase);
    }
  }

  addMerged(mainDeckTier, lanScreenGeos, lanScreenMat, 'G2GLanMonitorScreens', false);

  // 5. Forward Glass-Bridge Pilothouse Helm Console + Triple MFD Display + Captain's Command Chair
  const helmZ = saloonFwdZ - 0.18;
  const helmConsole = createChamferedBoxGeometry(saloonHalfW * 1.56, 0.88, 0.64, 0.045, 2);
  helmConsole.translate(0, mainDeckY + 0.44, helmZ + 0.16);
  mainCarbonGeos.push(helmConsole);

  const mfdTex = createBridgeMfdTexture(accentLedHex);
  if (mfdTex) track(mfdTex);
  const mfdMat = track(
    new THREE.MeshStandardMaterial({
      color: mfdTex ? '#ffffff' : '#10b981',
      ...(mfdTex ? { map: mfdTex, emissiveMap: mfdTex } : {}),
      emissive: '#ffffff',
      emissiveIntensity: 0.9,
      roughness: 0.16,
    }),
  );
  const bridgeMfdBezel = createChamferedBoxGeometry(1.34, 0.36, 0.05, 0.01, 2);
  bridgeMfdBezel.rotateX(-0.36);
  bridgeMfdBezel.translate(0, mainDeckY + 1.04, helmZ + 0.18);
  mainCarbonGeos.push(bridgeMfdBezel);

  const bridgeScreenGeo = new THREE.PlaneGeometry(1.26, 0.3);
  bridgeScreenGeo.rotateX(-0.36 + Math.PI);
  // Orient facing aft (-Z) toward the captain's seat!
  const mfdPlane = new THREE.PlaneGeometry(1.26, 0.3);
  mfdPlane.rotateY(Math.PI);
  mfdPlane.rotateX(0.36);
  mfdPlane.translate(0, mainDeckY + 1.05, helmZ + 0.145);
  bridgeScreenGeo.dispose();
  const bridgeScreenMesh = new THREE.Mesh(track(mfdPlane), mfdMat);
  bridgeScreenMesh.name = 'PilothouseGlassBridgeMFDs';
  mainDeckTier.add(bridgeScreenMesh);

  // Stainless Destroyer Helm Wheel + Twin Pod-Drive Throttles
  const wheelRim = new THREE.TorusGeometry(0.21, 0.018, 10, 24);
  wheelRim.rotateX(0.45);
  wheelRim.translate(0, mainDeckY + 0.96, helmZ - 0.18);
  mainChromeGeos.push(wheelRim);

  for (const lx of [-0.04, 0.04]) {
    const throttle = createChamferedCylinderGeometry(0.012, 0.014, 0.18, 10, 0.002);
    throttle.rotateX(-0.38);
    throttle.translate(0.42 + lx, mainDeckY + 0.96, helmZ - 0.08);
    mainChromeGeos.push(throttle);
  }

  // Bolstered Captain's Command Helm Seat (`sit_bone` VRM anchor!)
  const helmSeatZ = helmZ - 0.66;
  const capSeat = createChamferedBoxGeometry(0.58, 0.11, 0.54, 0.03, 2);
  capSeat.translate(0, mainDeckY + 0.56, helmSeatZ);
  mainLeatherGeos.push(capSeat);
  const capBack = createChamferedBoxGeometry(0.56, 0.72, 0.12, 0.03, 2);
  capBack.rotateX(-0.1);
  capBack.translate(0, mainDeckY + 0.94, helmSeatZ - 0.23);
  mainLeatherGeos.push(capBack);
  const capPed = createChamferedCylinderGeometry(0.055, 0.07, 0.52, 14, 0.004);
  capPed.translate(0, mainDeckY + 0.27, helmSeatZ);
  mainChromeGeos.push(capPed);

  // 6. Foredeck Raised Teak Lounge, Illuminated Turquoise Jacuzzi Plunge Pool & 316-Stainless Guardrails
  const spaZ = lengthM * 0.31;
  const foreDeckAtSpa = hullSpec.sheerYAt(0.76) - 0.04;
  const spaW = Math.min(1.68, hullSpec.sheerHalfWAt(0.74) * 1.28);
  const spaL = 1.44;

  // Hollow 4-Wall Chamfered Jacuzzi Coaming Tub + Glowing Caustic Turquoise Water Surface
  const tubWallH = 0.34;
  for (const sz of [-1, 1]) {
    const endWall = createChamferedBoxGeometry(spaW, tubWallH, 0.16, 0.035, 2);
    endWall.translate(0, foreDeckAtSpa + tubWallH * 0.5, spaZ + sz * (spaL * 0.5 - 0.08));
    mainSuperGeos.push(endWall);
  }
  for (const sx of [-1, 1]) {
    const sideWall = createChamferedBoxGeometry(0.16, tubWallH, spaL - 0.28, 0.035, 2);
    sideWall.translate(sx * (spaW * 0.5 - 0.08), foreDeckAtSpa + tubWallH * 0.5, spaZ);
    mainSuperGeos.push(sideWall);
  }
  // Teak Spa Rim Cap & Forward Sunpad Cushions
  const sunpad = createChamferedBoxGeometry(spaW * 0.88, 0.12, 0.92, 0.04, 2);
  sunpad.translate(0, foreDeckAtSpa + 0.12, spaZ - spaL * 0.5 - 0.52);
  mainLeatherGeos.push(sunpad);

  const spaWaterGeo = track(createRoundedPlateGeometry(spaW - 0.28, spaL - 0.28, 0.04, 0.08, 0.008));
  spaWaterGeo.rotateX(-Math.PI * 0.5);
  spaWaterGeo.translate(0, foreDeckAtSpa + tubWallH - 0.07, spaZ);
  const spaWaterMesh = new THREE.Mesh(spaWaterGeo, spaWaterMat);
  spaWaterMesh.name = 'ForedeckJacuzziWater';
  mainDeckTier.add(spaWaterMesh);

  // Bow Anchor Pulpit Roller, Electric Windlass & Stainless Plow Anchor
  const bowZ = hullSpec.zBow - 0.18;
  const bowY = hullSpec.sheerYAt(0.98);
  const pulpit = createChamferedBoxGeometry(0.24, 0.08, 0.72, 0.02, 2);
  pulpit.translate(0, bowY + 0.02, bowZ + 0.2);
  mainChromeGeos.push(pulpit);

  const windlass = createChamferedCylinderGeometry(0.11, 0.13, 0.18, 16, 0.01);
  windlass.translate(0, bowY + 0.08, bowZ - 0.35);
  mainCarbonGeos.push(windlass);

  // Continuous Port & Starboard 316-Stainless Bow Guardrail Stanchions & Top Rail (`buildParallelTransportTube`)
  for (const sx of [-1, 1] as const) {
    const railPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const s = lerp(0.18, 0.985, i / 14);
      const rx = sx * Math.max(0.08, hullSpec.sheerHalfWAt(s) - 0.05);
      const ry = hullSpec.sheerYAt(s) + 0.72;
      const rz = hullSpec.zAt(s);
      railPts.push(new THREE.Vector3(rx, ry, rz));

      if (i % 2 === 0) {
        const stanchion = createChamferedCylinderGeometry(0.015, 0.018, 0.74, 8, 0.002);
        stanchion.translate(rx, ry - 0.37, rz);
        mainChromeGeos.push(stanchion);
      }
    }
    mainChromeGeos.push(buildParallelTransportTube(railPts, () => 0.02, 8, true));
  }

  addMerged(mainDeckTier, mainSuperGeos, superWhiteMat, 'MainDeckSuperstructure');
  addMerged(mainDeckTier, mainTeakGeos, teakMat, 'MainDeckTeakPlanking');
  addMerged(mainDeckTier, mainCarbonGeos, carbonMat, 'LanDesksTowersAndHelm');
  addMerged(mainDeckTier, mainChromeGeos, chromeMat, 'MainDeckStainlessHardware');
  addMerged(mainDeckTier, mainLeatherGeos, loungeLeatherMat, 'MainDeckLoungeUpholstery');
  addMerged(mainDeckTier, mainChairGeos, gamingChairMat, 'LanEsportsBucketChairs');
  addMerged(mainDeckTier, mainLedGeos, ledMat, 'LanAndSaloonRgbLeds', false);
  addMerged(mainDeckTier, mainGlassGeos, glassMat, 'SaloonPanoramicGlass', false);

  // ═══════════════════════════════════════════════════════════════════════════
  // TIER 2: WALKABLE FLYBRIDGE SKY-LOUNGE, G2G WING BADGES & VTOL DRONE PAD
  // ═══════════════════════════════════════════════════════════════════════════
  const flySuperGeos: THREE.BufferGeometry[] = [];
  const flyTeakGeos: THREE.BufferGeometry[] = [];
  const flyCarbonGeos: THREE.BufferGeometry[] = [];
  const flyChromeGeos: THREE.BufferGeometry[] = [];
  const flyLeatherGeos: THREE.BufferGeometry[] = [];
  const flyLedGeos: THREE.BufferGeometry[] = [];
  const flyGlassGeos: THREE.BufferGeometry[] = [];

  const flyAftZ = -lengthM * 0.35;
  const flyFwdZ = lengthM * 0.14;
  const flyWidth = saloonHalfW * 2.12;
  const flyHalfW = flyWidth * 0.5;

  // 1. Crowned Fiberglass Flybridge Deck Slab (with Port Aft Stairwell Cutout so VRM climbs cleanly through!)
  const stairWellHalfW = 0.38;
  const stairAftZ = flyAftZ - 0.15;
  const stairTopZ = flyAftZ + 1.55;

  const flySlabGeo = createCrownedYachtRoofGeometry(
    flyWidth,
    flyAftZ,
    flyFwdZ,
    0.16,
    0.05,
    0.03,
  );
  flySlabGeo.translate(0, flybridgeY, 0);
  flySuperGeos.push(flySlabGeo);

  const flyTeakDeck = createChamferedBoxGeometry(flyWidth - 0.24, 0.03, flyFwdZ - flyAftZ - 0.24, 0.006, 1);
  flyTeakDeck.translate(0, flybridgeY + 0.055, (flyAftZ + flyFwdZ) * 0.5);
  flyTeakGeos.push(flyTeakDeck);

  // 2. Exterior Port Teak-Tread Flybridge Staircase (Main Aft Deck 1.33m -> Flybridge 3.50m)
  const flyStairX = -(flyHalfW - stairWellHalfW - 0.08);
  const flyStairCount = 8;
  for (let i = 0; i < flyStairCount; i++) {
    const t = (i + 0.5) / flyStairCount;
    const sy = lerp(mainDeckY + 0.14, flybridgeY - 0.06, t);
    const sz = lerp(stairAftZ - 0.45, stairTopZ - 0.15, t);
    const tread = createChamferedBoxGeometry(0.62, 0.036, 0.24, 0.007, 1);
    tread.translate(flyStairX, sy, sz);
    flyTeakGeos.push(tread);
  }
  for (const sxOff of [-0.32, 0.32]) {
    const stringerPts = [
      new THREE.Vector3(flyStairX + sxOff, mainDeckY + 0.1, stairAftZ - 0.5),
      new THREE.Vector3(flyStairX + sxOff, flybridgeY + 0.02, stairTopZ - 0.1),
    ];
    flyCarbonGeos.push(buildParallelTransportTube(stringerPts, () => 0.028, 8, true));

    const handPts = [
      new THREE.Vector3(flyStairX + sxOff, mainDeckY + 0.88, stairAftZ - 0.5),
      new THREE.Vector3(flyStairX + sxOff, flybridgeY + 0.82, stairTopZ - 0.1),
    ];
    flyChromeGeos.push(buildParallelTransportTube(handPts, () => 0.018, 8, true));
  }

  // 3. Sculpted Port & Starboard Superstructure Fashion Wings + Illuminated "GAMING2GAMERS ∞" Nameplate Badges!
  const badgeTex = createG2GWingBadgeTexture(
    accentLedHex,
    isStealth ? '#0f131c' : '#121826',
  );
  if (badgeTex) track(badgeTex);
  const badgeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: badgeTex ? '#ffffff' : '#1e293b',
      ...(badgeTex ? { map: badgeTex, emissiveMap: badgeTex } : {}),
      emissive: '#ffffff',
      emissiveIntensity: 0.45 + ledGlow * 0.45,
      roughness: 0.22,
      metalness: 0.35,
      clearcoat: 0.85,
    }),
  );
  const badgeGeos: THREE.BufferGeometry[] = [];

  for (const sx of [-1, 1] as const) {
    const wingZ = saloonAftZ + 0.45;
    const wingBoard = createChamferedBoxGeometry(0.12, 0.58, 3.1, 0.025, 2);
    wingBoard.translate(sx * (flyHalfW + 0.02), flybridgeY + 0.22, wingZ);
    flySuperGeos.push(wingBoard);

    const badgePlane = new THREE.PlaneGeometry(2.55, 0.44);
    badgePlane.rotateY(sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
    badgePlane.translate(sx * (flyHalfW + 0.092), flybridgeY + 0.23, wingZ);
    badgeGeos.push(badgePlane);
  }
  addMerged(flybridgeTier, badgeGeos, badgeMat, 'Gaming2GamersWingNameplates', false);

  // 4. Sculpted Upper Flybridge Helm Console, Backward-Raked Windscreen, Teak Wet-Bar & Sky-Lounge Sun-Sofa
  const upperHelmZ = flyFwdZ - 0.68;
  const upperHelmBase = createChamferedBoxGeometry(1.12, 0.72, 0.52, 0.05, 2);
  upperHelmBase.translate(0.38, flybridgeY + 0.4, upperHelmZ);
  flySuperGeos.push(upperHelmBase);

  const upperHelmHood = createChamferedBoxGeometry(0.96, 0.22, 0.36, 0.03, 2);
  upperHelmHood.rotateX(-0.28);
  upperHelmHood.translate(0.38, flybridgeY + 0.82, upperHelmZ + 0.04);
  flyCarbonGeos.push(upperHelmHood);

  const upperWheel = new THREE.TorusGeometry(0.15, 0.015, 8, 18);
  upperWheel.rotateX(-0.45);
  upperWheel.translate(0.38, flybridgeY + 0.8, upperHelmZ - 0.24);
  flyChromeGeos.push(upperWheel);

  // Flush forward flybridge coaming lip + backward-raked Venturi windscreen
  const flyCoaming = createChamferedBoxGeometry(flyWidth - 0.12, 0.22, 0.18, 0.03, 2);
  flyCoaming.translate(0, flybridgeY + 0.15, flyFwdZ - 0.12);
  flySuperGeos.push(flyCoaming);

  const upperWindscreen = new THREE.BoxGeometry(flyWidth - 0.26, 0.4, 0.03);
  upperWindscreen.rotateX(-0.48);
  upperWindscreen.translate(0, flybridgeY + 0.41, flyFwdZ - 0.22);
  flyGlassGeos.push(upperWindscreen);

  // Starboard Sky-Lounge L-Sofa + Sculpted White/Teak Caster Wet-Bar
  const skySofa = createChamferedBoxGeometry(0.72, 0.44, 1.95, 0.06, 2);
  skySofa.translate(flyHalfW - 0.52, flybridgeY + 0.28, -0.45);
  flyLeatherGeos.push(skySofa);

  const skySofaBack = createChamferedBoxGeometry(0.2, 0.36, 1.92, 0.05, 2);
  skySofaBack.translate(flyHalfW - 0.26, flybridgeY + 0.62, -0.45);
  flyLeatherGeos.push(skySofaBack);

  const wetBarBase = createChamferedBoxGeometry(0.56, 0.72, 1.24, 0.045, 2);
  wetBarBase.translate(-flyHalfW + 0.5, flybridgeY + 0.4, 0.25);
  flySuperGeos.push(wetBarBase);

  const wetBarTop = createChamferedBoxGeometry(0.6, 0.045, 1.28, 0.012, 2);
  wetBarTop.translate(-flyHalfW + 0.5, flybridgeY + 0.78, 0.25);
  flyTeakGeos.push(wetBarTop);

  // 5. Aft "G2G ∞" VTOL Drone & Mini-Helipad Deck + Perimeter Deck Beacon LEDs + Safety Railings
  const padZ = flyAftZ + 1.25;
  const padRadius = Math.min(1.28, flyHalfW * 0.76);
  const padTex = createDroneHelipadTexture(accentLedHex);
  if (padTex) track(padTex);
  const padMat = track(
    new THREE.MeshStandardMaterial({
      color: padTex ? '#ffffff' : '#1e293b',
      ...(padTex ? { map: padTex } : {}),
      roughness: 0.55,
      metalness: 0.12,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const padDiscGeo = track(createChamferedCylinderGeometry(padRadius, padRadius + 0.03, 0.032, 32, 0.006));
  padDiscGeo.translate(0.18, flybridgeY + 0.088, padZ);
  const padMesh = new THREE.Mesh(padDiscGeo, padMat);
  padMesh.name = 'G2GVtolDroneHelipad';
  padMesh.receiveShadow = true;
  flybridgeTier.add(padMesh);

  for (let b = 0; b < 8; b++) {
    const ba = (b / 8) * Math.PI * 2;
    const beacon = createChamferedCylinderGeometry(0.035, 0.045, 0.028, 10, 0.004);
    beacon.translate(
      0.18 + Math.cos(ba) * (padRadius + 0.08),
      flybridgeY + 0.086,
      padZ + Math.sin(ba) * (padRadius + 0.08),
    );
    flyLedGeos.push(beacon);
  }

  // Perimeter Flybridge 316-Stainless Safety Railing around Aft Drone Deck
  const aftRailPts = [
    new THREE.Vector3(flyHalfW - 0.14, flybridgeY + 0.86, padZ + 1.1),
    new THREE.Vector3(flyHalfW - 0.14, flybridgeY + 0.86, flyAftZ + 0.14),
    new THREE.Vector3(-0.18, flybridgeY + 0.86, flyAftZ + 0.14),
  ];
  flyChromeGeos.push(buildParallelTransportTube(aftRailPts, () => 0.02, 8, true));
  for (const pt of aftRailPts) {
    const post = createChamferedCylinderGeometry(0.016, 0.018, 0.8, 8, 0.002);
    post.translate(pt.x, flybridgeY + 0.46, pt.z);
    flyChromeGeos.push(post);
  }

  // Archetype 2 (`Leviathan Expedition Explorer`) Exclusive: Hydraulic Davit Crane + Mini Research ROV Submersible!
  if (isExplorer) {
    const craneBaseX = flyHalfW - 0.36;
    const craneBaseZ = flyAftZ + 0.65;
    const craneCol = createChamferedCylinderGeometry(0.085, 0.11, 1.35, 14, 0.01);
    craneCol.translate(craneBaseX, flybridgeY + 0.72, craneBaseZ);
    flyCarbonGeos.push(craneCol);

    const craneBoom = createChamferedBoxGeometry(0.14, 0.16, 1.65, 0.02, 2);
    craneBoom.rotateX(0.32);
    craneBoom.rotateY(-0.42);
    craneBoom.translate(craneBaseX - 0.32, flybridgeY + 1.56, craneBaseZ + 0.48);
    flyCarbonGeos.push(craneBoom);

    // Compact Yellow Deep-Sea Research ROV Submersible Pod cradled on Drone Pad
    const rovGeos: THREE.BufferGeometry[] = [];
    const rovHull = createChamferedBoxGeometry(0.72, 0.46, 1.05, 0.12, 2);
    rovHull.translate(0.18, flybridgeY + 0.38, padZ);
    rovGeos.push(rovHull);
    for (const sx of [-1, 1]) {
      const floatPod = createChamferedCylinderGeometry(0.11, 0.11, 1.12, 14, 0.02);
      floatPod.rotateX(Math.PI * 0.5);
      floatPod.translate(0.18 + sx * 0.34, flybridgeY + 0.56, padZ);
      rovGeos.push(floatPod);
    }
    addMerged(flybridgeTier, rovGeos, rovYellowMat, 'ExplorerResearchROV');

    const rovDome = new THREE.SphereGeometry(0.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
    rovDome.rotateX(Math.PI * 0.5);
    rovDome.translate(0.18, flybridgeY + 0.38, padZ + 0.52);
    flyGlassGeos.push(rovDome);
  }

  addMerged(flybridgeTier, flySuperGeos, superWhiteMat, 'FlybridgeDeckStructure');
  addMerged(flybridgeTier, flyTeakGeos, teakMat, 'FlybridgeTeakAndStairs');
  addMerged(flybridgeTier, flyCarbonGeos, carbonMat, 'FlybridgeHelmAndBar');
  addMerged(flybridgeTier, flyChromeGeos, chromeMat, 'FlybridgeStainlessRails');
  addMerged(flybridgeTier, flyLeatherGeos, loungeLeatherMat, 'FlybridgeSkyLoungeSofa');
  addMerged(flybridgeTier, flyLedGeos, ledMat, 'FlybridgeHelipadBeacons', false);
  addMerged(flybridgeTier, flyGlassGeos, glassMat, 'FlybridgeWindscreen', false);

  // ═══════════════════════════════════════════════════════════════════════════
  // TIER 3: SWEPT CARBON RADAR ARCH, HARDTOP, SPINNING RADAR & STARLINK SATCOM
  // ═══════════════════════════════════════════════════════════════════════════
  const archCarbonGeos: THREE.BufferGeometry[] = [];
  const archSuperGeos: THREE.BufferGeometry[] = [];
  const archRadomeGeos: THREE.BufferGeometry[] = [];
  const archChromeGeos: THREE.BufferGeometry[] = [];
  const archLedGeos: THREE.BufferGeometry[] = [];

  const archZ = -0.35;
  const hardtopAftZ = -1.65;
  const hardtopFwdZ = flyFwdZ - 0.05;
  const hardtopW = flyWidth * 0.92;

  // 1. Swept Aerodynamic Roll-Bar Radar Arch Buttresses
  for (const sx of [-1, 1] as const) {
    const leg = createChamferedBoxGeometry(0.18, hardtopY - flybridgeY, 0.72, 0.035, 2);
    leg.rotateX(-0.24);
    leg.rotateZ(sx * 0.07);
    leg.translate(sx * (hardtopW * 0.5 - 0.08), (flybridgeY + hardtopY) * 0.5, archZ);
    archCarbonGeos.push(leg);

    // Forward slender stainless hardtop support strut
    const fwdStrut = createChamferedCylinderGeometry(0.028, 0.032, hardtopY - flybridgeY - 0.08, 12, 0.003);
    fwdStrut.rotateX(0.18);
    fwdStrut.translate(sx * (hardtopW * 0.45), (flybridgeY + hardtopY) * 0.5, hardtopFwdZ - 0.35);
    archChromeGeos.push(fwdStrut);
  }

  // 2. Crowned Aerodynamic Flybridge Hardtop Canopy + Recessed LED Cove Strip
  const hardtopGeo = createCrownedYachtRoofGeometry(
    hardtopW,
    hardtopAftZ,
    hardtopFwdZ,
    0.14,
    0.09,
    0.04,
  );
  hardtopGeo.translate(0, hardtopY, 0);
  archCarbonGeos.push(hardtopGeo);

  const hardtopLedTrim = createChamferedBoxGeometry(hardtopW * 0.76, 0.028, hardtopFwdZ - hardtopAftZ - 0.5, 0.006, 1);
  hardtopLedTrim.translate(0, hardtopY - 0.14, (hardtopAftZ + hardtopFwdZ) * 0.5);
  archLedGeos.push(hardtopLedTrim);

  // 3. Elevated Electronics Mast Pedestal + Twin Starlink/Ka-Band SATCOM Radomes + VHF Whips
  const mastBaseY = hardtopY + 0.08;
  const mastPed = createChamferedBoxGeometry(0.56, 0.52, 0.76, 0.04, 2);
  mastPed.rotateX(-0.22);
  mastPed.translate(0, mastBaseY + 0.22, archZ);
  archSuperGeos.push(mastPed);

  // Twin Ka-Band / Starlink Maritime SATCOM Domes (port & starboard outrigger pods!)
  for (const sx of [-1, 1] as const) {
    const podArm = createChamferedBoxGeometry(0.62, 0.07, 0.24, 0.015, 1);
    podArm.translate(sx * 0.58, mastBaseY + 0.18, archZ - 0.05);
    archCarbonGeos.push(podArm);

    const domePed = createChamferedCylinderGeometry(0.14, 0.18, 0.14, 16, 0.01);
    domePed.translate(sx * 0.78, mastBaseY + 0.26, archZ - 0.05);
    archSuperGeos.push(domePed);

    const radome = new THREE.SphereGeometry(0.26, 20, 16);
    radome.translate(sx * 0.78, mastBaseY + 0.48, archZ - 0.05);
    archRadomeGeos.push(radome);

    // Tall tapered VHF / AIS Whip Antenna
    const whip = createChamferedCylinderGeometry(0.006, 0.016, 1.45, 8, 0.001);
    whip.rotateX(-0.12);
    whip.translate(sx * 1.12, mastBaseY + 0.78, archZ - 0.12);
    archChromeGeos.push(whip);
  }

  // Twin Chrome Marine Air Horns
  for (const hx of [-0.18, 0.18]) {
    const horn = createChamferedCylinderGeometry(0.045, 0.018, 0.42, 12, 0.003);
    horn.rotateX(Math.PI * 0.5);
    horn.translate(hx, mastBaseY + 0.12, hardtopFwdZ - 0.24);
    archChromeGeos.push(horn);
  }

  // COLREG Port Red & Starboard Green Navigation Light Pods
  const portNavMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  );
  const stbdNavMat = track(
    new THREE.MeshStandardMaterial({
      color: '#22c55e',
      emissive: '#22c55e',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  );
  const portNav = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.06, 0.07, 0.16, 0.015, 1)),
    portNavMat,
  );
  portNav.position.set(-hardtopW * 0.5 - 0.02, hardtopY - 0.02, archZ + 0.12);
  radarArchTier.add(portNav);

  const stbdNav = new THREE.Mesh(
    track(createChamferedBoxGeometry(0.06, 0.07, 0.16, 0.015, 1)),
    stbdNavMat,
  );
  stbdNav.position.set(hardtopW * 0.5 + 0.02, hardtopY - 0.02, archZ + 0.12);
  radarArchTier.add(stbdNav);

  // 4. Live-Spinning Open-Array X-Band Marine Radar Scanner
  const radarScannerPivot = new THREE.Group();
  radarScannerPivot.name = 'OpenArrayRadarScanner';
  radarScannerPivot.position.set(0, mastBaseY + 0.56, archZ + 0.06);

  const radarGeos: THREE.BufferGeometry[] = [];
  const gearbox = createChamferedCylinderGeometry(0.11, 0.13, 0.16, 16, 0.012);
  radarGeos.push(gearbox);
  const arrayBar = createChamferedBoxGeometry(1.48, 0.11, 0.16, 0.022, 2);
  arrayBar.translate(0, 0.11, 0);
  radarGeos.push(arrayBar);
  addMerged(radarScannerPivot, radarGeos, radomeMat, 'RadarArrayWing');
  radarArchTier.add(radarScannerPivot);

  addMerged(radarArchTier, archCarbonGeos, carbonMat, 'RadarArchAndHardtop');
  addMerged(radarArchTier, archSuperGeos, superWhiteMat, 'RadarMastPedestal');
  addMerged(radarArchTier, archRadomeGeos, radomeMat, 'StarlinkSatcomRadomes');
  addMerged(radarArchTier, archChromeGeos, chromeMat, 'ArchStrutsHornsAndAntennas');
  addMerged(radarArchTier, archLedGeos, ledMat, 'HardtopCoveLeds', false);

  // ═══════════════════════════════════════════════════════════════════════════
  // GROUNDING, WALKABLE ZONES, VRM ANCHORS & PART SOCKETS
  // ═══════════════════════════════════════════════════════════════════════════
  groundGroupToZero(root, true);
  root.updateMatrixWorld(true);

  const rigBaseY = yachtRig.position.y;
  const r4 = (v: number): number => Number(v.toFixed(4));

  // Helper converting `yachtRig`-local coordinates to grounded `root`-local coordinates
  const toRootPos = (lx: number, ly: number, lz: number): THREE.Vector3 => {
    const v = new THREE.Vector3(lx, ly, lz);
    yachtRig.localToWorld(v);
    root.worldToLocal(v);
    return v;
  };

  const swimOrigin = toRootPos(0, swimPlatformY + 0.03, swimZMid);
  const mainOrigin = toRootPos(0, mainDeckY + 0.036, 0);
  const foreOrigin = toRootPos(0, foreDeckAtSpa, spaZ);
  const flyOrigin = toRootPos(0, flybridgeY + 0.07, 0);
  const ceilOrigin = toRootPos(0, saloonCeilY - 0.08, 0);

  const zOff = mainOrigin.z; // exact centering Z shift applied by groundGroupToZero

  // Multi-Elevation VRM Walk-In & Staircase Zones (Swim Platform -> LAN Saloon -> Foredeck Spa -> Flybridge!)
  const walkableZones: WalkableZone[] = [
    {
      id: 'swim_platform',
      label: 'Beach-Club Teak Swim Platform',
      minX: r4(-swimWidth * 0.44),
      maxX: r4(swimWidth * 0.44),
      minZ: r4(swimAftZ + zOff + 0.08),
      maxZ: r4(swimFwdZ + zOff),
      floorY: r4(swimOrigin.y),
      priority: 1,
    },
    {
      id: 'aft_boarding_stairs_stbd',
      label: 'Starboard Transom Boarding Stairs',
      minX: r4(beamM * 0.18),
      maxX: r4(beamM * 0.45),
      minZ: r4(swimFwdZ - 0.14 + zOff),
      maxZ: r4(hullSpec.zTransom + 0.72 + zOff),
      floorY: r4((swimOrigin.y + mainOrigin.y) * 0.5),
      floorYAtMinZ: r4(swimOrigin.y),
      floorYAtMaxZ: r4(mainOrigin.y),
      priority: 4,
    },
    {
      id: 'aft_boarding_stairs_port',
      label: 'Port Transom Boarding Stairs',
      minX: r4(-beamM * 0.45),
      maxX: r4(-beamM * 0.18),
      minZ: r4(swimFwdZ - 0.14 + zOff),
      maxZ: r4(hullSpec.zTransom + 0.72 + zOff),
      floorY: r4((swimOrigin.y + mainOrigin.y) * 0.5),
      floorYAtMinZ: r4(swimOrigin.y),
      floorYAtMaxZ: r4(mainOrigin.y),
      priority: 4,
    },
    {
      id: 'main_aft_deck',
      label: 'Main Aft Al-Fresco Deck',
      minX: r4(-saloonHalfW),
      maxX: r4(saloonHalfW),
      minZ: r4(hullSpec.zTransom + 0.65 + zOff),
      maxZ: r4(saloonAftZ + 0.08 + zOff),
      floorY: r4(mainOrigin.y),
      priority: 2,
      // Spawn VRM on the Main Aft Deck facing forward (+Z) straight into the glowing 6-Rig LAN Saloon!
      spawnPoint: [0, r4(mainOrigin.y), r4(saloonAftZ - 0.65 + zOff)],
      spawnYawRad: 0,
    },
    {
      id: 'g2g_lan_saloon_interior',
      label: 'Gaming2Gamers 6-Rig LAN Sanctuary & Pilothouse',
      minX: r4(-(saloonHalfW - 0.35)),
      maxX: r4(saloonHalfW - 0.35),
      minZ: r4(saloonAftZ + zOff),
      maxZ: r4(helmZ - 0.35 + zOff),
      floorY: r4(mainOrigin.y),
      ceilingY: r4(ceilOrigin.y),
      priority: 3,
      isInterior: true,
    },
    {
      id: 'side_walkways_and_foredeck',
      label: 'Walk-Around Teak Decks & Jacuzzi Foredeck',
      minX: r4(-halfBeam * 0.85),
      maxX: r4(halfBeam * 0.85),
      minZ: r4(saloonAftZ + zOff),
      maxZ: r4(hullSpec.zBow - 0.55 + zOff),
      floorY: r4(foreOrigin.y),
      priority: 1,
    },
    {
      id: 'flybridge_stairs',
      label: 'Port Teak Flybridge Staircase',
      minX: r4(flyStairX - 0.34),
      maxX: r4(flyStairX + 0.34),
      minZ: r4(stairAftZ - 0.5 + zOff),
      maxZ: r4(stairTopZ + zOff),
      floorY: r4((mainOrigin.y + flyOrigin.y) * 0.5),
      floorYAtMinZ: r4(mainOrigin.y),
      floorYAtMaxZ: r4(flyOrigin.y),
      priority: 5,
    },
    {
      id: 'flybridge_sky_deck',
      label: 'Flybridge Sky-Lounge & G2G ∞ VTOL Drone Pad',
      minX: r4(-(flyHalfW - 0.2)),
      maxX: r4(flyHalfW - 0.2),
      minZ: r4(flyAftZ + 0.15 + zOff),
      maxZ: r4(flyFwdZ - 0.25 + zOff),
      floorY: r4(flyOrigin.y),
      priority: 4,
    },
  ];
  root.userData.walkableZones = walkableZones;

  // Grounded VRM Humanoid Anchors (Captain's Helm, Port #1 LAN Battle-Station, Aft Lounge, Flybridge)
  const capSeatPos = toRootPos(0, mainDeckY + 0.62, helmSeatZ);
  const lanChair1Pos = toRootPos(-(saloonHalfW - 0.88), mainDeckY + 0.5, rigStationsZ[1] - 0.03);
  const aftSofaPos = toRootPos(0, mainDeckY + 0.46, aftLoungeZ - 0.48);
  const flySofaPos = toRootPos(flyHalfW - 0.54, flybridgeY + 0.5, -0.45);

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'anchor_yacht_helm_captain',
      role: 'sit_bone',
      occupant: 'driver',
      position: [r4(capSeatPos.x), r4(capSeatPos.y), r4(capSeatPos.z)],
      rotationEuler: [0, 0, 0],
      label: 'Glass-Bridge Captain Command Chair',
    },
    {
      id: 'anchor_yacht_lan_rig_1',
      role: 'passenger_sit_bone',
      occupant: 'passenger_1',
      position: [r4(lanChair1Pos.x), r4(lanChair1Pos.y), r4(lanChair1Pos.z)],
      rotationEuler: [0, -Math.PI * 0.5, 0],
      label: 'G2G LAN Battle-Station #2 Chair',
    },
    {
      id: 'anchor_yacht_aft_lounge',
      role: 'passenger_sit_bone',
      occupant: 'passenger_2',
      position: [r4(aftSofaPos.x), r4(aftSofaPos.y), r4(aftSofaPos.z)],
      rotationEuler: [0, 0, 0],
      label: 'Aft Al-Fresco Cocktail Lounge',
    },
    {
      id: 'anchor_yacht_flybridge_sky',
      role: 'passenger_sit_bone',
      occupant: 'passenger_3',
      position: [r4(flySofaPos.x), r4(flySofaPos.y), r4(flySofaPos.z)],
      rotationEuler: [0, -Math.PI * 0.5, 0],
      label: 'Flybridge Sky-Lounge Sofa',
    },
    {
      id: 'anchor_yacht_saloon_entry',
      role: 'interact_point',
      position: [0, r4(mainOrigin.y), r4(saloonAftZ + 0.25 + zOff)],
      rotationEuler: [0, 0, 0],
      label: 'Walk Inside G2G LAN Sanctuary Saloon',
    },
  ];

  // Grounded Mechanical Part-to-Part Sockets (Rod Holders + Stern Transom Safety Mount!)
  const stbdHolderRoot = toRootPos(rodHolderX, rodHolderY, rodHolderZ);
  const portHolderRoot = toRootPos(-rodHolderX, rodHolderY, rodHolderZ);
  const safetyRailRoot = toRootPos(0, safetyRailY - 0.14, safetyRailZ - 0.04);

  const partSockets: PartSocket[] = [
    {
      id: 'yacht_rod_holder_stbd',
      socketId: 'boat_rod_holder',
      role: 'receptacle',
      label: 'Starboard Gunwale Trolling Rod Holder',
      protocol: 'Stainless 30° Gunwale Rod Holder Tube',
      position: [r4(stbdHolderRoot.x), r4(stbdHolderRoot.y), r4(stbdHolderRoot.z)],
      axis: [r4(stbdHolderDir.x), r4(stbdHolderDir.y), r4(stbdHolderDir.z)],
      rotationEuler: [0, 0, 0],
      connectsToId: 'fish_rod_pole_v1',
      interfaceSpec: { boreDiameterM: 0.046, clearanceM: 0.004 },
    },
    {
      id: 'yacht_rod_holder_port',
      socketId: 'boat_rod_holder',
      role: 'receptacle',
      label: 'Port Gunwale Trolling Rod Holder',
      protocol: 'Stainless 30° Gunwale Rod Holder Tube',
      position: [r4(portHolderRoot.x), r4(portHolderRoot.y), r4(portHolderRoot.z)],
      axis: [r4(portHolderDir.x), r4(portHolderDir.y), r4(portHolderDir.z)],
      rotationEuler: [0, 0, 0],
      connectsToId: 'fish_rod_pole_v1',
      interfaceSpec: { boreDiameterM: 0.046, clearanceM: 0.004 },
    },
    {
      id: 'yacht_safety_rail_mount',
      socketId: 'boat_safety_locker',
      role: 'receptacle',
      label: 'Stern Transom Rail Quick-Release Safety Mount',
      protocol: 'USCG Quick-Release Cockpit Rail Safety Mount',
      position: [r4(safetyRailRoot.x), r4(safetyRailRoot.y), r4(safetyRailRoot.z)],
      axis: [0, 0, -1],
      rotationEuler: [0, Math.PI, 0],
      connectsToId: 'safety_life_vest_v1',
      interfaceSpec: { clearanceM: 0.004 },
    },
  ];

  return {
    root,
    vrmAnchors,
    partSockets,
    needsContinuousLoop: radarSpin || oceanMotion,
    update: (_dt, elapsed, explodeM) => {
      // Multi-tier architectural exploded view (0.00m .. 0.45m) lifting all 4 superyacht decks apart cleanly
      const ex = clamp(explodeM, 0, 0.45);
      mainDeckTier.position.y = ex * 3.8;
      flybridgeTier.position.y = ex * 8.4;
      radarArchTier.position.y = ex * 12.6;

      // Zero-at-rest (`elapsed = 0` -> 0.00mm) gentle ocean swell & gyro-stabilized pitch/roll
      if (oceanMotion) {
        yachtRig.position.y = rigBaseY + Math.sin(elapsed * 0.95) * 0.022;
        yachtRig.rotation.z = Math.sin(elapsed * 0.68) * 0.012;
        yachtRig.rotation.x = Math.sin(elapsed * 0.52) * 0.008;
      } else {
        yachtRig.position.y = rigBaseY;
        yachtRig.rotation.set(0, 0, 0);
      }

      if (radarSpin) {
        radarScannerPivot.rotation.y = elapsed * 2.6;
      }
      if (oceanMotion) {
        propPivots.forEach((p, idx) => {
          // Counter-rotating twin marine screws!
          p.rotation.z = elapsed * 9.5 * (idx === 0 ? 1 : -1);
        });
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
