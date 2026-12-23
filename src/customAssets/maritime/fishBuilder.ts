import * as THREE from 'three';
import { GeneratedAssetHandle } from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe } from '../../types/recipe';
import {
  clamp,
  createFishSkinTexture,
  ensureOutwardWinding,
  groundGroupToZero,
} from './maritimeShared';

interface SpeciesSpec {
  name: string;
  lengthM: number;
  heightRatio: number;
  widthRatio: number;
  finColor: string;
  bellyHint: string;
  eyeIris: string;
  hasBill: boolean;
  hasSailDorsal: boolean;
  hasBarbels: boolean;
  swimSpeed: number;
  swimAmp: number;
  roughness: number;
  clearcoat: number;
  metalness: number;
}

const SPECIES_TABLE: SpeciesSpec[] = [
  {
    name: 'Rainbow Trout',
    lengthM: 0.62,
    heightRatio: 0.24,
    widthRatio: 0.125,
    finColor: '#9eb8a8',
    bellyHint: '#eff4f5',
    eyeIris: '#d6a43e',
    hasBill: false,
    hasSailDorsal: false,
    hasBarbels: false,
    swimSpeed: 3.4,
    swimAmp: 0.048,
    roughness: 0.22,
    clearcoat: 0.92,
    metalness: 0.28,
  },
  {
    name: 'Largemouth Bass',
    lengthM: 0.58,
    heightRatio: 0.31,
    widthRatio: 0.155,
    finColor: '#5c6e49',
    bellyHint: '#f1f2e6',
    eyeIris: '#c9882f',
    hasBill: false,
    hasSailDorsal: false,
    hasBarbels: false,
    swimSpeed: 2.6,
    swimAmp: 0.042,
    roughness: 0.26,
    clearcoat: 0.88,
    metalness: 0.22,
  },
  {
    name: 'Calico Koi',
    lengthM: 0.68,
    heightRatio: 0.26,
    widthRatio: 0.175,
    finColor: '#f5efe2',
    bellyHint: '#faf6ef',
    eyeIris: '#d99e32',
    hasBill: false,
    hasSailDorsal: false,
    hasBarbels: true,
    swimSpeed: 1.9,
    swimAmp: 0.056,
    roughness: 0.18,
    clearcoat: 0.95,
    metalness: 0.14,
  },
  {
    name: 'Blue Marlin',
    lengthM: 1.65,
    heightRatio: 0.19,
    widthRatio: 0.11,
    finColor: '#1b4f8c',
    bellyHint: '#f0f6fc',
    eyeIris: '#a5c8e8',
    hasBill: true,
    hasSailDorsal: true,
    hasBarbels: false,
    swimSpeed: 4.1,
    swimAmp: 0.068,
    roughness: 0.16,
    clearcoat: 0.96,
    metalness: 0.42,
  },
];

