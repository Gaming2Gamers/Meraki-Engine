import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildBishopTubeGeometry } from '../../utils/geometryMath';
import { hash01 } from '../../utils/hash';
import {
  evaluateFruitGrowthCurves,
  FruitHabitatKind,
  FruitHabitatProfile,
  FruitShapeArchetype,
  getFruitHabitatProfile,
} from './fruitGrowthEngine';
import { createFruitSkinTextures, FruitSkinPattern } from './fruitTextures';
import { GrowthCurveValues } from '../vegetables/vegetableGrowthEngine';

export interface FruitPlantSpec {
  subType: string;
  habitatKind: FruitHabitatKind;
  shape: FruitShapeArchetype;
  skinPattern: FruitSkinPattern;
  primaryHex: string;
  secondaryHex: string;
  accentHex?: string;
  leafHex: string;
  leafSecondaryHex?: string;
  barkHex?: string;
  blossomHex?: string;
  roughness: number;
  clearcoat: number;
  fruitRadiusM: number;
  fruitLengthM: number;
  seed: number;
  sizeScale: number;
  growthStage: number;
  cropYield: number;
  foliageAmount: number;
}

export interface FruitDynamicNode {
  index: number;
  group: THREE.Group;
  attachPos: [number, number, number];
  restY: number;
}

export interface FruitPlantOutput {
  root: THREE.Group;
  soilTier: THREE.Group;
  plantTier: THREE.Group;
  cropTier: THREE.Group;
  fruitNodes: FruitDynamicNode[];
  habitat: FruitHabitatProfile;
  curves: GrowthCurveValues;
  disposables: Array<{ dispose: () => void }>;
}

function normalizeGeo(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  if (!g.getAttribute('uv')) {
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = pos.getX(i) * 2.2 + 0.5;
      uv[i * 2 + 1] = pos.getY(i) * 2.2 + pos.getZ(i) * 0.5;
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

function buildSoilMoundGeo(radiusM: number, heightM: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(radiusM * 0.78, radiusM, heightM, 24, 3);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const y01 = (y + heightM * 0.5) / Math.max(1e-4, heightM);
    let ny = y + heightM * 0.5;
    if (y01 > 0.15) {
      const dome = Math.max(0, 1 - Math.pow(r / Math.max(1e-4, radiusM), 1.8));
      const bump = (hash01(i * 19 + 7, seed) - 0.5) * 0.014 * radiusM;
      ny += dome * heightM * 0.42 + bump;
    } else {
      ny = 0;
    }
    pos.setXYZ(i, x, ny, z);
  }
  g.computeVertexNormals();
  return g;
}

function buildLeafBladeGeo(lengthM: number, widthM: number, arch = 0.25): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(widthM, lengthM, 3, 6);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / Math.max(1e-4, widthM * 0.5); // -1..1
    const v = THREE.MathUtils.clamp((pos.getY(i) + lengthM * 0.5) / Math.max(1e-4, lengthM), 0, 1); // 0..1 (base to tip)
    const widthEnv = Math.max(0.06, Math.sin(Math.pow(v, 0.72) * Math.PI));
    const px = u * widthM * 0.5 * widthEnv;
    const py = v * lengthM;
    const pz = -Math.pow(v, 1.8) * lengthM * arch + Math.abs(u) * widthM * 0.08 * widthEnv;
    pos.setXYZ(i, px, py, pz);
  }
  g.computeVertexNormals();
  return g;
}

function buildBlossomGeo(radiusM: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2;
    const petal = new THREE.SphereGeometry(radiusM * 0.46, 6, 5);
    petal.scale(0.85, 0.28, 1.25);
    petal.translate(0, 0, radiusM * 0.48);
    petal.rotateY(a);
    parts.push(petal);
  }
  const core = new THREE.SphereGeometry(radiusM * 0.24, 6, 5);
  core.translate(0, radiusM * 0.06, 0);
  parts.push(core);
  return mergeSafe(parts) ?? new THREE.SphereGeometry(radiusM * 0.4, 6, 5);
}

/**
 * Sculpts an authentic 3D fruit geometry pivoted at its top pedicel/stem socket `(0, 0, 0)`
 * hanging downward (or seated cleanly at `y=0` for melons/pineapples) so stems fuse seamlessly!
 */
