import * as THREE from 'three';
import { extrudePlanarFootprint } from '../utils/geometryMath';
import { FamilyGeneratorFn } from './types';

/**
 * Family 6: Procedural Material & Shader Forge
 * Dedicated look-dev calibration orb with Lathe plinth pedestal, true recessed
 * cavity aperture ring, concentric machined bezel rings, and inner emissive/optical core
 * showcasing real-time 512x512 3x3 Sobel normal + cavity roughness + AO synthesis.
 */
export const generateMaterialShaderForge: FamilyGeneratorFn = (recipe, materials) => {
  const root = new THREE.Group();
  root.name = 'Material_ShaderForge_Asset';

  const g = recipe.geometryParams;
  const orbRadius = g.orbRadius ?? 0.34;
  const ringCount = Math.max(1, Math.min(4, Math.round(g.ringCount ?? 2)));
  const cavityDepth = g.cavityDepth ?? 0.09;
  const detail = Math.max(16, Math.round(g.bevelDetail ?? 36));
  const plinthH = g.plinthHeight ?? 0.14;
  const spinRate = g.spinRate ?? 0.25;

  const disposables: Array<{ dispose: () => void }> = [];
  const tierRefs: Array<{ obj: THREE.Object3D; restPos: THREE.Vector3; explodeDir: THREE.Vector3 }> = [];
  const registerTier = (obj: THREE.Object3D, explodeDir: THREE.Vector3) => {
    tierRefs.push({ obj, restPos: obj.position.clone(), explodeDir });
  };

  // 1. Lathe-Turned Precision Calibration Pedestal Plinth
  const plinthPts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(orbRadius * 1.18, 0),
    new THREE.Vector2(orbRadius * 1.15, plinthH * 0.35),
    new THREE.Vector2(orbRadius * 0.92, plinthH * 0.58),
    new THREE.Vector2(orbRadius * 0.96, plinthH * 0.85),
    new THREE.Vector2(orbRadius * 0.78, plinthH),
    new THREE.Vector2(0.001, plinthH),
  ];
  const plinthGeo = new THREE.LatheGeometry(plinthPts, detail);
  plinthGeo.computeVertexNormals();
  disposables.push(plinthGeo);

  const plinth = new THREE.Mesh(plinthGeo, materials.secondary);
  plinth.name = 'ShaderForge_LathePlinth';
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  root.add(plinth);
  registerTier(plinth, new THREE.Vector3(0, -0.4, 0));

  // 2. Recessed Planar Ring Collar with true CW hole (det = +1)
  const collarOuter = new THREE.Shape();
  collarOuter.absarc(0, 0, orbRadius * 0.86, 0, Math.PI * 2, false);
  const collarHole = new THREE.Path();
  collarHole.absarc(0, 0, orbRadius * 0.54, 0, Math.PI * 2, true);
  collarOuter.holes.push(collarHole);

  const collarGeo = extrudePlanarFootprint(collarOuter, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 3,
  });
  disposables.push(collarGeo);
  const collar = new THREE.Mesh(collarGeo, materials.accent);
  collar.name = 'ShaderForge_BaseCollarRing';
  collar.position.y = plinthH + 0.004;
  collar.castShadow = true;
  root.add(collar);
  registerTier(collar, new THREE.Vector3(0, -0.1, 0));

  // 3. Rotating Calibration Orb Assembly
  const orbGroup = new THREE.Group();
  orbGroup.name = 'ShaderForge_CalibrationOrb';
  const orbCenterY = plinthH + orbRadius + 0.045;
  orbGroup.position.set(0, orbCenterY, 0);
  root.add(orbGroup);

  // Outer Hemispherical Shell (Primary Synthesized Material)
  const shellGeo = new THREE.SphereGeometry(orbRadius, detail, Math.round(detail * 0.75), 0, Math.PI * 2, 0, Math.PI * 0.84);
  shellGeo.rotateX(Math.PI * 0.12);
  disposables.push(shellGeo);
  const shellMesh = new THREE.Mesh(shellGeo, materials.primary);
  shellMesh.name = 'ShaderForge_PrimaryShell';
  shellMesh.castShadow = true;
  shellMesh.receiveShadow = true;
  orbGroup.add(shellMesh);
  registerTier(shellMesh, new THREE.Vector3(0, 0.55, 0));

  // Inner Contrasting Cavity Core (shows optical transmission, emissive heat, or metallic specular contrast)
  const innerR = Math.max(0.08, orbRadius - cavityDepth);
  const coreGeo = new THREE.IcosahedronGeometry(innerR * 0.78, 3);
  disposables.push(coreGeo);
  const coreMesh = new THREE.Mesh(
    coreGeo,
    recipe.materialParams.preset === 'emissive_oled' ? materials.emissive : materials.accent,
  );
  coreMesh.name = 'ShaderForge_InnerCore';
  coreMesh.castShadow = true;
  orbGroup.add(coreMesh);

  // Optical Glass Mid-Shell
  const glassGeo = new THREE.SphereGeometry(innerR * 0.96, 28, 20);
  disposables.push(glassGeo);
  const glassMesh = new THREE.Mesh(glassGeo, materials.glass);
  glassMesh.name = 'ShaderForge_OpticalLensLayer';
  glassMesh.renderOrder = 3;
  orbGroup.add(glassMesh);

  // Concentric Beveled Calibration Gimbal Rings
  for (let i = 0; i < ringCount; i++) {
    const rGeo = new THREE.TorusGeometry(orbRadius * (1.06 + i * 0.075), 0.014, 14, detail + 8);
    disposables.push(rGeo);
    const ring = new THREE.Mesh(rGeo, i % 2 === 0 ? materials.accent : materials.secondary);
    ring.name = `ShaderForge_CalibrationRing_${i}`;
    ring.rotation.x = Math.PI * 0.35 + i * 0.42;
    ring.rotation.y = i * 0.75;
    ring.castShadow = true;
    orbGroup.add(ring);
    registerTier(ring, new THREE.Vector3((i % 2 === 0 ? 1 : -1) * 0.4, 0.25 * (i + 1), 0));
  }

  // Faceted Material Specular Strip Bar mounted on front of plinth
  const barGeo = new THREE.BoxGeometry(orbRadius * 1.1, 0.04, 0.05);
  disposables.push(barGeo);
  const barMesh = new THREE.Mesh(barGeo, materials.primary);
  barMesh.name = 'ShaderForge_SpecularBar';
  barMesh.position.set(0, 0.045, orbRadius * 0.98);
  barMesh.castShadow = true;
  root.add(barMesh);
  registerTier(barMesh, new THREE.Vector3(0, 0, 0.65));

  let currentExplode = recipe.constructionTiers.explodeM;
  const applyExplode = (val: number) => {
    for (const t of tierRefs) {
      t.obj.position.copy(t.restPos).addScaledVector(t.explodeDir, val);
    }
  };
  applyExplode(currentExplode);

  return {
    root,
    needsContinuousLoop: spinRate > 0.01,
    update: (dt, elapsed, targetExplodeM) => {
      if (spinRate > 0.005) {
        orbGroup.rotation.y = elapsed * spinRate;
      }
      if (Math.abs(currentExplode - targetExplodeM) > 1e-4) {
        currentExplode = THREE.MathUtils.damp(currentExplode, targetExplodeM, 10, Math.min(dt, 0.05));
        applyExplode(currentExplode);
      }
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
};
