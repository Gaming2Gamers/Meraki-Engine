import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildBishopTubeGeometry } from '../../utils/geometryMath';
import { VrmAnchor } from '../../types/recipe';
import {
  buildTableVrmAnchors,
  solveDiningLeafPose,
  solveFoldingTablePose,
  solveNestingSpreadPose,
  solveStandingDeskPose,
  solveUmbrellaCanopyPose,
  TableArticulationKind,
} from './tableKinematics';
import { createTableSurfaceTextures, TableSurfacePattern } from './tableTextures';

export type TableArchetypeId =
  | 'coffee_modern'
  | 'coffee_glass'
  | 'side_end'
  | 'console_entry'
  | 'nesting_duo'
  | 'dining_farmhouse'
  | 'dining_round'
  | 'pub_bistro'
  | 'kitchen_island'
  | 'desk_standing'
  | 'conference'
  | 'workbench'
  | 'picnic_park'
  | 'patio_umbrella'
  | 'cafe_terrace'
  | 'folding_banquet';

export interface TableBuildSpec {
  archetype: TableArchetypeId;
  seed: number;
  topPattern: TableSurfacePattern;
  topHex: string;
  topSecondaryHex: string;
  frameHex: string;
  metalHex: string;
  accentHex: string;
  sizeScale: number;
  topThicknessScale: number;
  action01: number; // articulation parameter (height / umbrella / leaf / spread / fold)
  glassTop?: boolean;
}

export interface TableBuildOutput {
  root: THREE.Group;
  baseFrameTier: THREE.Group;
  tabletopTier: THREE.Group;
  hardwareDetailTier: THREE.Group;
  vrmAnchors: VrmAnchor[];
  articulation: TableArticulationKind;
  topHeightM: number;
  widthM: number;
  depthM: number;
  seatCount: number;
  disposables: Array<{ dispose: () => void }>;
}