function buildSingleFruitGeo(
  shape: FruitShapeArchetype,
  R: number,
  L: number,
  seed: number,
  stemOut: THREE.BufferGeometry[],
  leafOut: THREE.BufferGeometry[],
  anchor: THREE.Vector3,
  rotY: number,
  tiltZ: number,
  hangDown: boolean,
): THREE.BufferGeometry {
  const mat = new THREE.Matrix4().makeTranslation(anchor.x, anchor.y, anchor.z);
  mat.multiply(new THREE.Matrix4().makeRotationY(rotY));
  mat.multiply(new THREE.Matrix4().makeRotationZ(tiltZ));

  const finish = (g: THREE.BufferGeometry) => {
    g.applyMatrix4(mat);
    return g;
  };
  const addStem = (g: THREE.BufferGeometry) => {
    g.applyMatrix4(mat);
    stemOut.push(g);
  };
  const addCalyx = (g: THREE.BufferGeometry) => {
    g.applyMatrix4(mat);
    leafOut.push(g);
  };

  // Pedicel / twig stem connecting straight into parent branch socket (0,0,0)
  const addPedicel = (len: number, r = Math.max(0.0028, R * 0.09)) => {
    const ped = new THREE.CylinderGeometry(r * 0.85, r, len, 6);
    ped.translate(0, hangDown ? -len * 0.45 : len * 0.45, 0);
    addStem(ped);
  };

  if (shape === 'pome' || shape === 'drupe' || shape === 'citrus' || shape === 'pomegranate' || shape === 'kiwi_oval') {
    const g = new THREE.SphereGeometry(R, 18, 14);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const aspectY = L / Math.max(1e-4, R * 2);
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const ny = y / Math.max(1e-4, R);
      const ang = Math.atan2(z, x);
      const radial = Math.hypot(x, z) / Math.max(1e-4, R);

      if (shape === 'pome') {
        // Classic apple / quince dimpled shoulders + slight bottom taper
        const dimpleTop = ny > 0.55 ? Math.exp(-radial * radial * 5.0) * 0.24 * R : 0;
        const dimpleBot = ny < -0.65 ? Math.exp(-radial * radial * 5.5) * 0.16 * R : 0;
        const taper = 1 - Math.max(0, -ny) * 0.14;
        const lobe = 1 + 0.03 * Math.cos(ang * 5);
        x *= taper * lobe;
        z *= taper * lobe;
        y = y * aspectY - dimpleTop + dimpleBot;
      } else if (shape === 'drupe') {
        // Peach / plum / apricot with natural vertical suture crease
        const suture = Math.exp(-Math.pow(ang, 2) * 14) * 0.10 * R * Math.sqrt(Math.max(0, 1 - ny * ny));
        const tip = ny < -0.5 ? 1 - Math.abs(ny + 0.5) * 0.18 : 1;
        x *= tip;
        z = (z - suture) * tip;
        y *= aspectY;
      } else if (shape === 'citrus') {
        // Orange / lemon / lime / yuzu with polar nipples on lemons/limes
        const nipple = aspectY > 1.15 ? Math.exp(-radial * radial * 6.5) * 0.18 * R * Math.sign(ny) : 0;
        y = y * aspectY + nipple;
      } else if (shape === 'pomegranate') {
        // Slightly hexagonal leathery pomegranate globe
        const hex = 1 + 0.045 * Math.cos(ang * 6);
        x *= hex;
        z *= hex;
        y *= aspectY * 0.96;
      } else {
        // kiwi_oval
        y *= aspectY;
      }
      pos.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    const cy = hangDown ? -(L * 0.5 + R * 0.24) : L * 0.5;
    g.translate(0, cy, 0);
    addPedicel(R * 0.42);

    if (shape === 'pomegranate') {
      // Sculpted fluted crown calyx at bottom of pomegranate
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const cr = new THREE.ConeGeometry(R * 0.14, R * 0.30, 5);
        cr.rotateX(Math.PI + 0.35);
        cr.translate(Math.cos(a) * R * 0.14, cy - L * 0.5 - R * 0.08, Math.sin(a) * R * 0.14);
        addStem(cr);
      }
    }
    return finish(g);
  }

  if (shape === 'pear' || shape === 'fig' || shape === 'avocado' || shape === 'papaya' || shape === 'mango') {
    const g = new THREE.SphereGeometry(R, 18, 16);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const aspectY = L / Math.max(1e-4, R * 2);
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const ny = y / Math.max(1e-4, R); // -1 (bottom belly) .. +1 (neck)
      if (shape === 'mango') {
        // Kidney-shaped flattened mango with curved beak tip
        const curveX = Math.sin(ny * Math.PI * 0.6) * R * 0.22;
        x = x * 0.82 + curveX;
        z *= 0.96;
        y *= aspectY;
      } else if (shape === 'papaya') {
        const neck = ny > 0.2 ? THREE.MathUtils.lerp(1.0, 0.56, (ny - 0.2) / 0.8) : 1.04;
        const flute = 1 + 0.04 * Math.cos(Math.atan2(z, x) * 5);
        x *= neck * flute;
        z *= neck * flute;
        y *= aspectY;
      } else {
        // Pear / Fig / Avocado neck taper toward stem (+Y) and plump belly below
        const neckFactor = ny > 0 ? THREE.MathUtils.lerp(1.0, 0.44, Math.pow(ny, 1.15)) : THREE.MathUtils.lerp(1.0, 1.12, Math.sin(-ny * Math.PI * 0.65));
        x *= neckFactor;
        z *= neckFactor;
        y *= aspectY;
      }
      pos.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    const cy = hangDown ? -(L * 0.52 + R * 0.22) : L * 0.5;
    g.translate(0, cy, 0);
    addPedicel(R * 0.45);
    return finish(g);
  }

  if (shape === 'cherry_pair') {
    // Classic twin glossy cherries hanging from a Y-forked slender green stem!
    const parts: THREE.BufferGeometry[] = [];
    const stemLen = R * 2.4;
    for (const sx of [-1, 1]) {
      const c = new THREE.SphereGeometry(R, 14, 12);
      c.scale(1.04, 0.94, 1.04);
      c.translate(sx * R * 1.05, -stemLen - R * 0.72, 0);
      parts.push(c);

      const stalk = buildBishopTubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(sx * R * 0.48, -stemLen * 0.5, 0),
          new THREE.Vector3(sx * R * 1.05, -stemLen, 0),
        ]),
        6,
        5,
        () => Math.max(0.0022, R * 0.11),
      );
      addStem(stalk);
    }
    return finish(mergeSafe(parts) ?? new THREE.SphereGeometry(R, 12, 10));
  }

  if (shape === 'banana_hand') {
    // Curved hand of 6 plump tropical bananas fanned cleanly from a central crown knuckle!
    const parts: THREE.BufferGeometry[] = [];
    const knuckle = new THREE.CylinderGeometry(R * 1.2, R * 0.9, R * 0.9, 8);
    knuckle.rotateZ(Math.PI * 0.5);
    knuckle.translate(0, -R * 0.4, 0);
    addStem(knuckle);

    for (let b = 0; b < 6; b++) {
      const frac = (b / 5) * 2 - 1;
      const bx = frac * R * 2.1;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(bx * 0.55, -R * 0.35, 0),
        new THREE.Vector3(bx * 0.85, -L * 0.38, R * 0.95),
        new THREE.Vector3(bx, -L * 0.74, R * 1.55),
        new THREE.Vector3(bx * 0.92, -L * 0.98, R * 0.95),
      ]);
      const finger = buildBishopTubeGeometry(curve, 12, 7, (u) => {
        const uClamped = THREE.MathUtils.clamp(u, 0, 1);
        const taper = Math.sin(Math.pow(uClamped, 0.65) * Math.PI);
        return Math.max(0.004, R * (0.28 + 0.78 * taper));
      });
      parts.push(finger);
    }
    return finish(mergeSafe(parts) ?? new THREE.SphereGeometry(R, 12, 10));
  }

  if (shape === 'starfruit') {
    // Sculptural 5-pointed glossy yellow carambola starfruit!
    const g = new THREE.SphereGeometry(R, 25, 14);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const aspectY = L / Math.max(1e-4, R * 2);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ang = Math.atan2(z, x);
      const star = 0.64 + 0.48 * Math.pow(Math.max(0, 0.5 + 0.5 * Math.cos(ang * 5)), 2.2);
      pos.setXYZ(i, x * star, y * aspectY, z * star);
    }
    g.computeVertexNormals();
    g.translate(0, -(L * 0.52 + R * 0.2), 0);
    addPedicel(R * 0.42);
    return finish(g);
  }

  if (shape === 'coconut') {
    // Trio of heavy green/brown fibrous tropical coconuts nestled under palm crown
    const parts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + hash01(seed + k, 13) * 0.5;
      const nut = new THREE.SphereGeometry(R, 16, 12);
      nut.scale(0.92, 1.14, 0.92);
      nut.translate(Math.cos(a) * R * 0.86, -R * 1.15 - (k % 2) * R * 0.2, Math.sin(a) * R * 0.86);
      parts.push(nut);
      const stalk = new THREE.CylinderGeometry(R * 0.14, R * 0.18, R * 0.65, 6);
      stalk.translate(Math.cos(a) * R * 0.52, -R * 0.35, Math.sin(a) * R * 0.52);
      addStem(stalk);
    }
    return finish(mergeSafe(parts) ?? new THREE.SphereGeometry(R, 12, 10));
  }

  if (shape === 'berry_cluster') {
    // Lush cluster of 6 plump blueberries/cranberries/gooseberries with tiny calyx crowns
    const parts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + seed * 0.1;
      const radOff = k === 0 ? 0 : R * 1.15;
      const yOff = -(R * 0.9 + (k % 3) * R * 0.55);
      const b = new THREE.SphereGeometry(R * (0.88 + 0.2 * hash01(k + 3, seed)), 10, 8);
      b.scale(1.05, 0.92, 1.05);
      b.translate(Math.cos(a) * radOff, yOff, Math.sin(a) * radOff);
      parts.push(b);
    }
    addPedicel(R * 1.1, R * 0.22);
    return finish(mergeSafe(parts) ?? new THREE.SphereGeometry(R, 10, 8));
  }

  if (shape === 'aggregate_berry') {
    // Rich multi-drupelet raspberry / blackberry cone cluster + green leafy sepal collar
    const parts: THREE.BufferGeometry[] = [];
    const rings = [
      { y: -R * 0.55, r: R * 0.72, n: 6 },
      { y: -R * 1.05, r: R * 0.68, n: 6 },
      { y: -R * 1.52, r: R * 0.45, n: 4 },
      { y: -R * 1.88, r: 0, n: 1 },
    ];
    for (const ring of rings) {
      for (let i = 0; i < ring.n; i++) {
        const a = (i / Math.max(1, ring.n)) * Math.PI * 2 + ring.y * 5;
        const d = new THREE.SphereGeometry(R * 0.36, 7, 6);
        d.translate(Math.cos(a) * ring.r, ring.y, Math.sin(a) * ring.r);
        parts.push(d);
      }
    }
    addPedicel(R * 0.7, R * 0.18);
    // Green sepal collar at berry top
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const sep = buildLeafBladeGeo(R * 0.85, R * 0.38, 0.25);
      sep.rotateX(Math.PI * 0.45);
      sep.rotateY(a);
      sep.translate(0, -R * 0.25, 0);
      addCalyx(sep);
    }
    return finish(mergeSafe(parts) ?? new THREE.SphereGeometry(R, 10, 8));
  }

  if (shape === 'strawberry') {
    // Iconic heart-conical glossy strawberry with leafy green calyx crown fused to stem!
    const g = new THREE.SphereGeometry(R, 16, 14);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const aspectY = L / Math.max(1e-4, R * 2);
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const ny = y / Math.max(1e-4, R); // +1 top shoulder .. -1 pointed tip
      const heartTaper = ny < 0 ? THREE.MathUtils.lerp(1.05, 0.22, Math.pow(-ny, 1.15)) : THREE.MathUtils.lerp(1.05, 0.82, Math.pow(ny, 1.4));
      x *= heartTaper;
      z *= heartTaper;
      y *= aspectY;
      pos.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    g.translate(0, -(L * 0.46 + R * 0.14), 0);
    addPedicel(R * 0.38, R * 0.12);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const sep = buildLeafBladeGeo(R * 0.88, R * 0.42, 0.22);
      sep.rotateX(Math.PI * 0.52);
      sep.rotateY(a);
      sep.translate(0, -R * 0.22, 0);
      addCalyx(sep);
    }
    return finish(g);
  }

  if (shape === 'pineapple') {
    // Golden hexagonal pineapple body topped with a dense spiral tuft of sword-like crown leaves!
    const g = new THREE.SphereGeometry(R, 18, 14);
    const aspectY = L / Math.max(1e-4, R * 2);
    g.scale(1.0, aspectY, 1.0);
    g.translate(0, L * 0.5, 0);

    // Spiral bromeliad top crown leaves fused directly into top of pineapple
    for (let layer = 0; layer < 3; layer++) {
      const count = 7 - layer;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + layer * 0.55;
        const leafLen = R * (1.85 - layer * 0.32);
        const lf = buildLeafBladeGeo(leafLen, R * 0.36, 0.28 + layer * 0.08);
        lf.rotateX(0.28 + (2 - layer) * 0.34);
        lf.rotateY(a);
        lf.translate(Math.cos(a) * R * 0.18, L * 0.94, Math.sin(a) * R * 0.18);
        addCalyx(lf);
      }
    }
    return finish(g);
  }

  if (shape === 'grape_bunch') {
    // Tapered vineyard grape cluster of 18 plump berries hanging from woody rachis stem!
    const parts: THREE.BufferGeometry[] = [];
    const bR = R * 0.34;
    const rows = [
      { y: -bR * 1.1, rad: bR * 1.45, n: 6 },
      { y: -bR * 2.2, rad: bR * 1.25, n: 6 },
      { y: -bR * 3.3, rad: bR * 0.85, n: 4 },
      { y: -bR * 4.3, rad: bR * 0.38, n: 2 },
      { y: -bR * 5.0, rad: 0, n: 1 },
    ];
    for (const row of rows) {
      for (let i = 0; i < row.n; i++) {
        const a = (i / Math.max(1, row.n)) * Math.PI * 2 + row.y * 9;
        const b = new THREE.SphereGeometry(bR * (0.94 + 0.14 * hash01(i + Math.round(-row.y * 100), seed)), 8, 7);
        b.scale(0.95, 1.08, 0.95);
        b.translate(Math.cos(a) * row.rad, row.y, Math.sin(a) * row.rad);
        parts.push(b);
      }
    }
    addPedicel(bR * 1.5, bR * 0.22);
    return finish(mergeSafe(parts) ?? new THREE.SphereGeometry(R, 10, 8));
  }

  if (shape === 'dragonfruit') {
    // Vibrant oval dragonfruit body studded with flaring lime-tipped flame bracts!
    const g = new THREE.SphereGeometry(R, 16, 14);
    const aspectY = L / Math.max(1e-4, R * 2);
    g.scale(1.0, aspectY, 1.0);
    const cy = -(L * 0.5 + R * 0.15);
    g.translate(0, cy, 0);
    addPedicel(R * 0.35, R * 0.18);

    // Flaring pitaya flame bracts emerging around the fruit skin
    for (let k = 0; k < 10; k++) {
      const a = k * 2.39996;
      const fracY = -0.58 + (k / 9) * 1.15;
      const ringR = Math.sqrt(Math.max(0.15, 1 - fracY * fracY)) * R * 0.94;
      const bract = buildLeafBladeGeo(R * 0.72, R * 0.34, 0.35);
      bract.rotateX(0.55);
      bract.rotateY(a);
      bract.translate(Math.cos(a) * ringR, cy + fracY * L * 0.44, Math.sin(a) * ringR);
      addCalyx(bract);
    }
    return finish(g);
  }

  // melon_globe (Watermelon, Cantaloupe, Honeydew resting naturally on sun-warmed vine bed)
  const g = new THREE.SphereGeometry(R, 22, 16);
  const aspectX = L / Math.max(1e-4, R * 2);
  g.scale(aspectX, 0.92, 0.96);
  g.translate(0, R * 0.88, 0);
  const vineStub = buildBishopTubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-L * 0.46, R * 0.92, 0),
      new THREE.Vector3(-L * 0.62, R * 0.95, 0.02),
      new THREE.Vector3(-L * 0.74, R * 0.55, 0.04),
    ]),
    6,
    5,
    () => Math.max(0.005, R * 0.07),
  );
  addStem(vineStub);
  return finish(g);
}