function buildFishBodyGeometry(
  lengthM: number,
  maxHalfH: number,
  maxHalfW: number,
  species: 0 | 1 | 2 | 3,
): THREE.BufferGeometry {
  const segZ = 28;
  const segRing = 18;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segZ; i++) {
    // s = 0 (nose at +lengthM/2) -> 1 (tail peduncle at -lengthM/2)
    const s = i / segZ;
    const z = (0.5 - s) * lengthM;

    // Anatomical teardrop fusiform profile
    let hScale: number;
    let wScale: number;
    if (s < 0.28) {
      const t = s / 0.28;
      hScale = Math.max(0.06, Math.pow(Math.sin(t * Math.PI * 0.5), species === 1 ? 0.62 : 0.72));
      wScale = Math.max(0.045, Math.pow(Math.sin(t * Math.PI * 0.5), species === 2 ? 0.58 : 0.74));
    } else {
      const t = (s - 0.28) / 0.72;
      hScale = Math.max(0.11, Math.pow(1 - t, species === 3 ? 1.08 : 0.92));
      wScale = Math.max(0.06, Math.pow(1 - t, 1.38));
    }

    const hh = maxHalfH * hScale;
    const hw = maxHalfW * wScale;
    const yArch = Math.sin(s * Math.PI) * maxHalfH * 0.08;

    for (let j = 0; j <= segRing; j++) {
      const u = j / segRing;
      const ang = u * Math.PI * 2;
      // Slight dorsal ridge sharpening & flatter belly on koi/bass
      const ca = Math.cos(ang); // +1 top (dorsal), -1 bottom (ventral)
      const sa = Math.sin(ang); // side X
      const dorsalFactor = ca > 0 ? 1.06 : 0.94;
      const x = sa * hw * (1 - 0.14 * ca * ca);
      const y = yArch + ca * hh * dorsalFactor;
      positions.push(x, y, z);
      // UV: horizontal along fish body, vertical from dorsal (0) to ventral (1)
      uvs.push(s, 0.5 - ca * 0.5);
    }
  }

  const stride = segRing + 1;
  for (let i = 0; i < segZ; i++) {
    for (let j = 0; j < segRing; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return ensureOutwardWinding(geo);
}

function buildFinGeometry(shape: THREE.Shape, thick = 0.004): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thick,
    bevelEnabled: false,
    curveSegments: 10,
  });
  geo.translate(0, 0, -thick * 0.5);
  // Orient side-profile sketch (x=+Z, y=+Y) onto +Z/-Z body plane with det=+1
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function buildFishSpeciesAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const root = new THREE.Group();
  root.name = 'TrophyFishSpecies';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const gp = recipe.geometryParams;
  const speciesIdx = Math.round(clamp(gp.species ?? 0, 0, 3)) as 0 | 1 | 2 | 3;
  const scaleFactor = clamp(gp.scale ?? 1.0, 0.55, 1.8);
  const swimActive = (gp.swim ?? 1) > 0.5;
  const spec = SPECIES_TABLE[speciesIdx];

  const lenM = spec.lengthM * scaleFactor;
  const halfH = lenM * spec.heightRatio * 0.5;
  const halfW = lenM * spec.widthRatio * 0.5;

  const skinTex = createFishSkinTexture(speciesIdx, recipe.seed);
  if (skinTex) track(skinTex);

  const skinMat = track(
    new THREE.MeshPhysicalMaterial({
      color: skinTex ? '#ffffff' : recipe.materialParams.baseColor,
      ...(skinTex ? { map: skinTex } : {}),
      roughness: spec.roughness,
      metalness: spec.metalness,
      clearcoat: spec.clearcoat,
      clearcoatRoughness: 0.12,
      iridescence: 0.45,
      iridescenceIOR: 1.38,
    }),
  );

  const finMat = track(
    new THREE.MeshPhysicalMaterial({
      color: spec.finColor,
      roughness: 0.36,
      metalness: 0.08,
      transparent: true,
      opacity: speciesIdx === 2 ? 0.82 : 0.88,
      side: THREE.DoubleSide,
    }),
  );

  const eyeBlackMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#0c0f14',
      roughness: 0.04,
      metalness: 0.08,
      clearcoat: 1.0,
    }),
  );
  const eyeIrisMat = track(
    new THREE.MeshStandardMaterial({
      color: spec.eyeIris,
      roughness: 0.25,
      metalness: 0.55,
    }),
  );
  const brassMat = track(
    new THREE.MeshStandardMaterial({ color: '#c49b46', roughness: 0.26, metalness: 0.88 }),
  );
  const baseWoodMat = track(
    new THREE.MeshPhysicalMaterial({ color: '#2b2019', roughness: 0.38, clearcoat: 0.4 }),
  );

  // Sleek low-profile museum display cradle grounded at y = 0
  const cradleGroup = new THREE.Group();
  cradleGroup.name = 'DisplayCradle';
  const baseW = Math.max(0.18, lenM * 0.24);
  const baseL = Math.max(0.28, lenM * 0.52);
  const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(baseW, 0.026, baseL)), baseWoodMat);
  plinth.position.y = 0.013;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  cradleGroup.add(plinth);

  const stemH = Math.max(0.16, halfH * 1.45);
  for (const sz of [-0.14, 0.12]) {
    const post = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.006, 0.008, stemH, 10)),
      brassMat,
    );
    post.position.set(0, 0.026 + stemH * 0.5, sz * lenM);
    cradleGroup.add(post);
  }
  root.add(cradleGroup);

  // Swimming Fish Assembly
  const fishPivot = new THREE.Group();
  fishPivot.name = 'FishBodyPivot';
  const fishY = 0.026 + stemH + halfH * 0.65;
  fishPivot.position.set(0, fishY, 0);
  root.add(fishPivot);

  const bodyGeo = track(buildFishBodyGeometry(lenM, halfH, halfW, speciesIdx));
  const restPos = new Float32Array((bodyGeo.getAttribute('position') as THREE.BufferAttribute).array);
  const bodyMesh = new THREE.Mesh(bodyGeo, skinMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  fishPivot.add(bodyMesh);

  // Tail (Caudal) Fin
  const tailShape = new THREE.Shape();
  const tailL = lenM * (speciesIdx === 3 ? 0.24 : speciesIdx === 2 ? 0.26 : 0.19);
  const tailH = halfH * (speciesIdx === 3 ? 1.95 : speciesIdx === 2 ? 1.35 : 1.15);
  if (speciesIdx === 3) {
    // Crescent pelagic marlin tail
    tailShape.moveTo(0, 0);
    tailShape.quadraticCurveTo(-tailL * 0.45, tailH * 0.72, -tailL, tailH);
    tailShape.quadraticCurveTo(-tailL * 0.36, tailH * 0.2, -tailL * 0.28, 0);
    tailShape.quadraticCurveTo(-tailL * 0.36, -tailH * 0.2, -tailL, -tailH);
    tailShape.quadraticCurveTo(-tailL * 0.45, -tailH * 0.72, 0, 0);
  } else {
    tailShape.moveTo(0, 0);
    tailShape.quadraticCurveTo(-tailL * 0.42, tailH * 0.65, -tailL, tailH * 0.86);
    tailShape.quadraticCurveTo(-tailL * 0.56, 0, -tailL, -tailH * 0.86);
    tailShape.quadraticCurveTo(-tailL * 0.42, -tailH * 0.65, 0, 0);
  }
  const tailGeo = track(buildFinGeometry(tailShape, 0.004 * scaleFactor));
  const tailFin = new THREE.Mesh(tailGeo, finMat);
  // Note: buildFinGeometry maps x_2d -> +Z, so tail going along -x_2d projects toward -Z!
  // Let's flip direction cleanly: negate X in shape? No, rotateY(-PI/2) sends +X -> +Z, so -X -> -Z!
  // That means tailShape with negative X extends cleanly toward stern (-Z)!
  tailFin.position.set(0, 0, -lenM * 0.48);
  tailFin.castShadow = true;
  fishPivot.add(tailFin);

  // Dorsal Fin
  const dorsalShape = new THREE.Shape();
  const dLen = lenM * (spec.hasSailDorsal ? 0.54 : 0.24);
  const dH = halfH * (spec.hasSailDorsal ? 1.55 : 0.72);
  dorsalShape.moveTo(0, 0);
  if (spec.hasSailDorsal) {
    dorsalShape.quadraticCurveTo(-dLen * 0.14, dH * 1.12, -dLen * 0.28, dH * 0.92);
    dorsalShape.quadraticCurveTo(-dLen * 0.58, dH * 0.28, -dLen, dH * 0.06);
  } else {
    dorsalShape.quadraticCurveTo(-dLen * 0.28, dH * 1.02, -dLen * 0.78, dH * 0.74);
    dorsalShape.lineTo(-dLen, 0);
  }
  dorsalShape.closePath();
  const dorsalFin = new THREE.Mesh(track(buildFinGeometry(dorsalShape, 0.004 * scaleFactor)), finMat);
  dorsalFin.position.set(0, halfH * 0.88, lenM * (spec.hasSailDorsal ? 0.24 : 0.04));
  dorsalFin.castShadow = true;
  fishPivot.add(dorsalFin);

  // Anal Fin
  const analShape = new THREE.Shape();
  analShape.moveTo(0, 0);
  analShape.quadraticCurveTo(-lenM * 0.08, -halfH * 0.56, -lenM * 0.16, -halfH * 0.2);
  analShape.closePath();
  const analFin = new THREE.Mesh(track(buildFinGeometry(analShape, 0.003 * scaleFactor)), finMat);
  analFin.position.set(0, -halfH * 0.62, -lenM * 0.18);
  fishPivot.add(analFin);

  // Paired Pectoral Fins (articulated for sculling!)
  const pecFins: THREE.Mesh[] = [];
  const pecShape = new THREE.Shape();
  const pLen = lenM * (speciesIdx === 2 ? 0.2 : 0.14);
  pecShape.moveTo(0, 0);
  pecShape.quadraticCurveTo(-pLen * 0.45, -pLen * 0.36, -pLen, -pLen * 0.2);
  pecShape.quadraticCurveTo(-pLen * 0.5, pLen * 0.16, 0, 0);
  const pecGeo = track(buildFinGeometry(pecShape, 0.003 * scaleFactor));
  for (const sx of [-1, 1]) {
    const fin = new THREE.Mesh(pecGeo, finMat);
    fin.position.set(sx * halfW * 0.86, -halfH * 0.22, lenM * 0.2);
    fin.rotation.y = sx * 0.55;
    fin.rotation.z = sx * -0.25;
    fishPivot.add(fin);
    pecFins.push(fin);
  }

  // Paired Glassy Eyes
  const eyeR = Math.max(0.011, halfH * 0.2);
  for (const sx of [-1, 1]) {
    const iris = new THREE.Mesh(track(new THREE.SphereGeometry(eyeR, 12, 10)), eyeIrisMat);
    iris.position.set(sx * halfW * 0.62, halfH * 0.24, lenM * 0.35);
    fishPivot.add(iris);
    const pupil = new THREE.Mesh(track(new THREE.SphereGeometry(eyeR * 0.62, 10, 8)), eyeBlackMat);
    pupil.position.set(sx * (halfW * 0.62 + eyeR * 0.48), halfH * 0.24, lenM * 0.355);
    fishPivot.add(pupil);
  }

  // Blue Marlin Sword/Spear Bill
  if (spec.hasBill) {
    const billLen = lenM * 0.28;
    const billGeo = track(new THREE.ConeGeometry(halfW * 0.16, billLen, 10));
    billGeo.rotateX(Math.PI * 0.5);
    const bill = new THREE.Mesh(billGeo, skinMat);
    bill.position.set(0, halfH * 0.04, lenM * 0.5 + billLen * 0.44);
    bill.castShadow = true;
    fishPivot.add(bill);
  }

  // Koi Barbels (whiskers)
  if (spec.hasBarbels) {
    for (const sx of [-1, 1]) {
      const bCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * halfW * 0.28, -halfH * 0.12, lenM * 0.47),
        new THREE.Vector3(sx * halfW * 0.58, -halfH * 0.26, lenM * 0.5),
        new THREE.Vector3(sx * halfW * 0.72, -halfH * 0.42, lenM * 0.46),
      ]);
      const bMesh = new THREE.Mesh(
        track(new THREE.TubeGeometry(bCurve, 10, 0.004 * scaleFactor, 6, false)),
        finMat,
      );
      fishPivot.add(bMesh);
    }
  }

  groundGroupToZero(root, true);

  const vrmAnchors = [
    {
      id: 'anchor_fish_carry',
      role: 'hand_grip_r' as const,
      position: [0, fishY + halfH * 0.1, 0] as [number, number, number],
      rotationEuler: [0, 0, 0] as [number, number, number],
      label: `Hold ${spec.name}`,
    },
    {
      id: 'anchor_fish_mouth',
      role: 'mouth_bite' as const,
      position: [0, fishY, lenM * 0.5] as [number, number, number],
      rotationEuler: [0, 0, 0] as [number, number, number],
      label: 'Hook / Line Bite Point',
    },
  ];

  return {
    root,
    vrmAnchors,
    needsContinuousLoop: swimActive,
    update: (_dt, elapsed, explodeM) => {
      const ex = clamp(explodeM, 0, 0.4);
      fishPivot.position.y = fishY + ex * 0.22;

      if (swimActive) {
        const posAttr = bodyGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const phase = elapsed * spec.swimSpeed;
        for (let i = 0; i < arr.length; i += 3) {
          const rx = restPos[i];
          const ry = restPos[i + 1];
          const rz = restPos[i + 2];
          // s = 0 at nose (+len/2) -> 1 at tail (-len/2)
          const s = clamp(0.5 - rz / lenM, 0, 1);
          const wave = Math.sin(phase - s * 4.4) * spec.swimAmp * Math.pow(s, 1.55) * scaleFactor;
          arr[i] = rx + wave;
          arr[i + 1] = ry;
          arr[i + 2] = rz;
        }
        posAttr.needsUpdate = true;
        bodyGeo.computeVertexNormals();

        // Sync tail fin tip wave & yaw cleanly
        const tailWave = Math.sin(phase - 4.4) * spec.swimAmp * scaleFactor;
        tailFin.position.x = tailWave;
        tailFin.rotation.y = Math.cos(phase - 4.6) * 0.34;
        pecFins.forEach((fin, idx) => {
          const sx = idx === 0 ? -1 : 1;
          fin.rotation.y = sx * (0.55 + Math.sin(elapsed * 2.8) * 0.22);
        });
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