function normalizeGeo(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  if (!g.getAttribute('uv')) {
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = pos.getX(i) * 1.1 + 0.5;
      uv[i * 2 + 1] = pos.getZ(i) * 1.1 + pos.getY(i) * 0.5;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

function mergeSafe(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  const cleaned = geos.map(normalizeGeo);
  const merged = mergeGeometries(cleaned, false);
  cleaned.forEach((g) => g.dispose());
  geos.forEach((g) => g.dispose());
  return merged;
}

function boxGeo(w: number, h: number, d: number, cx = 0, cy = 0, cz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(Math.max(0.004, w), Math.max(0.004, h), Math.max(0.004, d), 2, 2, 2);
  g.translate(cx, cy, cz);
  return g;
}

/**
 * Positive-determinant planar beveled slab extruded along +Y with optional rounded corners
 * and optional true CW center aperture hole (e.g., umbrella pole hole!).
 */
function buildBeveledTabletopGeo(options: {
  width: number;
  depth: number;
  thickness: number;
  cornerRadius: number;
  bevelSize?: number;
  centerHoleRadius?: number;
  boatTaper?: number; // 0..0.35 for boat-shaped conference tables
  cy?: number;
  cx?: number;
  cz?: number;
}): THREE.BufferGeometry {
  const hw = options.width * 0.5;
  const hd = options.depth * 0.5;
  const bev = Math.min(options.bevelSize ?? Math.min(0.006, options.thickness * 0.22), options.thickness * 0.38);
  const r = Math.min(options.cornerRadius, hw * 0.48, hd * 0.48);
  const depthCore = Math.max(0.004, options.thickness - bev * 2);

  const shape = new THREE.Shape();
  if (options.boatTaper && options.boatTaper > 0.01) {
    const endHd = hd * (1 - options.boatTaper);
    shape.moveTo(-hw + r, -endHd);
    shape.quadraticCurveTo(0, -hd * 1.05, hw - r, -endHd);
    shape.quadraticCurveTo(hw, -endHd, hw, -endHd + r);
    shape.lineTo(hw, endHd - r);
    shape.quadraticCurveTo(hw, endHd, hw - r, endHd);
    shape.quadraticCurveTo(0, hd * 1.05, -hw + r, endHd);
    shape.quadraticCurveTo(-hw, endHd, -hw, endHd - r);
    shape.lineTo(-hw, -endHd + r);
    shape.quadraticCurveTo(-hw, -endHd, -hw + r, -endHd);
  } else {
    shape.moveTo(-hw + r, -hd);
    shape.lineTo(hw - r, -hd);
    shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
    shape.lineTo(hw, hd - r);
    shape.quadraticCurveTo(hw, hd, hw - r, hd);
    shape.lineTo(-hw + r, hd);
    shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
    shape.lineTo(-hw, -hd + r);
    shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  }

  // Cut true CW circular aperture hole if requested (e.g. patio umbrella pole!)
  if (options.centerHoleRadius && options.centerHoleRadius > 0.005) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, options.centerHoleRadius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depthCore,
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: 2,
    curveSegments: 16,
  });

  // Planar footprint law (det = +1): rotateX(-PI/2) puts extruded depth along +Y
  geo.rotateX(-Math.PI / 2);
  geo.translate(options.cx ?? 0, (options.cy ?? 0) - depthCore * 0.5, options.cz ?? 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Positive-determinant circular beveled tabletop with optional true center hole.
 */
function buildCircularTabletopGeo(options: {
  radius: number;
  thickness: number;
  bevelSize?: number;
  centerHoleRadius?: number;
  cy: number;
  cx?: number;
  cz?: number;
}): THREE.BufferGeometry {
  const bev = Math.min(options.bevelSize ?? Math.min(0.006, options.thickness * 0.24), options.thickness * 0.36);
  const depthCore = Math.max(0.004, options.thickness - bev * 2);

  const shape = new THREE.Shape();
  shape.absarc(0, 0, Math.max(0.02, options.radius - bev), 0, Math.PI * 2, false);
  if (options.centerHoleRadius && options.centerHoleRadius > 0.005) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, options.centerHoleRadius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depthCore,
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: 2,
    curveSegments: 32,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(options.cx ?? 0, options.cy - depthCore * 0.5, options.cz ?? 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Tapered splayed hardwood or steel leg with optional brushed brass foot ferrule grounded at y = 0.
 */
function addTableLeg(
  frameParts: THREE.BufferGeometry[],
  metalParts: THREE.BufferGeometry[],
  topX: number,
  topY: number,
  topZ: number,
  botX: number,
  botZ: number,
  topR: number,
  botR: number,
  withFerrule = false,
): void {
  const pTop = new THREE.Vector3(topX, topY, topZ);
  const pBot = new THREE.Vector3(botX, 0.001, botZ);
  if (withFerrule) {
    const split = pTop.clone().lerp(pBot, 0.84);
    frameParts.push(
      buildBishopTubeGeometry(new THREE.CatmullRomCurve3([pTop, split]), 8, 10, (u) =>
        THREE.MathUtils.lerp(topR, THREE.MathUtils.lerp(topR, botR, 0.84), u),
      ),
    );
    metalParts.push(
      buildBishopTubeGeometry(new THREE.CatmullRomCurve3([split, pBot]), 4, 10, (u) =>
        THREE.MathUtils.lerp(THREE.MathUtils.lerp(topR, botR, 0.84) * 1.03, botR, u),
      ),
    );
  } else {
    frameParts.push(
      buildBishopTubeGeometry(new THREE.CatmullRomCurve3([pTop, pBot]), 10, 10, (u) => THREE.MathUtils.lerp(topR, botR, u)),
    );
  }
}

/**
 * Master Procedural Tables & Surfaces Builder covering ALL 16 indoor, outdoor, coffee,
 * dining, work, patio, and folding table archetypes.
 */
export function buildProceduralTable(spec: TableBuildSpec): TableBuildOutput {
  const disposables: Array<{ dispose: () => void }> = [];
  const S = THREE.MathUtils.clamp(spec.sizeScale, 0.72, 1.35);
  const T = THREE.MathUtils.clamp(spec.topThicknessScale, 0.65, 1.45);
  const seed = spec.seed;

  const isStone =
    spec.topPattern === 'carrara_marble' ||
    spec.topPattern === 'travertine_stone' ||
    spec.topPattern === 'terrazzo_concrete';

  const topTex = createTableSurfaceTextures({
    pattern: spec.topPattern,
    primaryHex: spec.topHex,
    secondaryHex: spec.topSecondaryHex,
    seed,
    repeatU: 2,
    repeatV: 2,
    disposables,
  });

  const frameTex = createTableSurfaceTextures({
    pattern: 'walnut_slab',
    primaryHex: spec.frameHex,
    secondaryHex: new THREE.Color(spec.frameHex).multiplyScalar(0.65).getStyle(),
    seed: seed + 307,
    repeatU: 2,
    repeatV: 2,
    disposables,
  });

  const canopyTex = createTableSurfaceTextures({
    pattern: 'umbrella_canvas',
    primaryHex: spec.accentHex,
    secondaryHex: new THREE.Color(spec.accentHex).lerp(new THREE.Color('#ffffff'), 0.35).getStyle(),
    seed: seed + 613,
    repeatU: 3,
    repeatV: 2,
    disposables,
  });

  const topMat = spec.glassTop
    ? new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(spec.topHex),
        roughness: 0.06,
        metalness: 0.02,
        transmission: 0.84,
        thickness: 0.025,
        ior: 1.52,
        transparent: true,
        opacity: 0.92,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: topTex.albedoMap,
        normalMap: topTex.normalMap,
        normalScale: new THREE.Vector2(isStone ? 0.38 : 0.6, isStone ? 0.38 : 0.6),
        roughnessMap: topTex.roughnessMap,
        roughness: spec.topPattern === 'carrara_marble' ? 0.22 : isStone ? 0.56 : 0.42,
        metalness: 0.0,
        clearcoat: spec.topPattern === 'carrara_marble' ? 0.65 : isStone ? 0.14 : 0.28,
        clearcoatRoughness: spec.topPattern === 'carrara_marble' ? 0.14 : 0.32,
      });

  const frameMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: frameTex.albedoMap,
    normalMap: frameTex.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.46,
    metalness: 0.0,
    clearcoat: 0.22,
    clearcoatRoughness: 0.34,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.metalHex),
    roughness: 0.26,
    metalness: 0.88,
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1f242d'),
    roughness: 0.44,
    metalness: 0.52,
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: canopyTex.albedoMap,
    normalMap: canopyTex.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.78,
    metalness: 0.0,
    sheen: 0.35,
    sheenRoughness: 0.72,
    side: THREE.DoubleSide,
  });

  disposables.push(topMat, frameMat, metalMat, darkSteelMat, accentMat);

  const root = new THREE.Group();
  root.name = `table_${spec.archetype}_root`;
  const baseFrameTier = new THREE.Group();
  baseFrameTier.name = 'table_base_frame_tier';
  const tabletopTier = new THREE.Group();
  tabletopTier.name = 'table_top_tier';
  const hardwareDetailTier = new THREE.Group();
  hardwareDetailTier.name = 'table_hardware_detail_tier';

  const topParts: THREE.BufferGeometry[] = [];
  const frameParts: THREE.BufferGeometry[] = [];
  const metalParts: THREE.BufferGeometry[] = [];
  const darkParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];

  let articulation: TableArticulationKind = 'static';
  let topHeightM = 0.75 * S;
  let widthM = 1.2 * S;
  let depthM = 0.7 * S;
  let seatCount = 0;
  let vrmAnchors: VrmAnchor[] = [];

  // =========================================================================
  // 1. MID-CENTURY MODERN COFFEE TABLE (`coffee_modern`)
  // =========================================================================
  if (spec.archetype === 'coffee_modern') {
    const W = 1.24 * S;
    const D = 0.64 * S;
    const H = 0.43 * S;
    const thick = 0.036 * S * T;
    topHeightM = H;
    widthM = W;
    depthM = D;

    topParts.push(
      buildBeveledTabletopGeo({
        width: W,
        depth: D,
        thickness: thick,
        cornerRadius: 0.07 * S,
        cy: H - thick * 0.5,
      }),
    );

    // Sculpted under-apron rails
    const apronY = H - thick - 0.028 * S;
    frameParts.push(
      boxGeo(W * 0.82, 0.044 * S, 0.026 * S, 0, apronY, D * 0.36),
      boxGeo(W * 0.82, 0.044 * S, 0.026 * S, 0, apronY, -D * 0.36),
      boxGeo(0.026 * S, 0.044 * S, D * 0.72, -W * 0.41, apronY, 0),
      boxGeo(0.026 * S, 0.044 * S, D * 0.72, W * 0.41, apronY, 0),
    );

    // 4 Splayed tapered mid-century legs with brushed brass foot ferrules
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addTableLeg(
          frameParts,
          metalParts,
          sx * W * 0.40,
          H - thick,
          sz * D * 0.35,
          sx * W * 0.45,
          sz * D * 0.41,
          0.022 * S,
          0.013 * S,
          true,
        );
      }
    }

    // Slatted lower magazine shelf + side support stretchers
    const shelfY = 0.16 * S;
    frameParts.push(
      boxGeo(W * 0.86, 0.022 * S, 0.024 * S, 0, shelfY, D * 0.37),
      boxGeo(W * 0.86, 0.022 * S, 0.024 * S, 0, shelfY, -D * 0.37),
    );
    for (let i = 0; i < 9; i++) {
      const lx = THREE.MathUtils.lerp(-W * 0.38, W * 0.38, i / 8);
      frameParts.push(boxGeo(0.042 * S, 0.014 * S, D * 0.70, lx, shelfY + 0.008 * S, 0));
    }

    vrmAnchors = buildTableVrmAnchors({ topY: H, halfW: W * 0.5, halfD: D * 0.5 });
  }

  // =========================================================================
  // 2. SCULPTURAL GLASS COFFEE TABLE (`coffee_glass`)
  // =========================================================================
  else if (spec.archetype === 'coffee_glass') {
    const W = 1.28 * S;
    const D = 0.84 * S;
    const H = 0.41 * S;
    const thick = 0.022 * S * T;
    topHeightM = H;
    widthM = W;
    depthM = D;

    // Thick beveled organic rounded glass tabletop
    topParts.push(
      buildBeveledTabletopGeo({
        width: W,
        depth: D,
        thickness: thick,
        cornerRadius: 0.30 * S,
        bevelSize: 0.005 * S,
        cy: H - thick * 0.5,
      }),
    );

    // Iconic interlocking Noguchi-inspired sculptural twin curved hardwood base ribs!
    const buildBoomerangRib = (mirror: number, rotY: number) => {
      const ribPts = [
        new THREE.Vector3(-0.44 * S * mirror, 0.022 * S, 0.14 * S),
        new THREE.Vector3(-0.18 * S * mirror, 0.03 * S, 0.04 * S),
        new THREE.Vector3(0.0, H * 0.48, 0.0),
        new THREE.Vector3(0.24 * S * mirror, H - thick - 0.028 * S, -0.10 * S),
        new THREE.Vector3(0.42 * S * mirror, H - thick - 0.022 * S, -0.18 * S),
      ];
      const rib = buildBishopTubeGeometry(new THREE.CatmullRomCurve3(ribPts), 22, 10, (u) =>
        (0.026 + 0.014 * Math.sin(u * Math.PI)) * S,
      );
      rib.rotateY(rotY);
      frameParts.push(rib);

      // Rear lower balancing strut curving down to floor
      const footPts = [
        new THREE.Vector3(0.0, H * 0.48, 0.0),
        new THREE.Vector3(0.22 * S * mirror, H * 0.22, -0.12 * S),
        new THREE.Vector3(0.36 * S * mirror, 0.022 * S, -0.22 * S),
      ];
      const foot = buildBishopTubeGeometry(new THREE.CatmullRomCurve3(footPts), 14, 10, (u) =>
        THREE.MathUtils.lerp(0.032 * S, 0.020 * S, u),
      );
      foot.rotateY(rotY);
      frameParts.push(foot);
    };
    buildBoomerangRib(1, 0.28);
    buildBoomerangRib(-1, -0.28);

    // Center brass pivot dowel pin + 4 rubber glass support pucks
    const pin = new THREE.CylinderGeometry(0.014 * S, 0.014 * S, 0.09 * S, 12);
    pin.rotateX(Math.PI / 2);
    pin.translate(0, H * 0.48, 0);
    metalParts.push(pin);

    for (const [px, pz] of [
      [-0.36 * S, 0.16 * S],
      [0.36 * S, 0.16 * S],
      [-0.34 * S, -0.18 * S],
      [0.34 * S, -0.18 * S],
    ]) {
      const puck = new THREE.CylinderGeometry(0.018 * S, 0.018 * S, 0.012 * S, 12);
      puck.translate(px, H - thick - 0.006 * S, pz);
      metalParts.push(puck);
    }

    vrmAnchors = buildTableVrmAnchors({ topY: H, halfW: W * 0.5, halfD: D * 0.5 });
  }

  // =========================================================================
  // 3. BEDSIDE / END TABLE WITH DRAWER (`side_end`)
  // =========================================================================
  else if (spec.archetype === 'side_end') {
    const W = 0.54 * S;
    const D = 0.46 * S;
    const H = 0.58 * S;
    const thick = 0.028 * S * T;
    topHeightM = H;
    widthM = W;
    depthM = D;

    topParts.push(
      buildBeveledTabletopGeo({
        width: W,
        depth: D,
        thickness: thick,
        cornerRadius: 0.035 * S,
        cy: H - thick * 0.5,
      }),
    );

    // Drawer cabinet carcass box cleanly tucked under tabletop
    const cabH = 0.155 * S;
    const cabCy = H - thick - cabH * 0.5;
    frameParts.push(
      boxGeo(W * 0.90, cabH, D * 0.86, 0, cabCy, -0.005 * S),
      // Recessed sculpted drawer front face
      boxGeo(W * 0.82, cabH * 0.78, 0.022 * S, 0, cabCy, D * 0.43),
    );
    // Brushed brass round drawer knob + rosette backplate
    const stem = new THREE.CylinderGeometry(0.007 * S, 0.009 * S, 0.022 * S, 10);
    stem.rotateX(Math.PI / 2);
    stem.translate(0, cabCy, D * 0.44 + 0.012 * S);
    const knob = new THREE.SphereGeometry(0.016 * S, 12, 10);
    knob.scale(1, 1, 0.65);
    knob.translate(0, cabCy, D * 0.44 + 0.024 * S);
    metalParts.push(stem, knob);

    // 4 Tapered brass-tipped legs + lower gallery shelf
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addTableLeg(
          frameParts,
          metalParts,
          sx * W * 0.41,
          H - thick - cabH + 0.02 * S,
          sz * D * 0.38,
          sx * W * 0.44,
          sz * D * 0.41,
          0.020 * S,
          0.013 * S,
          true,
        );
      }
    }
    frameParts.push(boxGeo(W * 0.84, 0.022 * S, D * 0.76, 0, 0.15 * S, 0));

    vrmAnchors = buildTableVrmAnchors({ topY: H, halfW: W * 0.5, halfD: D * 0.5 });
  }

  // =========================================================================
  // 4. ENTRYWAY CONSOLE TABLE (`console_entry`)
  // =========================================================================
  else if (spec.archetype === 'console_entry') {
    const W = 1.42 * S;
    const D = 0.38 * S;
    const H = 0.78 * S;
    const thick = 0.032 * S * T;
    topHeightM = H;
    widthM = W;
    depthM = D;

    topParts.push(
      buildBeveledTabletopGeo({
        width: W,
        depth: D,
        thickness: thick,
        cornerRadius: 0.03 * S,
        cy: H - thick * 0.5,
      }),
    );

    const apronH = 0.13 * S;
    const apronCy = H - thick - apronH * 0.5;
    frameParts.push(boxGeo(W * 0.92, apronH, D * 0.86, 0, apronCy, 0));

    // Twin flush entryway drawers with brushed brass bar pulls
    for (const sx of [-1, 1]) {
      const dx = sx * W * 0.22;
      frameParts.push(boxGeo(W * 0.41, apronH * 0.76, 0.018 * S, dx, apronCy, D * 0.435));
      // Brass drawer handle bar
      metalParts.push(
        boxGeo(0.11 * S, 0.010 * S, 0.010 * S, dx, apronCy, D * 0.462),
        boxGeo(0.010 * S, 0.010 * S, 0.022 * S, dx - 0.045 * S, apronCy, D * 0.450),
        boxGeo(0.010 * S, 0.010 * S, 0.022 * S, dx + 0.045 * S, apronCy, D * 0.450),
      );
    }

    // 4 Slender tapered legs + lower display stretcher shelf
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addTableLeg(
          frameParts,
          metalParts,
          sx * W * 0.44,
          H - thick - apronH + 0.02 * S,
          sz * D * 0.38,
          sx * W * 0.45,
          sz * D * 0.41,
          0.021 * S,
          0.013 * S,
          true,
        );
      }
    }
    frameParts.push(boxGeo(W * 0.89, 0.022 * S, D * 0.76, 0, 0.18 * S, 0));

    vrmAnchors = buildTableVrmAnchors({ topY: H, halfW: W * 0.5, halfD: D * 0.5 });
  }

  // =========================================================================
  // 5. NESTING COFFEE TABLE DUO (`nesting_duo`)
  // =========================================================================
  else if (spec.archetype === 'nesting_duo') {
    articulation = 'nesting_spread';
    const pose = solveNestingSpreadPose(spec.action01);
    const bigR = 0.42 * S;
    const bigH = 0.46 * S;
    const smallR = 0.31 * S;
    const smallH = 0.37 * S;
    const thick = 0.026 * S * T;
    topHeightM = bigH;
    widthM = (bigR + smallR + pose.subOffsetX * S) * 1.15;
    depthM = (bigR * 2 + pose.subOffsetZ * S) * 0.95;

    // Helper to build a clean 3-leg circular nesting table
    const addRoundNest = (cx: number, cz: number, r: number, h: number, rotOffset: number, useAccentTop: boolean) => {
      const topGeo = buildCircularTabletopGeo({ radius: r, thickness: thick, cy: h - thick * 0.5, cx, cz });
      if (useAccentTop) frameParts.push(topGeo);
      else topParts.push(topGeo);

      // Sleek welded steel rim ring underneath
      const ring = new THREE.TorusGeometry(r * 0.78, 0.009 * S, 8, 28);
      ring.rotateX(Math.PI / 2);
      ring.translate(cx, h - thick - 0.012 * S, cz);
      metalParts.push(ring);

      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + rotOffset;
        const tx = cx + Math.cos(a) * r * 0.76;
        const tz = cz + Math.sin(a) * r * 0.76;
        const bx = cx + Math.cos(a) * r * 0.86;
        const bz = cz + Math.sin(a) * r * 0.86;
        const legC = new THREE.CatmullRomCurve3([new THREE.Vector3(tx, h - thick - 0.01 * S, tz), new THREE.Vector3(bx, 0.002, bz)]);
        metalParts.push(buildBishopTubeGeometry(legC, 8, 8, () => 0.011 * S));
        const glide = new THREE.CylinderGeometry(0.013 * S, 0.014 * S, 0.008 * S, 10);
        glide.translate(bx, 0.004 * S, bz);
        darkParts.push(glide);
      }
    };

    // Main tall table centered left-back + smaller companion table sliding smoothly out!
    const mainX = -pose.subOffsetX * 0.32 * S;
    const mainZ = -pose.subOffsetZ * 0.30 * S;
    addRoundNest(mainX, mainZ, bigR, bigH, 0.4, false);
    addRoundNest(mainX + pose.subOffsetX * S, mainZ + pose.subOffsetZ * S, smallR, smallH, 1.45 + pose.subRotYRad, true);

    vrmAnchors = buildTableVrmAnchors({ topY: bigH, halfW: bigR, halfD: bigR });
  }

  // =========================================================================
  // 6. EXPANDABLE FARMHOUSE DINING TABLE (`dining_farmhouse`)
  // =========================================================================
  else if (spec.archetype === 'dining_farmhouse') {
    articulation = 'extend_leaf';
    const pose = solveDiningLeafPose(spec.action01);
    const baseW = 1.72 * S;
    const extraW = pose.extraWidthM * S;
    const W = baseW + extraW;
    const D = 0.96 * S;
    const H = 0.76 * S;
    const thick = 0.044 * S * T;
    topHeightM = H;
    widthM = W;
    depthM = D;

    // Split left & right planked tabletop halves sliding outward as extension leaf rises!
    const halfW = baseW * 0.5;
    const shiftX = extraW * 0.5;
    topParts.push(
      buildBeveledTabletopGeo({
        width: halfW - 0.004 * S,
        depth: D,
        thickness: thick,
        cornerRadius: 0.022 * S,
        cx: -halfW * 0.5 - shiftX,
        cy: H - thick * 0.5,
      }),
      buildBeveledTabletopGeo({
        width: halfW - 0.004 * S,
        depth: D,
        thickness: thick,
        cornerRadius: 0.022 * S,
        cx: halfW * 0.5 + shiftX,
        cy: H - thick * 0.5,
      }),
    );

    // Center butterfly extension leaf rising cleanly flush into the gap!
    if (pose.leafVisible) {
      topParts.push(
        buildBeveledTabletopGeo({
          width: Math.max(0.04 * S, extraW - 0.004 * S),
          depth: D,
          thickness: thick * 0.98,
          cornerRadius: 0.012 * S,
          cx: 0,
          cy: H - thick * 0.5 + pose.leafRiseM * S,
        }),
      );
      // Exposed precision steel slide tracks inside open bay
      for (const sz of [-0.28 * S, 0.28 * S]) {
        metalParts.push(boxGeo(W * 0.72, 0.028 * S, 0.024 * S, 0, H - thick - 0.024 * S, sz));
      }
    }

    // Mortised farmhouse apron rails + 4 heavy chamfered tapered legs + lower H-stretcher
    const apronY = H - thick - 0.045 * S;
    frameParts.push(
      boxGeo(W * 0.86, 0.082 * S, 0.032 * S, 0, apronY, D * 0.40),
      boxGeo(W * 0.86, 0.082 * S, 0.032 * S, 0, apronY, -D * 0.40),
      boxGeo(0.032 * S, 0.082 * S, D * 0.80, -W * 0.43, apronY, 0),
      boxGeo(0.032 * S, 0.082 * S, D * 0.80, W * 0.43, apronY, 0),
    );
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addTableLeg(
          frameParts,
          metalParts,
          sx * W * 0.43,
          H - thick,
          sz * D * 0.40,
          sx * W * 0.445,
          sz * D * 0.42,
          0.038 * S,
          0.025 * S,
          false,
        );
      }
    }

    vrmAnchors = buildTableVrmAnchors({ topY: H, halfW: W * 0.5, halfD: D * 0.5 });
  }

  // =========================================================================
  // 7. ROUND FLUTED PEDESTAL DINING TABLE (`dining_round`)
  // =========================================================================
  else if (spec.archetype === 'dining_round') {
    const R = 0.66 * S;
    const H = 0.76 * S;
    const thick = 0.038 * S * T;
    topHeightM = H;
    widthM = R * 2;
    depthM = R * 2;

    topParts.push(buildCircularTabletopGeo({ radius: R, thickness: thick, cy: H - thick * 0.5 }));

    // Architectural circular weighted floor plinth + sub-top mounting spider
    const plinth = new THREE.CylinderGeometry(0.28 * S, 0.31 * S, 0.045 * S, 32);
    plinth.translate(0, 0.0225 * S, 0);
    frameParts.push(plinth);
    const subTop = new THREE.CylinderGeometry(0.32 * S, 0.22 * S, 0.045 * S, 24);
    subTop.translate(0, H - thick - 0.0225 * S, 0);
    frameParts.push(subTop);

    // Central core cylinder wrapped in 18 sculpted vertical architectural wooden flutes!
    const colH = H - thick - 0.08 * S;
    const core = new THREE.CylinderGeometry(0.165 * S, 0.195 * S, colH, 24);
    core.translate(0, 0.04 * S + colH * 0.5, 0);
    frameParts.push(core);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const flute = new THREE.CylinderGeometry(0.022 * S, 0.026 * S, colH, 8);
      flute.translate(Math.cos(a) * 0.178 * S, 0.04 * S + colH * 0.5, Math.sin(a) * 0.178 * S);
      frameParts.push(flute);
    }
    // Brushed brass decorative base collar band
    const collar = new THREE.TorusGeometry(0.29 * S, 0.008 * S, 8, 32);
    collar.rotateX(Math.PI / 2);
    collar.translate(0, 0.044 * S, 0);
    metalParts.push(collar);

    vrmAnchors = buildTableVrmAnchors({ topY: H, halfW: R, halfD: R });
  }

  // =========================================================================
  // 8. HIGH-TOP PUB / BISTRO BAR TABLE (`pub_bistro`)
  // =========================================================================
  else if (spec.archetype === 'pub_bistro') {
    const R = 0.42 * S;
    const H = 1.05 * S;
    const thick = 0.036 * S * T;
    topHeightM = H;
    widthM = R * 2;
    depthM = R * 2;

    topParts.push(buildCircularTabletopGeo({ radius: R, thickness: thick, cy: H - thick * 0.5 }));
    // Spun-metal protective table edge banding
    const rim = new THREE.TorusGeometry(R - 0.003 * S, 0.011 * S, 8, 36);
    rim.rotateX(Math.PI / 2);
    rim.translate(0, H - thick * 0.5, 0);
    metalParts.push(rim);

    // Weighted cast-iron stepped circular pub base + tall column
    const basePts = [
      new THREE.Vector2(0.004, 0.0),
      new THREE.Vector2(0.28 * S, 0.0),
      new THREE.Vector2(0.28 * S, 0.024 * S),
      new THREE.Vector2(0.18 * S, 0.055 * S),
      new THREE.Vector2(0.062 * S, 0.10 * S),
      new THREE.Vector2(0.044 * S, H - thick - 0.03 * S),
      new THREE.Vector2(0.004, H - thick - 0.03 * S),
    ];
    darkParts.push(new THREE.LatheGeometry(basePts, 28));

    // Under-top mounting flange
    const flange = new THREE.CylinderGeometry(0.18 * S, 0.08 * S, 0.03 * S, 18);
    flange.translate(0, H - thick - 0.015 * S, 0);
    darkParts.push(flange);

    // 360° Brushed-brass pub footrest ring + 4 radial spokes
    const footY = 0.30 * S;
    const footRing = new THREE.TorusGeometry(0.25 * S, 0.013 * S, 10, 32);
    footRing.rotateX(Math.PI / 2);
    footRing.translate(0, footY, 0);
    metalParts.push(footRing);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      metalParts.push(
        buildBishopTubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, footY, 0),
            new THREE.Vector3(Math.cos(a) * 0.25 * S, footY, Math.sin(a) * 0.25 * S),
          ]),
          4,
          6,
          () => 0.010 * S,
        ),
      );
    }

    vrmAnchors = buildTableVrmAnchors({ topY: H, halfW: R, halfD: R });
  }

  // =========================================================================
  // 9. BUTCHER-BLOCK KITCHEN ISLAND (`kitchen_island`)
  // =========================================================================
  else if (spec.archetype === 'kitchen_island') {
    const W = 1.44 * S;
    const D = 0.80 * S;
    const H = 0.91 * S;
    const thick = 0.068 * S * T;
    topHeightM = H;
    widthM = W;
    depthM = D;

    // Thick end-grain butcher block top with breakfast overhang on +Z side
    topParts.push(
      buildBeveledTabletopGeo({
        width: W,
        depth: D,
        thickness: thick,
        cornerRadius: 0.018 * S,
        cy: H - thick * 0.5,
      }),
    );

    // Heavy painted/timber kitchen island chassis legs & upper drawer apron (recessed on +Z for bar stools!)
    const baseD = D * 0.72;
    const baseZ = -D * 0.08;
    const legSpanX = W * 0.43;
    const legSpanZ = baseD * 0.44;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        frameParts.push(boxGeo(0.068 * S, H - thick, 0.068 * S, sx * legSpanX, (H - thick) * 0.5, baseZ + sz * legSpanZ));
      }
    }

    // Twin upper utility drawers + brushed stainless pulls
    const drawerH = 0.16 * S;
    const drawerY = H - thick - drawerH * 0.5;
    frameParts.push(boxGeo(W * 0.86, drawerH, baseD * 0.88, 0, drawerY, baseZ));
    for (const sx of [-1, 1]) {
      const dx = sx * W * 0.20;
      frameParts.push(boxGeo(W * 0.38, drawerH * 0.76, 0.018 * S, dx, drawerY, baseZ - baseD * 0.45));
      metalParts.push(boxGeo(0.14 * S, 0.012 * S, 0.012 * S, dx, drawerY, baseZ - baseD * 0.48));
    }

    // Two lower slatted cookware shelves
    for (const sy of [0.18 * S, 0.48 * S]) {
      frameParts.push(
        boxGeo(W * 0.88, 0.026 * S, 0.032 * S, 0, sy, baseZ + legSpanZ),
        boxGeo(W * 0.88, 0.026 * S, 0.032 * S, 0, sy, baseZ - legSpanZ),
      );
      for (let i = 0; i < 8; i++) {
        const sx = THREE.MathUtils.lerp(-W * 0.38, W * 0.38, i / 7);
        frameParts.push(boxGeo(0.068 * S, 0.018 * S, baseD * 0.82, sx, sy + 0.012 * S, baseZ));
      }
    }

    // Side stainless-steel chef towel rail on right end
    const railX = W * 0.48 + 0.045 * S;
    metalParts.push(
      buildBishopTubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(W * 0.44, drawerY, baseZ - baseD * 0.34),
          new THREE.Vector3(railX, drawerY, baseZ - baseD * 0.34),
          new THREE.Vector3(railX, drawerY, baseZ + baseD * 0.34),
          new THREE.Vector3(W * 0.44, drawerY, baseZ + baseD * 0.34),
        ]),
        14,
        8,
        () => 0.010 * S,
      ),
    );

    vrmAnchors = buildTableVrmAnchors({ topY: H, halfW: W * 0.5, halfD: D * 0.5 });
  }

  // =========================================================================
  // 10. ELECTRIC STANDING OFFICE DESK (`desk_standing`)
  // =========================================================================
  else if (spec.archetype === 'desk_standing') {
    articulation = 'standing_desk';
    const pose = solveStandingDeskPose(spec.action01);
    const W = 1.56 * S;
    const D = 0.76 * S;
    const H = pose.deskHeightM * S;
    const thick = 0.032 * S * T;
    topHeightM = H;
    widthM = W;
    depthM = D;

    // Chamfered executive desktop with twin cable pass-through grommets
    topParts.push(
      buildBeveledTabletopGeo({
        width: W,
        depth: D,
        thickness: thick,
        cornerRadius: 0.025 * S,
        cy: H - thick * 0.5,
      }),
    );
    for (const sx of [-1, 1]) {
      const grom = new THREE.CylinderGeometry(0.032 * S, 0.032 * S, thick + 0.005 * S, 18);
      grom.translate(sx * W * 0.36, H - thick * 0.5 + 0.001 * S, -D * 0.35);
      metalParts.push(grom);
    }

    // Dual-motor telescoping steel T-legs + wide leveling feet + crossbar beam + under-desk cable tray
    const legX = W * 0.41;
    const lowerColH = 0.54 * S;
    const upperColH = Math.max(0.18 * S, H - thick - lowerColH + 0.08 * S);

    for (const sx of [-1, 1]) {
      // Heavy powder-coated floor foot ski + leveling glides
      darkParts.push(boxGeo(0.075 * S, 0.026 * S, D * 0.86, sx * legX, 0.019 * S, 0));
      for (const sz of [-1, 1]) {
        const glide = new THREE.CylinderGeometry(0.022 * S, 0.024 * S, 0.010 * S, 12);
        glide.translate(sx * legX, 0.005 * S, sz * D * 0.38);
        metalParts.push(glide);
      }
      // Outer fixed column
      darkParts.push(boxGeo(0.072 * S, lowerColH, 0.072 * S, sx * legX, 0.026 * S + lowerColH * 0.5, -0.02 * S));
      // Inner telescoping chrome/anodized lifting column
      metalParts.push(
        boxGeo(0.056 * S, upperColH, 0.056 * S, sx * legX, H - thick - 0.03 * S - upperColH * 0.5, -0.02 * S),
      );
      // Top desktop wing mounting bracket
      darkParts.push(boxGeo(0.068 * S, 0.032 * S, D * 0.72, sx * legX, H - thick - 0.016 * S, 0));
    }

    // Twin steel motor crossbar + rear cable management tray
    darkParts.push(
      boxGeo(legX * 2, 0.044 * S, 0.065 * S, 0, H - thick - 0.028 * S, -0.02 * S),
      boxGeo(W * 0.62, 0.065 * S, 0.11 * S, 0, H - thick - 0.075 * S, -D * 0.34),
      // Front-right digital OLED sit/stand memory handset controller
      boxGeo(0.115 * S, 0.024 * S, 0.055 * S, W * 0.34, H - thick - 0.012 * S, D * 0.46),
    );
    accentParts.push(boxGeo(0.042 * S, 0.010 * S, 0.004 * S, W * 0.32, H - thick - 0.012 * S, D * 0.49));

    vrmAnchors = buildTableVrmAnchors({ topY: H, halfW: W * 0.5, halfD: D * 0.5 });
  }

  // =========================================================================
  // 11. EXECUTIVE CONFERENCE TABLE (`conference`)
  // =========================================================================
  else if (spec.archetype === 'conference') {
    const W = 2.80 * S;
    const D = 1.24 * S;
    const H = 0.76 * S;
    const thick = 0.048 * S * T;
    topHeightM = H;
    widthM = W;
    depthM = D;

    // Bookmatched boat-shaped executive boardroom slab + recessed chamfered under-apron
    topParts.push(
      buildBeveledTabletopGeo({
        width: W,
        depth: D,
        thickness: thick,
        cornerRadius: 0.10 * S,
        boatTaper: 0.18,
        cy: H - thick * 0.5,
      }),
    );
    darkParts.push(boxGeo(W * 0.84, 0.036 * S, D * 0.64, 0, H - thick - 0.018 * S, 0));

    // Twin flush anodized-aluminum boardroom Power/USB/HDMI media troughs with split brushed flip-doors
    for (const bx of [-0.52 * S, 0.52 * S]) {
      metalParts.push(boxGeo(0.46 * S, 0.008 * S, 0.16 * S, bx, H + 0.002 * S, 0));
      darkParts.push(
        boxGeo(0.42 * S, 0.010 * S, 0.056 * S, bx, H + 0.003 * S, -0.033 * S),
        boxGeo(0.42 * S, 0.010 * S, 0.056 * S, bx, H + 0.003 * S, 0.033 * S),
      );
      // Fine central brush-seal cable slot seam
      metalParts.push(boxGeo(0.42 * S, 0.009 * S, 0.008 * S, bx, H + 0.0035 * S, 0));
    }

    // Twin architectural mitered V-pedestal boardroom bases (strictly below H - thick, grounded at y = 0!)
    const pedX = W * 0.31;
    const baseH = 0.042 * S;
    const colTopY = H - thick - 0.025 * S;
    const colH = colTopY - baseH;
    for (const sx of [-1, 1]) {
      const px = sx * pedX;
      // Weighted beveled brushed-steel floor plinth slab resting flush on y = 0
      metalParts.push(
        buildBeveledTabletopGeo({
          width: 0.34 * S,
          depth: D * 0.72,
          thickness: baseH,
          cornerRadius: 0.035 * S,
          cy: baseH * 0.5,
          cx: px,
        }),
      );
      // Sculpted architectural twin-wing timber/slate pedestal blades with central vertical cable chase
      for (const sz of [-1, 1]) {
        const blade = boxGeo(0.11 * S, colH, 0.19 * S, 0, 0, 0);
        blade.rotateX(sz * 0.14);
        blade.translate(px, baseH + colH * 0.5, sz * 0.19 * S);
        frameParts.push(blade);

        // Brushed steel outer architectural edge trim fin along each pedestal blade
        const trim = boxGeo(0.024 * S, colH * 0.96, 0.032 * S, 0, 0, 0);
        trim.rotateX(sz * 0.14);
        trim.translate(px, baseH + colH * 0.5, sz * 0.285 * S);
        metalParts.push(trim);
      }
      // Concealed dark central vertical cable management column between the twin blades
      darkParts.push(boxGeo(0.13 * S, colH, 0.22 * S, px, baseH + colH * 0.5, 0));
      // Upper steel mounting saddle plate bolted cleanly under tabletop
      metalParts.push(boxGeo(0.26 * S, 0.024 * S, D * 0.62, px, colTopY, 0));
    }

    // Full-length recessed structural steel modesty / cable raceway beam spanning between pedestals
    darkParts.push(boxGeo(pedX * 2, 0.088 * S, 0.15 * S, 0, H - thick - 0.075 * S, 0));
    metalParts.push(boxGeo(pedX * 1.92, 0.018 * S, 0.165 * S, 0, H - thick - 0.122 * S, 0));

    vrmAnchors = buildTableVrmAnchors({ topY: H, halfW: W * 0.5, halfD: D * 0.5 });
  }

  // =========================================================================
  // 12. HEAVY SHOP WORKBENCH WITH VISE (`workbench`)
  // =========================================================================
  else if (spec.archetype === 'workbench') {
    const W = 1.62 * S;
    const D = 0.72 * S;
    const H = 0.88 * S;
    const thick = 0.056 * S * T;
    topHeightM = H;
    widthM = W;
    depthM = D;

    // Thick laminated hardwood workbench top + rear tool stop rail
    topParts.push(
      buildBeveledTabletopGeo({
        width: W,
        depth: D,
        thickness: thick,
        cornerRadius: 0.012 * S,
        cy: H - thick * 0.5,
      }),
      boxGeo(W, 0.075 * S, 0.026 * S, 0, H + 0.036 * S, -D * 0.5 + 0.013 * S),
    );

    // Heavy bolted square-tube industrial steel frame legs + cross stringers + lower plywood shelf
    const lx = W * 0.44;
    const lz = D * 0.41;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        darkParts.push(boxGeo(0.058 * S, H - thick, 0.058 * S, sx * lx, (H - thick) * 0.5, sz * lz));
        // Heavy foot plate
        metalParts.push(boxGeo(0.085 * S, 0.012 * S, 0.085 * S, sx * lx, 0.006 * S, sz * lz));
      }
      // Side stringers
      darkParts.push(
        boxGeo(0.044 * S, 0.068 * S, lz * 2, sx * lx, H - thick - 0.034 * S, 0),
        boxGeo(0.044 * S, 0.048 * S, lz * 2, sx * lx, 0.22 * S, 0),
      );
    }
    darkParts.push(
      boxGeo(lx * 2, 0.068 * S, 0.044 * S, 0, H - thick - 0.034 * S, lz),
      boxGeo(lx * 2, 0.068 * S, 0.044 * S, 0, H - thick - 0.034 * S, -lz),
      boxGeo(lx * 2, 0.048 * S, 0.044 * S, 0, 0.22 * S, -lz),
    );
    // Lower heavy tool deck shelf
    frameParts.push(boxGeo(W * 0.86, 0.028 * S, D * 0.78, 0, 0.245 * S, 0));

    // Front-left cast-iron woodworker bench vise with twin steel guide rods & T-bar handle!
    const viseX = -W * 0.34;
    const viseY = H - thick - 0.042 * S;
    const viseZ = D * 0.5 + 0.055 * S;
    accentParts.push(boxGeo(0.24 * S, 0.095 * S, 0.032 * S, viseX, viseY, viseZ));
    for (const ox of [-0.075 * S, 0.075 * S]) {
      const rod = new THREE.CylinderGeometry(0.009 * S, 0.009 * S, 0.14 * S, 10);
      rod.rotateX(Math.PI / 2);
      rod.translate(viseX + ox, viseY, D * 0.5 + 0.01 * S);
      metalParts.push(rod);
    }
    const screw = new THREE.CylinderGeometry(0.014 * S, 0.014 * S, 0.16 * S, 12);
    screw.rotateX(Math.PI / 2);
    screw.translate(viseX, viseY, viseZ + 0.02 * S);
    const tBar = new THREE.CylinderGeometry(0.008 * S, 0.008 * S, 0.22 * S, 10);
    tBar.rotateZ(Math.PI * 0.38);
    tBar.translate(viseX, viseY, viseZ + 0.072 * S);
    metalParts.push(screw, tBar);

    vrmAnchors = buildTableVrmAnchors({ topY: H, halfW: W * 0.5, halfD: D * 0.5 });
  }

  // =========================================================================
  // 13. OUTDOOR PARK PICNIC TABLE WITH INTEGRATED BENCHES (`picnic_park`)
  // =========================================================================
  else if (spec.archetype === 'picnic_park') {
    seatCount = 4;
    const W = 1.84 * S;
    const topD = 0.78 * S;
    const totalD = 1.54 * S;
    const H = 0.76 * S;
    const benchH = 0.45 * S;
    const plankT = 0.040 * S * T;
    topHeightM = H;
    widthM = W;
    depthM = totalD;

    // 5 Individual spaced outdoor timber tabletop planks
    const plankCount = 5;
    const plankD = (topD - 0.014 * S * (plankCount - 1)) / plankCount;
    for (let i = 0; i < plankCount; i++) {
      const pz = -topD * 0.5 + plankD * 0.5 + i * (plankD + 0.014 * S);
      topParts.push(boxGeo(W, plankT, plankD, 0, H - plankT * 0.5, pz));
    }

    // Integrated twin outer park benches (2 planks per side)
    const benchZ = 0.62 * S;
    for (const sz of [-1, 1]) {
      for (const offset of [-0.072 * S, 0.072 * S]) {
        topParts.push(boxGeo(W, plankT, 0.132 * S, 0, benchH - plankT * 0.5, sz * benchZ + offset));
      }
    }

    // Classic bolted heavy timber A-frame trestle legs + horizontal bench outriggers + diagonal braces!
    for (const sx of [-1, 1]) {
      const ax = sx * W * 0.34;
      // Horizontal bench support outrigger spanning all the way across both benches
      frameParts.push(
        boxGeo(0.055 * S, 0.095 * S, totalD * 0.94, ax, benchH - plankT - 0.048 * S, 0),
        // Upper tabletop cleat batten
        boxGeo(0.055 * S, 0.075 * S, topD * 0.94, ax, H - plankT - 0.038 * S, 0),
      );
      // Angled A-frame legs from tabletop cleats straight down to y = 0
      for (const sz of [-1, 1]) {
        const legCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(ax, H - plankT - 0.03 * S, sz * topD * 0.34),
          new THREE.Vector3(ax, 0.012 * S, sz * 0.52 * S),
        ]);
        frameParts.push(buildBishopTubeGeometry(legCurve, 10, 6, () => 0.038 * S));
        // Galvanized carriage bolt heads at bench & top junctions
        const bolt1 = new THREE.CylinderGeometry(0.012 * S, 0.012 * S, 0.08 * S, 8);
        bolt1.rotateZ(Math.PI / 2);
        bolt1.translate(ax, benchH - plankT - 0.048 * S, sz * 0.42 * S);
        metalParts.push(bolt1);
      }
      // Diagonal center stability knee brace
      const brace = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ax, benchH - plankT - 0.048 * S, 0),
        new THREE.Vector3(0, H - plankT - 0.035 * S, 0),
      ]);
      frameParts.push(buildBishopTubeGeometry(brace, 8, 6, () => 0.024 * S));
    }

    vrmAnchors = buildTableVrmAnchors({
      topY: H,
      halfW: W * 0.5,
      halfD: totalD * 0.5,
      benchSeats: [
        { x: -0.44 * S, y: benchH + 0.01 * S, z: benchZ, faceNegZ: true },
        { x: 0.44 * S, y: benchH + 0.01 * S, z: benchZ, faceNegZ: true },
        { x: -0.44 * S, y: benchH + 0.01 * S, z: -benchZ, faceNegZ: false },
        { x: 0.44 * S, y: benchH + 0.01 * S, z: -benchZ, faceNegZ: false },
      ],
    });
  }

  // =========================================================================
  // 14. OUTDOOR PATIO UMBRELLA DINING TABLE (`patio_umbrella`)
  // =========================================================================
  else if (spec.archetype === 'patio_umbrella') {
    articulation = 'patio_umbrella';
    const pose = solveUmbrellaCanopyPose(spec.action01);
    const R = 0.62 * S;
    const H = 0.74 * S;
    const thick = 0.036 * S * T;
    topHeightM = H;
    widthM = R * 2;
    depthM = R * 2;

    // Circular outdoor teak tabletop with TRUE CW center aperture hole for umbrella mast!
    const holeR = 0.032 * S;
    topParts.push(
      buildCircularTabletopGeo({
        radius: R,
        thickness: thick,
        centerHoleRadius: holeR,
        cy: H - thick * 0.5,
      }),
    );
    // Brass umbrella hole grommet collar
    const collar = new THREE.TorusGeometry(holeR + 0.004 * S, 0.007 * S, 8, 20);
    collar.rotateX(Math.PI / 2);
    collar.translate(0, H + 0.002 * S, 0);
    metalParts.push(collar);

    // 4 Sweeping curved outdoor powder-coated aluminum legs + circular lower stabilizer ring
    const ringY = 0.24 * S;
    const stabRing = new THREE.TorusGeometry(R * 0.56, 0.012 * S, 8, 28);
    stabRing.rotateX(Math.PI / 2);
    stabRing.translate(0, ringY, 0);
    darkParts.push(stabRing);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const legC = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * R * 0.72, H - thick, Math.sin(a) * R * 0.72),
        new THREE.Vector3(Math.cos(a) * R * 0.62, ringY, Math.sin(a) * R * 0.62),
        new THREE.Vector3(Math.cos(a) * R * 0.80, 0.004, Math.sin(a) * R * 0.80),
      ]);
      darkParts.push(buildBishopTubeGeometry(legC, 12, 8, () => 0.018 * S));
    }

    // Weighted cast-iron umbrella stand base + central market umbrella mast rising to 2.28m
    const standBase = new THREE.CylinderGeometry(0.20 * S, 0.23 * S, 0.055 * S, 24);
    standBase.translate(0, 0.0275 * S, 0);
    darkParts.push(standBase);
    const poleH = 2.24 * S;
    const pole = new THREE.CylinderGeometry(0.022 * S, 0.022 * S, poleH, 16);
    pole.translate(0, poleH * 0.5 + 0.02 * S, 0);
    frameParts.push(pole);

    // Hand-crank housing mounted on pole at comfortable reach height
    darkParts.push(boxGeo(0.055 * S, 0.095 * S, 0.055 * S, 0.02 * S, H + 0.34 * S, 0));
    metalParts.push(
      buildBishopTubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.045 * S, H + 0.34 * S, 0),
          new THREE.Vector3(0.11 * S, H + 0.34 * S, 0),
          new THREE.Vector3(0.11 * S, H + 0.27 * S, 0),
          new THREE.Vector3(0.16 * S, H + 0.27 * S, 0),
        ]),
        8,
        6,
        () => 0.006 * S,
      ),
    );

    // Articulated 8-panel octagonal market umbrella canopy + interior wooden stretcher ribs + top finial!
    const canopyApexY = poleH + 0.02 * S;
    const canopyR = 1.18 * S * pose.canopyRadiusScale;
    const canopyDrop = Math.sin(pose.ribSpreadAngleRad) * 1.18 * S;
    const canopyRimY = canopyApexY - Math.max(0.24 * S, canopyDrop);
    const runnerY = canopyRimY - 0.26 * S + pose.runnerLiftM * 0.35 * S;

    const canopyCone = new THREE.ConeGeometry(canopyR, Math.max(0.18 * S, canopyApexY - canopyRimY), 8, 2, true);
    canopyCone.translate(0, (canopyApexY + canopyRimY) * 0.5, 0);
    accentParts.push(canopyCone);

    // Decorative scalloped valance skirt around rim when open
    if (pose.open01 > 0.25) {
      const valanceH = 0.095 * S * pose.open01;
      const valance = new THREE.CylinderGeometry(canopyR, canopyR * 1.01, valanceH, 8, 1, true);
      valance.translate(0, canopyRimY - valanceH * 0.5, 0);
      accentParts.push(valance);
    }

    // 8 Radial umbrella ribs aligned with ConeGeometry octagonal seams and tucked cleanly underneath fabric
    const ribApexY = canopyApexY - 0.048 * S;
    const ribRimY = canopyRimY - 0.028 * S;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const sx = Math.sin(a);
      const cz = Math.cos(a);
      const rimPt = new THREE.Vector3(sx * canopyR * 0.95, ribRimY, cz * canopyR * 0.95);
      const midRibPt = new THREE.Vector3(sx * canopyR * 0.47, THREE.MathUtils.lerp(ribApexY, ribRimY, 0.49), cz * canopyR * 0.47);
      frameParts.push(
        buildBishopTubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, ribApexY, 0), rimPt]), 6, 6, () => 0.007 * S),
        buildBishopTubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, runnerY, 0), midRibPt]), 4, 6, () => 0.0055 * S),
      );
    }
    const finial = new THREE.SphereGeometry(0.032 * S, 12, 10);
    finial.scale(1, 1.35, 1);
    finial.translate(0, canopyApexY + 0.035 * S, 0);
    metalParts.push(finial);

    vrmAnchors = buildTableVrmAnchors({ topY: H, halfW: R, halfD: R });
  }

  // =========================================================================
  // 15. FRENCH CAFÉ TERRACE BISTRO TABLE (`cafe_terrace`)
  // =========================================================================
  else if (spec.archetype === 'cafe_terrace') {
    const R = 0.36 * S;
    const H = 0.74 * S;
    const thick = 0.028 * S * T;
    topHeightM = H;
    widthM = R * 2;
    depthM = R * 2;

    // Circular Carrara marble tabletop wrapped in a classic spun-brass gallery rim!
    topParts.push(buildCircularTabletopGeo({ radius: R - 0.005 * S, thickness: thick, cy: H - thick * 0.5 }));
    const brassBand = new THREE.CylinderGeometry(R, R, thick * 1.06, 36, 1, true);
    brassBand.translate(0, H - thick * 0.5, 0);
    metalParts.push(brassBand);
    const rimBead = new THREE.TorusGeometry(R, 0.006 * S, 8, 36);
    rimBead.rotateX(Math.PI / 2);
    rimBead.translate(0, H - 0.002 * S, 0);
    metalParts.push(rimBead);

    // Ornate turned cast-iron Paris café column + 3 scrolled lion-paw tripod legs!
    const colPts = [
      new THREE.Vector2(0.004, 0.14 * S),
      new THREE.Vector2(0.052 * S, 0.16 * S),
      new THREE.Vector2(0.038 * S, 0.24 * S),
      new THREE.Vector2(0.056 * S, 0.34 * S),
      new THREE.Vector2(0.032 * S, 0.42 * S),
      new THREE.Vector2(0.030 * S, H - thick - 0.08 * S),
      new THREE.Vector2(0.068 * S, H - thick - 0.02 * S),
      new THREE.Vector2(0.004, H - thick - 0.02 * S),
    ];
    darkParts.push(new THREE.LatheGeometry(colPts, 24));

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const legC = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ca * 0.035 * S, 0.24 * S, sa * 0.035 * S),
        new THREE.Vector3(ca * 0.15 * S, 0.15 * S, sa * 0.15 * S),
        new THREE.Vector3(ca * 0.26 * S, 0.045 * S, sa * 0.26 * S),
        new THREE.Vector3(ca * 0.30 * S, 0.015 * S, sa * 0.30 * S),
      ]);
      darkParts.push(buildBishopTubeGeometry(legC, 14, 8, (u) => THREE.MathUtils.lerp(0.020 * S, 0.013 * S, u)));
      // Brass paw foot tip
      const paw = new THREE.SphereGeometry(0.016 * S, 10, 8);
      paw.scale(1.1, 0.65, 1.1);
      paw.translate(ca * 0.30 * S, 0.010 * S, sa * 0.30 * S);
      metalParts.push(paw);
      // Upper cast-iron spider support arm
      darkParts.push(
        buildBishopTubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, H - thick - 0.05 * S, 0),
            new THREE.Vector3(ca * R * 0.72, H - thick - 0.01 * S, sa * R * 0.72),
          ]),
          6,
          6,
          () => 0.010 * S,
        ),
      );
    }

    vrmAnchors = buildTableVrmAnchors({ topY: H, halfW: R, halfD: R });
  }

  // =========================================================================
  // 16. FOLDING UTILITY / BANQUET TABLE (`folding_banquet`)
  // =========================================================================
  else {
    articulation = 'folding_legs';
    const pose = solveFoldingTablePose(spec.action01);
    const W = 1.82 * S;
    const D = 0.74 * S;
    const H = pose.tableTopY * S;
    const thick = 0.042 * S * T;
    topHeightM = H;
    widthM = W;
    depthM = D;

    // Molded perimeter-beveled utility tabletop + folded steel underside lip apron
    topParts.push(
      buildBeveledTabletopGeo({
        width: W,
        depth: D,
        thickness: thick,
        cornerRadius: 0.028 * S,
        cy: H - thick * 0.5,
      }),
    );
    darkParts.push(
      boxGeo(W * 0.94, 0.028 * S, 0.022 * S, 0, H - thick - 0.014 * S, D * 0.42),
      boxGeo(W * 0.94, 0.028 * S, 0.022 * S, 0, H - thick - 0.014 * S, -D * 0.42),
    );

    // Hinged wishbone tubular steel folding leg assemblies rotating smoothly inward when folded!
    const legLen = 0.70 * S;
    const pivotY = H - thick - 0.02 * S;
    for (const sx of [-1, 1]) {
      const px = sx * W * 0.39;
      const legU = buildBishopTubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, -D * 0.33),
          new THREE.Vector3(0, -legLen, -D * 0.36),
          new THREE.Vector3(0, -legLen, D * 0.36),
          new THREE.Vector3(0, 0, D * 0.33),
        ]),
        20,
        8,
        () => 0.014 * S,
      );
      // Cross-bar + diagonal locking strut
      const cross = buildBishopTubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, -legLen * 0.45, -D * 0.34),
          new THREE.Vector3(0, -legLen * 0.45, D * 0.34),
        ]),
        6,
        6,
        () => 0.011 * S,
      );
      const foldM = new THREE.Matrix4()
        .makeTranslation(px, pivotY, 0)
        .multiply(new THREE.Matrix4().makeRotationZ(-sx * pose.legFoldRad));
      legU.applyMatrix4(foldM);
      cross.applyMatrix4(foldM);
      metalParts.push(legU, cross);

      // Diagonal slide-lock stay bar when deployed
      if (pose.fold01 < 0.7) {
        const strut = buildBishopTubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(sx * W * 0.16, pivotY, 0),
            new THREE.Vector3(px - sx * Math.sin(pose.legFoldRad) * legLen * 0.45, pivotY - Math.cos(pose.legFoldRad) * legLen * 0.45, 0),
          ]),
          6,
          6,
          () => 0.008 * S,
        );
        darkParts.push(strut);
      }
    }

    vrmAnchors = buildTableVrmAnchors({ topY: H, halfW: W * 0.5, halfD: D * 0.5 });
  }

  // Merge geometries into clean shadow-casting PBR tier meshes
  const addMerged = (
    geos: THREE.BufferGeometry[],
    mat: THREE.Material,
    tier: THREE.Group,
    name: string,
    castShadow = true,
  ) => {
    const merged = mergeSafe(geos);
    if (!merged) return;
    disposables.push(merged);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    tier.add(mesh);
  };

  addMerged(frameParts, frameMat, baseFrameTier, `${spec.archetype}_frame`);
  addMerged(darkParts, darkSteelMat, baseFrameTier, `${spec.archetype}_steel_chassis`);
  addMerged(topParts, topMat, tabletopTier, `${spec.archetype}_tabletop`, !spec.glassTop);
  addMerged(metalParts, metalMat, hardwareDetailTier, `${spec.archetype}_metal_hardware`);
  addMerged(accentParts, accentMat, hardwareDetailTier, `${spec.archetype}_accent_detail`);

  root.add(baseFrameTier, tabletopTier, hardwareDetailTier);

  return {
    root,
    baseFrameTier,
    tabletopTier,
    hardwareDetailTier,
    vrmAnchors,
    articulation,
    topHeightM,
    widthM,
    depthM,
    seatCount,
    disposables,
  };
}