/**
 * Builds a complete, living, rooted fruit plant across ALL growth stages (`0.0 = seedling/sapling`
 * to `1.0 = full harvest-ready plant`) with authentic botanical habitats and 3D clickable fruits!
 */
export function buildPlantedFruit(spec: FruitPlantSpec): FruitPlantOutput {
  const disposables: Array<{ dispose: () => void }> = [];
  const S = THREE.MathUtils.clamp(spec.sizeScale, 0.75, 1.35);
  const habitat = getFruitHabitatProfile(spec.habitatKind);
  const curves = evaluateFruitGrowthCurves(spec.growthStage);

  const root = new THREE.Group();
  root.name = `fruit_plant_${spec.subType}`;

  const soilTier = new THREE.Group();
  soilTier.name = 'tier_soil_bed';
  const plantTier = new THREE.Group();
  plantTier.name = 'tier_living_plant';
  const cropTier = new THREE.Group();
  cropTier.name = 'tier_harvestable_fruit';
  root.add(soilTier, plantTier, cropTier);

  // Ripeness color interpolation: young fruit starts fresh orchard green -> ripens smoothly to cultivar pigment!
  const ripePrimary = new THREE.Color(spec.primaryHex);
  const ripeSecondary = new THREE.Color(spec.secondaryHex);
  const unripeGreen = new THREE.Color('#6ca246');
  const activePrimary = unripeGreen.clone().lerp(ripePrimary, curves.cropRipeness01);
  const activeSecondary = new THREE.Color('#4a7c30').lerp(ripeSecondary, curves.cropRipeness01);

  const soilTex = createFruitSkinTextures({
    pattern: 'garden_soil',
    primaryHex: '#4f3a28',
    secondaryHex: '#2f2116',
    seed: spec.seed + 3,
    disposables,
  });
  const barkTex = createFruitSkinTextures({
    pattern: 'orchard_bark',
    primaryHex: spec.barkHex ?? '#6b4d36',
    secondaryHex: '#3f2a1c',
    seed: spec.seed + 7,
    disposables,
  });
  const leafTex = createFruitSkinTextures({
    pattern: 'botanical_leaf',
    primaryHex: spec.leafHex,
    secondaryHex: spec.leafSecondaryHex ?? '#21541e',
    seed: spec.seed + 11,
    disposables,
  });
  const fruitTex = createFruitSkinTextures({
    pattern: spec.skinPattern,
    primaryHex: `#${activePrimary.getHexString()}`,
    secondaryHex: `#${activeSecondary.getHexString()}`,
    accentHex: spec.accentHex,
    seed: spec.seed + 19,
    disposables,
  });

  const soilMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: soilTex.albedoMap,
    normalMap: soilTex.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.92,
    metalness: 0.0,
  });
  const barkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: barkTex.albedoMap,
    normalMap: barkTex.normalMap,
    normalScale: new THREE.Vector2(0.26, 0.26),
    roughness: 0.86,
    metalness: 0.0,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: leafTex.albedoMap,
    normalMap: leafTex.normalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughness: 0.46,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const blossomMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.blossomHex ?? habitat.blossomHex),
    roughness: 0.46,
    metalness: 0.0,
  });
  const fruitMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: fruitTex.albedoMap,
    normalMap: fruitTex.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: spec.roughness,
    metalness: 0.0,
    clearcoat: spec.clearcoat,
    clearcoatRoughness: Math.max(0.12, spec.roughness * 0.65),
  });
  disposables.push(soilMat, barkMat, leafMat, blossomMat, fruitMat);

  // 1. Grounded tilled soil mound resting flush at y = 0
  const bedR = habitat.bedRadiusM * S;
  const bedH =
    spec.habitatKind === 'strawberry_mound' || spec.habitatKind === 'sprawling_melon'
      ? 0.056 * S
      : 0.088 * S;
  const soilY = bedH * 1.18; // Top surface height at center of mound
  const soilGeo = buildSoilMoundGeo(bedR, bedH, spec.seed);
  disposables.push(soilGeo);
  const soilMesh = new THREE.Mesh(soilGeo, soilMat);
  soilMesh.name = 'fruit_soil_mound';
  soilMesh.castShadow = true;
  soilMesh.receiveShadow = true;
  soilTier.add(soilMesh);

  const barkParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];
  const blossomParts: THREE.BufferGeometry[] = [];
  const fruitSockets: Array<{ pos: THREE.Vector3; rotY: number; tiltZ: number; hangDown: boolean }> = [];

  const stemS = curves.stemScale;
  const foliageS = curves.foliageScale * THREE.MathUtils.clamp(spec.foliageAmount, 0.35, 1.35);
  const flowerS = curves.flowerScale;
  const cropS = curves.cropScale;
  const plantH = habitat.maturePlantHeightM * S * (0.16 + 0.84 * stemS);

  // Helper: add baby cotyledon sprout leaves at early seedling stages (fused directly into top of sprout stem!)
  const addSeedlingCotyledons = (topY: number) => {
    if (curves.cotyledonScale <= 0.04) return;
    const cs = curves.cotyledonScale * S;
    for (let k = 0; k < 2; k++) {
      const cot = buildLeafBladeGeo(0.068 * cs, 0.036 * cs, 0.32);
      cot.rotateX(0.95);
      cot.rotateY(k * Math.PI + 0.4);
      cot.translate(0, topY, 0);
      leafParts.push(cot);
    }
  };

  // =========================================================================
  // HABITAT 1: ORCHARD / CITRUS / TROPICAL FRUIT TREES
  // =========================================================================
  if (
    spec.habitatKind === 'orchard_tree' ||
    spec.habitatKind === 'citrus_tree' ||
    spec.habitatKind === 'tropical_tree'
  ) {
    const trunkH = plantH * 0.56;
    const baseR = (0.014 + 0.044 * stemS) * S;
    const topR = baseR * 0.56;

    // Slightly sinuous orchard trunk rooted cleanly into soil mound
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, soilY - 0.02 * S, 0),
      new THREE.Vector3(0.018 * S * stemS, soilY + trunkH * 0.48, -0.012 * S * stemS),
      new THREE.Vector3(-0.008 * S * stemS, soilY + trunkH, 0.008 * S * stemS),
    ]);
    barkParts.push(buildBishopTubeGeometry(trunkCurve, 12, 10, (u) => THREE.MathUtils.lerp(baseR, topR, u)));

    // Flared surface roots hugging the soil mound
    if (stemS > 0.25) {
      for (let r = 0; r < 4; r++) {
        const a = (r / 4) * Math.PI * 2 + 0.35;
        const rc = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, soilY + 0.035 * S * stemS, 0),
          new THREE.Vector3(Math.cos(a) * bedR * 0.35 * stemS, soilY * 0.88, Math.sin(a) * bedR * 0.35 * stemS),
          new THREE.Vector3(Math.cos(a) * bedR * 0.56 * stemS, soilY * 0.42, Math.sin(a) * bedR * 0.56 * stemS),
        ]);
        barkParts.push(buildBishopTubeGeometry(rc, 6, 6, (u) => THREE.MathUtils.lerp(baseR * 0.55, baseR * 0.14, u)));
      }
    }

    const crownOrigin = trunkCurve.getPoint(1);
    addSeedlingCotyledons(crownOrigin.y);

    // 5 Primary scaffold limbs radiating into a balanced orchard dome
    const branchCount = 5;
    const limbSpan = (0.12 + 0.36 * stemS) * S;
    for (let b = 0; b < branchCount; b++) {
      const a = (b / branchCount) * Math.PI * 2 + hash01(b + 5, spec.seed) * 0.45;
      const midPt = new THREE.Vector3(
        crownOrigin.x + Math.cos(a) * limbSpan * 0.56,
        crownOrigin.y + limbSpan * 0.44,
        crownOrigin.z + Math.sin(a) * limbSpan * 0.56,
      );
      const tipPt = new THREE.Vector3(
        crownOrigin.x + Math.cos(a) * limbSpan,
        crownOrigin.y + limbSpan * (0.76 + 0.18 * hash01(b + 19, spec.seed)),
        crownOrigin.z + Math.sin(a) * limbSpan,
      );
      const limbCurve = new THREE.CatmullRomCurve3([crownOrigin.clone().add(new THREE.Vector3(0, -0.02 * S, 0)), midPt, tipPt]);
      barkParts.push(buildBishopTubeGeometry(limbCurve, 8, 7, (u) => THREE.MathUtils.lerp(topR * 0.72, topR * 0.24, u)));

      // Lush leaf rosette clusters along branch mid & tip
      if (foliageS > 0.05) {
        const leafN = Math.max(3, Math.round(7 * foliageS));
        for (let l = 0; l < leafN; l++) {
          const t = 0.42 + (l / Math.max(1, leafN - 1)) * 0.58;
          const lp = limbCurve.getPoint(t);
          const la = a + (l * 2.39996);
          const lf = buildLeafBladeGeo((0.12 + 0.05 * hash01(b * 13 + l, spec.seed)) * S * Math.sqrt(foliageS), 0.068 * S * Math.sqrt(foliageS), 0.24);
          lf.rotateX(0.62 + 0.4 * hash01(b * 17 + l, spec.seed));
          lf.rotateY(la);
          lf.translate(lp.x, lp.y, lp.z);
          leafParts.push(lf);
        }
      }

      // Spring orchard blossoms during flowering stage
      if (flowerS > 0.08) {
        const bp = limbCurve.getPoint(0.82);
        const bl = buildBlossomGeo(0.032 * S * flowerS);
        bl.translate(bp.x, bp.y + 0.02 * S, bp.z);
        blossomParts.push(bl);
      }

      // Fruit socket hanging neatly from underside of outer branch (zero canopy overlap!)
      const fPt = limbCurve.getPoint(0.76);
      fruitSockets.push({ pos: fPt, rotY: a, tiltZ: 0.08, hangDown: true });
      if (spec.cropYield >= 0.9 && b % 2 === 0) {
        const fPt2 = limbCurve.getPoint(0.95);
        fruitSockets.push({ pos: fPt2, rotY: a + 1.2, tiltZ: -0.06, hangDown: true });
      }
    }
    // Central leader canopy tuft
    if (foliageS > 0.08) {
      const topCenter = crownOrigin.clone().add(new THREE.Vector3(0, limbSpan * 0.85, 0));
      for (let l = 0; l < 6; l++) {
        const la = (l / 6) * Math.PI * 2;
        const lf = buildLeafBladeGeo(0.13 * S * Math.sqrt(foliageS), 0.072 * S * Math.sqrt(foliageS), 0.22);
        lf.rotateX(0.55);
        lf.rotateY(la);
        lf.translate(topCenter.x, topCenter.y, topCenter.z);
        leafParts.push(lf);
      }
    }
  }

  // =========================================================================
  // HABITAT 2: BANANA PLANT (`banana_plant`)
  // =========================================================================
  else if (spec.habitatKind === 'banana_plant') {
    const stalkH = plantH * 0.68;
    const baseR = (0.024 + 0.052 * stemS) * S;
    const stalk = new THREE.CylinderGeometry(baseR * 0.72, baseR, stalkH, 14);
    stalk.translate(0, soilY + stalkH * 0.5 - 0.015 * S, 0);
    barkParts.push(stalk);

    const crownY = soilY + stalkH - 0.02 * S;
    addSeedlingCotyledons(crownY);

    // Broad arching tropical banana paddle fronds radiating gracefully outward from crown
    const frondCount = Math.max(5, Math.round(8 * Math.max(0.5, foliageS)));
    for (let f = 0; f < frondCount; f++) {
      const a = (f / frondCount) * Math.PI * 2 + 0.3;
      const frondLen = (0.30 + 0.46 * foliageS) * S;
      const frondW = (0.14 + 0.13 * foliageS) * S;
      const frond = buildLeafBladeGeo(frondLen, frondW, 0.56);
      frond.rotateX(0.95 + (f % 2) * 0.24);
      frond.rotateY(a);
      frond.translate(Math.cos(a) * baseR * 0.35, crownY, Math.sin(a) * baseR * 0.35);
      leafParts.push(frond);
    }

    // Thick arching banana fruiting peduncle emerging from crown and hanging downward!
    const rackCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, crownY, 0),
      new THREE.Vector3(0.18 * S * stemS, crownY + 0.05 * S, 0.08 * S),
      new THREE.Vector3(0.26 * S * stemS, crownY - 0.14 * S, 0.10 * S),
      new THREE.Vector3(0.26 * S * stemS, crownY - 0.46 * S * stemS, 0.10 * S),
    ]);
    barkParts.push(buildBishopTubeGeometry(rackCurve, 10, 7, () => 0.018 * S * Math.max(0.4, stemS)));

    // Iconic purple-red teardrop banana bell flower at bottom of rack
    if (flowerS > 0.08 || cropS > 0.1) {
      const bell = new THREE.ConeGeometry(0.036 * S * Math.max(flowerS, 0.65), 0.11 * S * Math.max(flowerS, 0.65), 10);
      bell.rotateX(Math.PI);
      const tip = rackCurve.getPoint(1);
      bell.translate(tip.x, tip.y - 0.05 * S, tip.z);
      blossomParts.push(bell);
    }

    const handCount = Math.max(2, Math.round(3 * spec.cropYield));
    for (let h = 0; h < handCount; h++) {
      const t = 0.52 + (h / Math.max(1, handCount)) * 0.36;
      fruitSockets.push({ pos: rackCurve.getPoint(t), rotY: h * 1.4, tiltZ: 0, hangDown: true });
    }
  }

  // =========================================================================
  // HABITAT 3: COASTAL DWARF COCONUT PALM (`coconut_palm`)
  // =========================================================================
  else if (spec.habitatKind === 'coconut_palm') {
    const trunkH = plantH * 0.78;
    const baseR = (0.022 + 0.048 * stemS) * S;
    const palmCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, soilY - 0.02 * S, 0),
      new THREE.Vector3(0.06 * S * stemS, soilY + trunkH * 0.45, 0.02 * S),
      new THREE.Vector3(0.11 * S * stemS, soilY + trunkH, 0.03 * S),
    ]);
    barkParts.push(buildBishopTubeGeometry(palmCurve, 14, 10, (u) => THREE.MathUtils.lerp(baseR, baseR * 0.62, u)));

    const crownPt = palmCurve.getPoint(1);
    addSeedlingCotyledons(crownPt.y);

    // Arching coastal palm fronds
    const frondN = Math.max(5, Math.round(8 * Math.max(0.5, foliageS)));
    for (let f = 0; f < frondN; f++) {
      const a = (f / frondN) * Math.PI * 2;
      const flen = (0.28 + 0.42 * foliageS) * S;
      const frond = buildLeafBladeGeo(flen, 0.15 * S * Math.max(0.5, foliageS), 0.62);
      frond.rotateX(0.92 + (f % 2) * 0.22);
      frond.rotateY(a);
      frond.translate(crownPt.x, crownPt.y, crownPt.z);
      leafParts.push(frond);
    }

    fruitSockets.push({
      pos: crownPt.clone().add(new THREE.Vector3(0, -0.02 * S, 0)),
      rotY: 0.4,
      tiltZ: 0,
      hangDown: true,
    });
  }

  // =========================================================================
  // HABITAT 4: WOODY BERRY BUSH & ARCHING BRAMBLE CANE
  // =========================================================================
  else if (spec.habitatKind === 'berry_bush' || spec.habitatKind === 'bramble_cane') {
    const caneN = spec.habitatKind === 'bramble_cane' ? 4 : 5;
    addSeedlingCotyledons(soilY + 0.06 * S);

    for (let c = 0; c < caneN; c++) {
      const a = (c / caneN) * Math.PI * 2 + hash01(c + 3, spec.seed) * 0.4;
      const span = (0.14 + 0.24 * stemS) * S;
      const archH = plantH * (0.72 + 0.25 * hash01(c + 11, spec.seed));
      const cane = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 0.02 * S, soilY - 0.015 * S, Math.sin(a) * 0.02 * S),
        new THREE.Vector3(Math.cos(a) * span * 0.55, soilY + archH * 0.78, Math.sin(a) * span * 0.55),
        new THREE.Vector3(
          Math.cos(a) * span,
          soilY + (spec.habitatKind === 'bramble_cane' ? archH * 0.62 : archH),
          Math.sin(a) * span,
        ),
      ]);
      barkParts.push(buildBishopTubeGeometry(cane, 10, 6, (u) => THREE.MathUtils.lerp(0.011 * S * stemS + 0.004 * S, 0.004 * S, u)));

      if (foliageS > 0.06) {
        for (let l = 0; l < 6; l++) {
          const lp = cane.getPoint(0.28 + (l / 5) * 0.7);
          const lf = buildLeafBladeGeo(0.095 * S * Math.sqrt(foliageS), 0.056 * S * Math.sqrt(foliageS), 0.22);
          lf.rotateX(0.65);
          lf.rotateY(a + l * 1.9);
          lf.translate(lp.x, lp.y, lp.z);
          leafParts.push(lf);
        }
      }
      if (flowerS > 0.08) {
        const bl = buildBlossomGeo(0.024 * S * flowerS);
        const bp = cane.getPoint(0.75);
        bl.translate(bp.x, bp.y + 0.015 * S, bp.z);
        blossomParts.push(bl);
      }
      fruitSockets.push({ pos: cane.getPoint(0.78), rotY: a, tiltZ: 0.08, hangDown: true });
      if (spec.cropYield >= 1.0 && c < 3) {
        fruitSockets.push({ pos: cane.getPoint(0.55), rotY: a + 1.1, tiltZ: -0.06, hangDown: true });
      }
    }
  }

  // =========================================================================
  // HABITAT 5: STRAWBERRY RUNNER MOUND (`strawberry_mound`)
  // =========================================================================
  else if (spec.habitatKind === 'strawberry_mound') {
    const crownPt = new THREE.Vector3(0, soilY - 0.005 * S, 0);
    addSeedlingCotyledons(soilY + 0.04 * S);

    // Lush low-mounding trifoliate green strawberry petioles & serrated leaves
    const stemN = Math.max(7, Math.round(11 * Math.max(0.5, foliageS)));
    for (let i = 0; i < stemN; i++) {
      const a = (i / stemN) * Math.PI * 2 + 0.22;
      const ring = i % 2 === 0 ? 1.0 : 0.66;
      const reach = (0.07 + 0.14 * stemS) * ring * S;
      const h = (0.045 + 0.105 * stemS) * (i % 2 === 0 ? 0.92 : 1.12) * S;
      const petiole = new THREE.CatmullRomCurve3([
        crownPt,
        new THREE.Vector3(Math.cos(a) * reach * 0.52, soilY + h * 0.95, Math.sin(a) * reach * 0.52),
        new THREE.Vector3(Math.cos(a) * reach, soilY + h * 0.72, Math.sin(a) * reach),
      ]);
      leafParts.push(buildBishopTubeGeometry(petiole, 7, 5, () => 0.0028 * S));
      const tip = petiole.getPoint(1);
      if (foliageS > 0.06) {
        for (let tri = -1; tri <= 1; tri++) {
          const lf = buildLeafBladeGeo(0.105 * S * Math.sqrt(foliageS), 0.072 * S * Math.sqrt(foliageS), 0.24);
          lf.rotateX(1.22);
          lf.rotateY(a + tri * 0.92);
          lf.translate(tip.x, tip.y, tip.z);
          leafParts.push(lf);
        }
      }
    }

    // Slender green fruiting trusses draping bright glossy strawberries over the leafy mound edge
    const trussN = Math.max(4, Math.round(6 * spec.cropYield));
    for (let t = 0; t < trussN; t++) {
      const a = (t / trussN) * Math.PI * 2 + 0.52;
      const reach = (0.14 + 0.08 * stemS) * S;
      const truss = new THREE.CatmullRomCurve3([
        crownPt,
        new THREE.Vector3(Math.cos(a) * reach * 0.58, soilY + 0.085 * S * stemS, Math.sin(a) * reach * 0.58),
        new THREE.Vector3(Math.cos(a) * reach, soilY + 0.068 * S * stemS, Math.sin(a) * reach),
      ]);
      leafParts.push(buildBishopTubeGeometry(truss, 7, 5, () => 0.0024 * S));
      const fTip = truss.getPoint(1);
      if (flowerS > 0.22 && cropS < 0.75) {
        const bl = buildBlossomGeo(0.022 * S * flowerS);
        bl.translate(fTip.x, fTip.y + 0.012 * S, fTip.z);
        blossomParts.push(bl);
      }
      fruitSockets.push({ pos: fTip, rotY: a, tiltZ: 0.16, hangDown: true });
    }
  }

  // =========================================================================
  // HABITAT 6: PINEAPPLE BROMELIAD ROSETTE (`pineapple_crown`)
  // =========================================================================
  else if (spec.habitatKind === 'pineapple_crown') {
    const peduncleH = (0.06 + 0.14 * stemS) * S;
    const ped = new THREE.CylinderGeometry(0.024 * S * stemS + 0.008 * S, 0.032 * S * stemS + 0.01 * S, peduncleH, 10);
    ped.translate(0, soilY + peduncleH * 0.5 - 0.01 * S, 0);
    barkParts.push(ped);
    addSeedlingCotyledons(soilY + peduncleH);

    // 18 Radiating spiky bromeliad sword leaves in 2 spiral tiers
    const swordN = Math.max(8, Math.round(16 * Math.max(0.5, foliageS)));
    for (let i = 0; i < swordN; i++) {
      const tier = i % 2;
      const a = (i / swordN) * Math.PI * 2 + tier * 0.2;
      const len = (0.16 + 0.28 * foliageS) * S * (tier === 0 ? 1.0 : 0.78);
      const lf = buildLeafBladeGeo(len, 0.055 * S, 0.25);
      lf.rotateX(tier === 0 ? 1.02 : 0.62);
      lf.rotateY(a);
      lf.translate(Math.cos(a) * 0.02 * S, soilY + 0.015 * S, Math.sin(a) * 0.02 * S);
      leafParts.push(lf);
    }

    fruitSockets.push({
      pos: new THREE.Vector3(0, soilY + peduncleH - 0.012 * S, 0),
      rotY: 0,
      tiltZ: 0,
      hangDown: false,
    });
  }

  // =========================================================================
  // HABITAT 7: TIMBER VINEYARD TRELLIS (`trellis_vine`: Grapes, Kiwi, Passionfruit)
  // =========================================================================
  else if (spec.habitatKind === 'trellis_vine') {
    const postH = 1.12 * S;
    const spanW = 0.52 * S;
    // Grounded cedar vineyard trellis posts + horizontal cordon cross-beam
    for (const sx of [-1, 1]) {
      const post = new THREE.CylinderGeometry(0.022 * S, 0.025 * S, postH, 8);
      post.translate(sx * spanW * 0.5, postH * 0.5, 0);
      barkParts.push(post);
    }
    const topRail = new THREE.CylinderGeometry(0.018 * S, 0.018 * S, spanW + 0.14 * S, 8);
    topRail.rotateZ(Math.PI * 0.5);
    topRail.translate(0, postH * 0.88, 0);
    barkParts.push(topRail);

    // Twisted woody grape/kiwi vine trunk climbing cleanly up center to cordon wire
    const climbH = Math.min(postH * 0.86, soilY + plantH * 0.85);
    const vineTrunk = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, soilY - 0.02 * S, 0),
      new THREE.Vector3(0.03 * S * stemS, soilY + (climbH - soilY) * 0.45, 0.025 * S),
      new THREE.Vector3(-0.02 * S * stemS, climbH, 0),
    ]);
    barkParts.push(buildBishopTubeGeometry(vineTrunk, 12, 7, (u) => THREE.MathUtils.lerp(0.022 * S * stemS + 0.006 * S, 0.012 * S, u)));
    addSeedlingCotyledons(climbH);

    // Left & right horizontal fruiting canes wrapping along the top trellis rail
    if (stemS > 0.25) {
      const armReach = spanW * 0.54 * stemS;
      for (const sx of [-1, 1]) {
        const cane = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, climbH, 0),
          new THREE.Vector3(sx * armReach * 0.5, climbH + 0.025 * S, 0.02 * S),
          new THREE.Vector3(sx * armReach, climbH - 0.015 * S, -0.02 * S),
        ]);
        barkParts.push(buildBishopTubeGeometry(cane, 8, 6, () => 0.009 * S));

        if (foliageS > 0.06) {
          for (let l = 0; l < 5; l++) {
            const lp = cane.getPoint(0.2 + (l / 4) * 0.8);
            const lf = buildLeafBladeGeo(0.13 * S * Math.sqrt(foliageS), 0.11 * S * Math.sqrt(foliageS), 0.24);
            lf.rotateX(0.75);
            lf.rotateY(sx * 0.6 + l * 1.6);
            lf.translate(lp.x, lp.y + 0.015 * S, lp.z);
            leafParts.push(lf);
          }
        }
        if (flowerS > 0.08) {
          const bl = buildBlossomGeo(0.026 * S * flowerS);
          const bp = cane.getPoint(0.65);
          bl.translate(bp.x, bp.y + 0.02 * S, bp.z);
          blossomParts.push(bl);
        }
        fruitSockets.push({ pos: cane.getPoint(0.45), rotY: sx * 0.4, tiltZ: 0, hangDown: true });
        fruitSockets.push({ pos: cane.getPoint(0.86), rotY: sx * 1.1, tiltZ: 0, hangDown: true });
      }
    }
  }

  // =========================================================================
  // HABITAT 8: SPRAWLING MELON VINE (`sprawling_melon`: Watermelon, Cantaloupe, Honeydew)
  // =========================================================================
  else if (spec.habitatKind === 'sprawling_melon') {
    const crownPt = new THREE.Vector3(0, soilY, 0);
    addSeedlingCotyledons(soilY + 0.05 * S);

    const runnerN = 3;
    for (let r = 0; r < runnerN; r++) {
      const a = (r / runnerN) * Math.PI * 2 + 0.35;
      const reach = (0.14 + 0.32 * stemS) * S;
      const runner = new THREE.CatmullRomCurve3([
        crownPt,
        new THREE.Vector3(Math.cos(a) * reach * 0.55, soilY * 0.88 + 0.02 * S, Math.sin(a) * reach * 0.55),
        new THREE.Vector3(Math.cos(a) * reach, 0.025 * S, Math.sin(a) * reach),
      ]);
      barkParts.push(buildBishopTubeGeometry(runner, 10, 6, () => 0.008 * S));

      if (foliageS > 0.06) {
        for (let l = 0; l < 4; l++) {
          const lp = runner.getPoint(0.25 + (l / 3) * 0.7);
          const lf = buildLeafBladeGeo(0.14 * S * Math.sqrt(foliageS), 0.12 * S * Math.sqrt(foliageS), 0.16);
          lf.rotateX(1.18);
          lf.rotateY(a + l * 1.7);
          lf.translate(lp.x, lp.y + 0.03 * S, lp.z);
          leafParts.push(lf);
        }
      }
      if (flowerS > 0.08 && r < 2) {
        const bl = buildBlossomGeo(0.032 * S * flowerS);
        const bp = runner.getPoint(0.68);
        bl.translate(bp.x, bp.y + 0.03 * S, bp.z);
        blossomParts.push(bl);
      }
    }

    // 1 Hero melon nestled prominently on the mound + optional 2nd companion melon on vine
    fruitSockets.push({ pos: new THREE.Vector3(0.05 * S, soilY * 0.72, 0.06 * S), rotY: 0.45, tiltZ: 0, hangDown: false });
    if (spec.cropYield >= 1.15) {
      fruitSockets.push({ pos: new THREE.Vector3(-0.22 * S, 0.015 * S, -0.14 * S), rotY: -1.1, tiltZ: 0, hangDown: false });
    }
  }

  // =========================================================================
  // HABITAT 9: CLIMBING PITAYA CACTUS (`pitaya_cactus`: Dragonfruit)
  // =========================================================================
  else {
    const postH = 1.02 * S;
    const post = new THREE.CylinderGeometry(0.032 * S, 0.036 * S, postH, 10);
    post.translate(0, postH * 0.5, 0);
    barkParts.push(post);
    addSeedlingCotyledons(soilY + 0.12 * S);

    // 3 Triangular succulent cactus stems climbing post and cascading over top!
    const stemN = 3;
    for (let c = 0; c < stemN; c++) {
      const a = (c / stemN) * Math.PI * 2;
      const climbH = Math.min(postH * 0.98, soilY + plantH * 0.84);
      const cCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 0.06 * S, soilY - 0.01 * S, Math.sin(a) * 0.06 * S),
        new THREE.Vector3(Math.cos(a) * 0.055 * S, climbH, Math.sin(a) * 0.055 * S),
        new THREE.Vector3(Math.cos(a) * 0.24 * S * stemS, climbH + 0.04 * S, Math.sin(a) * 0.24 * S * stemS),
        new THREE.Vector3(Math.cos(a) * 0.34 * S * stemS, climbH - 0.16 * S * stemS, Math.sin(a) * 0.34 * S * stemS),
      ]);
      // 3-sided triangular fluted cactus cross-section via radialSegs = 3!
      leafParts.push(buildBishopTubeGeometry(cCurve, 12, 3, () => 0.024 * S * Math.max(0.45, stemS)));
      const tip = cCurve.getPoint(0.92);
      if (flowerS > 0.08) {
        const bl = buildBlossomGeo(0.055 * S * flowerS);
        bl.translate(tip.x, tip.y + 0.02 * S, tip.z);
        blossomParts.push(bl);
      }
      fruitSockets.push({ pos: tip, rotY: a, tiltZ: 0.15, hangDown: true });
    }
  }

  // Build ripening harvestable 3D fruits as individually drop-able nodes at their exact plant sockets!
  const fruitNodes: FruitDynamicNode[] = [];
  if (cropS > 0.05) {
    const fScale = (0.36 + 0.64 * cropS) * S;
    const originVec = new THREE.Vector3(0, 0, 0);
    for (let i = 0; i < fruitSockets.length; i++) {
      const sock = fruitSockets[i];
      const localStemParts: THREE.BufferGeometry[] = [];
      const localCalyxParts: THREE.BufferGeometry[] = [];

      const rawFruitGeo = buildSingleFruitGeo(
        spec.shape,
        spec.fruitRadiusM * fScale,
        spec.fruitLengthM * fScale,
        spec.seed + i * 31,
        localStemParts,
        localCalyxParts,
        originVec,
        sock.rotY,
        sock.tiltZ,
        sock.hangDown,
      );
      const fGeo = mergeSafe([rawFruitGeo]) ?? rawFruitGeo;

      // Keep twig/pedicel stems anchored on the parent branch (0 extra draw calls)
      for (const stGeo of localStemParts) {
        stGeo.translate(sock.pos.x, sock.pos.y, sock.pos.z);
        barkParts.push(stGeo);
      }

      const calyxGeo = mergeSafe(localCalyxParts);
      fGeo.computeBoundingBox();
      const box = fGeo.boundingBox ? fGeo.boundingBox.clone() : new THREE.Box3();
      if (calyxGeo) {
        calyxGeo.computeBoundingBox();
        if (calyxGeo.boundingBox) box.union(calyxGeo.boundingBox);
      }

      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);

      // Center each fruit's geometry on its local center of mass so tumbling falls rest cleanly on y=0!
      fGeo.translate(-center.x, -center.y, -center.z);
      disposables.push(fGeo);

      const attachPos: [number, number, number] = [
        sock.pos.x + center.x,
        sock.pos.y + center.y,
        sock.pos.z + center.z,
      ];
      const restY = Math.max(0.018, Math.min(size.x, size.y, size.z) * 0.48);

      const fruitGroup = new THREE.Group();
      fruitGroup.name = `fruit_item_${i}`;
      fruitGroup.position.set(attachPos[0], attachPos[1], attachPos[2]);
      fruitGroup.userData.fruitIndex = i;

      const fMesh = new THREE.Mesh(fGeo, fruitMat);
      fMesh.name = 'veg_harvest_crop_mesh';
      fMesh.userData.fruitIndex = i;
      fMesh.castShadow = true;
      fMesh.receiveShadow = true;
      fruitGroup.add(fMesh);

      if (calyxGeo) {
        calyxGeo.translate(-center.x, -center.y, -center.z);
        disposables.push(calyxGeo);
        const cMesh = new THREE.Mesh(calyxGeo, leafMat);
        cMesh.name = 'veg_harvest_crop_mesh';
        cMesh.userData.fruitIndex = i;
        cMesh.castShadow = true;
        fruitGroup.add(cMesh);
      }

      cropTier.add(fruitGroup);
      fruitNodes.push({ index: i, group: fruitGroup, attachPos, restY });
    }
  }

  const barkGeo = mergeSafe(barkParts);
  if (barkGeo) {
    disposables.push(barkGeo);
    const m = new THREE.Mesh(barkGeo, barkMat);
    m.name = 'fruit_plant_wood_stems';
    m.castShadow = true;
    m.receiveShadow = true;
    plantTier.add(m);
  }

  const leafGeo = mergeSafe(leafParts);
  if (leafGeo) {
    disposables.push(leafGeo);
    const m = new THREE.Mesh(leafGeo, leafMat);
    m.name = 'fruit_plant_foliage';
    m.castShadow = true;
    m.receiveShadow = true;
    plantTier.add(m);
  }

  const blossomGeo = mergeSafe(blossomParts);
  if (blossomGeo) {
    disposables.push(blossomGeo);
    const m = new THREE.Mesh(blossomGeo, blossomMat);
    m.name = 'fruit_plant_blossoms';
    m.castShadow = true;
    plantTier.add(m);
  }

  return {
    root,
    soilTier,
    plantTier,
    cropTier,
    fruitNodes,
    habitat,
    curves,
    disposables,
  };
}
