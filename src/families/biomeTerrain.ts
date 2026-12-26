import * as THREE from 'three';
import {
  createMirroredGeometry,
  groundHeightAt,
  TerrainHeightConfig,
} from '../utils/geometryMath';
import { hash01, hashRange, hashSigned } from '../utils/hash';
import { FamilyGeneratorFn } from './types';

function createCausticWaterTexture(accentHex: string): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const accent = new THREE.Color(accentHex);
  ctx.fillStyle = `rgb(${Math.round(accent.r * 95)}, ${Math.round(accent.g * 145)}, ${Math.round(accent.b * 165)})`;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(220, 252, 255, 0.58)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 26; i++) {
    const cx = hash01(`wx_${i}`, 991) * size;
    const cy = hash01(`wy_${i}`, 991) * size;
    const r = 14 + hash01(`wr_${i}`, 991) * 34;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Family 5: Biomes, Terrain & Stylized Fluids
 * - Contoured heightfield caldera outcrop & basin grounded cleanly at y = 0
 * - Deterministically hashed basalt rock formations
 * - InstancedMesh moss tufts / grass blades split across base + X-mirrored (det > 0) geometries
 * - Animated caustic water basin & rising thermal particle updrafts
 */
export const generateBiomeTerrain: FamilyGeneratorFn = (recipe, materials, isSoftwareGl) => {
  const root = new THREE.Group();
  root.name = 'Biome_Terrain_Fluid_Asset';

  const g = recipe.geometryParams;
  const radius = g.radius ?? 1.25;
  const elevation = g.elevation ?? 0.58;
  const ruggedness = g.ruggedness ?? 0.68;
  const waterLevel = g.waterLevel ?? 0.19;
  const foliageDensity = Math.max(16, Math.round(g.foliageDensity ?? 96));
  const rockCount = Math.max(4, Math.round(g.rockCount ?? 12));
  const seed = recipe.seed;

  const terrainConfig: TerrainHeightConfig = {
    seed,
    radius,
    elevation,
    ruggedness,
  };

  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Contoured Circular Heightfield Outcrop Mesh (polar disc with zero square apron)
  const rings = isSoftwareGl ? 22 : 30;
  const sectors = isSoftwareGl ? 36 : 48;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const lowColor = new THREE.Color('#242930');
  const midColor = new THREE.Color(recipe.materialParams.baseColor);
  const highColor = new THREE.Color(recipe.materialParams.baseColor).offsetHSL(0, -0.04, 0.22);
  const tmpColor = new THREE.Color();

  const pushTerrainVertex = (x: number, z: number, u: number, v: number) => {
    const h = groundHeightAt(x, z, terrainConfig);
    positions.push(x, h, z);
    uvs.push(u, v);
    const hNorm = THREE.MathUtils.clamp(h / Math.max(0.1, elevation), 0, 1);
    if (hNorm < 0.38) {
      tmpColor.lerpColors(lowColor, midColor, hNorm / 0.38);
    } else {
      tmpColor.lerpColors(midColor, highColor, (hNorm - 0.38) / 0.62);
    }
    colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
  };

  // Center vertex (index 0)
  pushTerrainVertex(0, 0, 0.5, 0.5);

  for (let r = 1; r <= rings; r++) {
    const t = r / rings;
    const rad = t * radius;
    for (let s = 0; s < sectors; s++) {
      const ang = (s / sectors) * Math.PI * 2;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      pushTerrainVertex(x, z, 0.5 + (x / (radius * 2)), 0.5 + (z / (radius * 2)));
    }
  }

  // Center fan (CCW looking from +Y => outward normal +Y)
  for (let s = 0; s < sectors; s++) {
    const next = (s + 1) % sectors;
    indices.push(0, 1 + next, 1 + s);
  }
  // Concentric quad rings (CCW looking from +Y)
  for (let r = 1; r < rings; r++) {
    const innerBase = 1 + (r - 1) * sectors;
    const outerBase = 1 + r * sectors;
    for (let s = 0; s < sectors; s++) {
      const next = (s + 1) % sectors;
      const i0 = innerBase + s;
      const i1 = innerBase + next;
      const o0 = outerBase + s;
      const o1 = outerBase + next;
      indices.push(i0, i1, o1, i0, o1, o0);
    }
  }

  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  terrainGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  terrainGeo.setIndex(indices);
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.06,
    flatShading: false,
  });
  disposables.push(terrainGeo, terrainMat);

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.name = 'Biome_HeightfieldOutcrop';
  terrainMesh.castShadow = true;
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // 2. Animated Caustic Water Basin Plane (offset safely above floor y = 0.02)
  const causticTex = createCausticWaterTexture(recipe.materialParams.accentColor);
  const waterGeo = new THREE.CircleGeometry(radius * 0.72, 36);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(recipe.materialParams.accentColor).lerp(new THREE.Color('#38b6cc'), 0.45),
    map: causticTex,
    roughness: 0.09,
    metalness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.82,
    envMapIntensity: 1.5,
  });
  disposables.push(causticTex, waterGeo, waterMat);

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.name = 'Biome_CausticWaterBasin';
  waterMesh.position.y = Math.max(0.03, waterLevel);
  waterMesh.receiveShadow = true;
  root.add(waterMesh);

  // 3. Deterministically Hashed Basalt Rock Formations (InstancedMesh, det > 0)
  const rockGeo = new THREE.DodecahedronGeometry(0.11, 1);
  const rPos = rockGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < rPos.count; i++) {
    const vx = rPos.getX(i);
    const vy = rPos.getY(i);
    const vz = rPos.getZ(i);
    const k = `${Math.round(vx * 30)}_${Math.round(vy * 30)}_${Math.round(vz * 30)}`;
    const s = 0.82 + hash01(`rk_${k}`, seed) * 0.38;
    rPos.setXYZ(i, vx * s, vy * s * 0.75, vz * s);
  }
  rockGeo.computeVertexNormals();
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.12,
  });
  disposables.push(rockGeo, rockMat);

  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  disposables.push(rockInst);
  rockInst.name = 'Biome_BasaltBoulders';
  const dummy = new THREE.Object3D();
  const baseRockColor = new THREE.Color('#3c424b');

  for (let i = 0; i < rockCount; i++) {
    const ang = (i / rockCount) * Math.PI * 2 + hashRange(`ra_${i}`, seed, -0.25, 0.25);
    const dist = radius * hashRange(`rd_${i}`, seed, 0.34, 0.76);
    const rx = Math.cos(ang) * dist;
    const rz = Math.sin(ang) * dist;
    const ry = groundHeightAt(rx, rz, terrainConfig);
    const sc = hashRange(`rs_${i}`, seed, 0.65, 1.45);
    dummy.position.set(rx, Math.max(0.03, ry + 0.02 * sc), rz);
    dummy.rotation.set(
      hashRange(`rrx_${i}`, seed, -0.4, 0.4),
      hashRange(`rry_${i}`, seed, 0, Math.PI * 2),
      hashRange(`rrz_${i}`, seed, -0.4, 0.4),
    );
    dummy.scale.set(sc * 1.1, sc * 0.85, sc);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
    tmpColor.copy(baseRockColor).offsetHSL(0, 0, hashSigned(`rc_${i}`, seed) * 0.08);
    rockInst.setColorAt(i, tmpColor);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  root.add(rockInst);

  // 4. Deterministically Hashed InstancedMesh Moss / Grass Blades (with det > 0 Mirrored Geometry!)
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.014, 0);
  bladeShape.quadraticCurveTo(-0.01, 0.065, 0.012, 0.13);
  bladeShape.quadraticCurveTo(0.02, 0.055, 0.014, 0);
  bladeShape.closePath();

  const bladeGeoA = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.004, bevelEnabled: false });
  bladeGeoA.computeVertexNormals();
  const bladeGeoB = createMirroredGeometry(bladeGeoA);
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.65,
    metalness: 0.05,
  });
  disposables.push(bladeGeoA, bladeGeoB, foliageMat);

  const halfCount = Math.ceil(foliageDensity / 2);
  const grassA = new THREE.InstancedMesh(bladeGeoA, foliageMat, halfCount);
  const grassB = new THREE.InstancedMesh(bladeGeoB, foliageMat, halfCount);
  disposables.push(grassA, grassB);
  grassA.name = 'Biome_MossGrass_A';
  grassB.name = 'Biome_MossGrass_B';

  const mossTintBase = new THREE.Color('#5a8f49');
  let iA = 0;
  let iB = 0;

  for (let i = 0; i < foliageDensity; i++) {
    const ang = hashRange(`fa_${i}`, seed, 0, Math.PI * 2);
    const dist = radius * Math.sqrt(hashRange(`fd_${i}`, seed, 0.12, 0.78));
    const fx = Math.cos(ang) * dist;
    const fz = Math.sin(ang) * dist;
    const fy = groundHeightAt(fx, fz, terrainConfig);

    // Grow foliage above water level on terraced rim
    if (fy < waterLevel - 0.01) continue;

    const sc = hashRange(`fs_${i}`, seed, 0.85, 1.25);
    dummy.position.set(fx, fy - 0.005, fz);
    dummy.rotation.set(
      hashRange(`frx_${i}`, seed, -0.25, 0.25),
      hashRange(`fry_${i}`, seed, 0, Math.PI * 2),
      hashRange(`frz_${i}`, seed, -0.25, 0.25),
    );
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();

    tmpColor.copy(mossTintBase).offsetHSL(
      hashSigned(`fh_${i}`, seed) * 0.045,
      hashSigned(`fsat_${i}`, seed) * 0.08,
      hashSigned(`fl_${i}`, seed) * 0.1,
    );

    if (i % 2 === 0 && iA < halfCount) {
      grassA.setMatrixAt(iA, dummy.matrix);
      grassA.setColorAt(iA, tmpColor);
      iA++;
    } else if (iB < halfCount) {
      grassB.setMatrixAt(iB, dummy.matrix);
      grassB.setColorAt(iB, tmpColor);
      iB++;
    }
  }
  grassA.count = iA;
  grassB.count = iB;
  grassA.instanceMatrix.needsUpdate = true;
  grassB.instanceMatrix.needsUpdate = true;
  if (grassA.instanceColor) grassA.instanceColor.needsUpdate = true;
  if (grassB.instanceColor) grassB.instanceColor.needsUpdate = true;
  grassA.computeBoundingSphere();
  grassB.computeBoundingSphere();
  root.add(grassA, grassB);

  // 5. Thermal Updraft Rising Motes (InstancedMesh micro spheres so GLB stays valid & clean)
  const moteCount = 24;
  const moteGeo = new THREE.SphereGeometry(0.014, 8, 6);
  disposables.push(moteGeo);
  const moteInst = new THREE.InstancedMesh(moteGeo, materials.emissive, moteCount);
  disposables.push(moteInst);
  moteInst.name = 'Biome_ThermalUpdraftMotes';
  moteInst.userData.ignoreCollider = true;
  moteInst.frustumCulled = false;

  const moteSeeds = Array.from({ length: moteCount }, (_, i) => ({
    angle: hashRange(`ma_${i}`, seed, 0, Math.PI * 2),
    rad: hashRange(`mr_${i}`, seed, 0.06, radius * 0.42),
    phase: hash01(`mp_${i}`, seed),
    speed: hashRange(`ms_${i}`, seed, 0.18, 0.42),
  }));

  const updateMotes = (elapsed: number, wind: THREE.Vector3) => {
    for (let i = 0; i < moteCount; i++) {
      const m = moteSeeds[i];
      const u = (m.phase + elapsed * m.speed) % 1;
      const y = waterLevel + 0.05 + u * (elevation * 1.15);
      const swirl = m.angle + elapsed * 0.7 + u * 2.1;
      const x = Math.cos(swirl) * m.rad + wind.x * u * 0.18;
      const z = Math.sin(swirl) * m.rad + wind.z * u * 0.18;
      const s = Math.sin(u * Math.PI) * 1.15;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(Math.max(0.05, s));
      dummy.updateMatrix();
      moteInst.setMatrixAt(i, dummy.matrix);
    }
    moteInst.instanceMatrix.needsUpdate = true;
  };
  updateMotes(0, new THREE.Vector3());
  root.add(moteInst);

  return {
    root,
    terrainConfig,
    needsContinuousLoop: true,
    update: (_dt, elapsed, _explodeM, wind) => {
      causticTex.offset.x = (elapsed * 0.045) % 1;
      causticTex.offset.y = (elapsed * 0.032) % 1;
      waterMesh.position.y = Math.max(0.03, waterLevel + Math.sin(elapsed * 1.8) * 0.004);
      updateMotes(elapsed, wind);
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
};
