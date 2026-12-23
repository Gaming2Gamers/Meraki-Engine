import * as THREE from 'three';
import { createMirroredGeometry } from '../utils/geometryMath';
import { hash01 } from '../utils/hash';
import { CustomParametricAssetDefinition } from './types';

function createTireRubberTexture(seed: number, isSoftwareGl: boolean): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = isSoftwareGl ? 128 : 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#1d2025';
  ctx.fillRect(0, 0, size, size);

  // Subtle deterministic vulcanized rubber grain + micro circumferential mold lines
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    const moldLine = y % 16 === 0 ? 4 : 0;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const n = (hash01(`rub_${x}_${y}`, seed) - 0.5) * 14 + moldLine;
      d[idx] = Math.max(12, Math.min(58, 28 + n));
      d[idx + 1] = Math.max(13, Math.min(62, 31 + n));
      d[idx + 2] = Math.max(16, Math.min(68, 36 + n));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const TIRE_WHEEL_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'tire_wheel',
  shortLabel: 'Tire & Wheel',
  name: 'Parametric Tire & Forged Alloy Wheel',
  category: 'Automotive & Vehicles',
  description:
    'Parametric off-road / sport tire carcass with Lathe sidewall bulge, directional staggered chevron tread ribs, shoulder biters, forged alloy spokes, lug nuts, valve stem, and exploded ventilated brake rotor + caliper.',
  sliders: [
    {
      key: 'wheelStyle',
      label: 'Rim Style',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Forged' },
        { value: 1, label: 'Split-Y' },
        { value: 2, label: 'Beadlock' },
      ],
    },
    {
      key: 'sidewallStyle',
      label: 'Sidewall',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Blackwall' },
        { value: 1, label: 'White Ltr' },
        { value: 2, label: 'Redline' },
      ],
    },
    { key: 'outerRadius', label: 'Tire Outer Radius', min: 0.26, max: 0.56, step: 0.01, unit: 'm' },
    { key: 'tireWidth', label: 'Tread Width', min: 0.16, max: 0.44, step: 0.01, unit: 'm' },
    { key: 'rimRatio', label: 'Rim / Tire Ratio', min: 0.46, max: 0.74, step: 0.02 },
    { key: 'treadRibs', label: 'Tread Ribs / Pitch', min: 12, max: 40, step: 2 },
    { key: 'treadDepth', label: 'Tread Lug Depth', min: 0.004, max: 0.032, step: 0.002, unit: 'm' },
    { key: 'treadAngle', label: 'Chevron Angle', min: 0, max: 42, step: 2, unit: '°' },
    { key: 'spokeCount', label: 'Alloy Spokes', min: 5, max: 12, step: 1 },
    { key: 'sidewallBulge', label: 'Sidewall Bulge', min: 0.005, max: 0.055, step: 0.005, unit: 'm' },
  ],
  presets: [
    {
      id: 'tire_mud_terrain',
      label: 'All-Terrain Mud Tire',
      recipe: {
        version: '1.0.0',
        name: 'Meraki All-Terrain Tire & Wheel',
        seed: 5510,
        family: 'custom_asset',
        customAssetId: 'tire_wheel',
        presetId: 'tire_mud_terrain',
        geometryParams: {
          outerRadius: 0.41,
          tireWidth: 0.29,
          rimRatio: 0.56,
          treadRibs: 24,
          treadDepth: 0.022,
          treadAngle: 22,
          spokeCount: 6,
          sidewallBulge: 0.026,
        },
        constructionTiers: {
          explodeM: 0.0,
          wallThicknessM: 0.022,
          showInternalFrame: true,
          hallmarkDeboss: true,
        },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#8d96a3',
          accentColor: '#e59a38',
          roughness: 0.24,
          metalness: 0.88,
          clearcoat: 0.45,
          normalStrength: 0.72,
          wear: 0.24,
          emissiveIntensity: 0.12,
          patternScale: 3.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.008, autoGround: true },
        physicsParams: { massKg: 26.5, friction: 0.92, restitution: 0.46, windStrength: 0.0, damping: 0.22 },
        audioParams: { profile: 'hollow_wood', baseFreqHz: 112, resonance: 0.48, decaySec: 0.36 },
        vrmAnchors: [
          { id: 'grip_left', role: 'hand_grip_l', position: [-0.43, 0.43, 0], rotationEuler: [0, 0, Math.PI / 2] },
          { id: 'grip_right', role: 'hand_grip_r', position: [0.43, 0.43, 0], rotationEuler: [0, 0, -Math.PI / 2] },
        ],
      },
    },
    {
      id: 'tire_track_sport',
      label: 'Low-Profile Track Wheel',
      recipe: {
        version: '1.0.0',
        name: 'Meraki Forged Track Sport Tire',
        seed: 8804,
        family: 'custom_asset',
        customAssetId: 'tire_wheel',
        presetId: 'tire_track_sport',
        geometryParams: {
          outerRadius: 0.35,
          tireWidth: 0.31,
          rimRatio: 0.72,
          treadRibs: 32,
          treadDepth: 0.008,
          treadAngle: 12,
          spokeCount: 10,
          sidewallBulge: 0.01,
        },
        constructionTiers: {
          explodeM: 0.0,
          wallThicknessM: 0.018,
          showInternalFrame: true,
          hallmarkDeboss: true,
        },
        materialParams: {
          preset: 'thin_film_chrome',
          baseColor: '#d0d7e2',
          accentColor: '#e03e3e',
          roughness: 0.14,
          metalness: 0.96,
          clearcoat: 0.85,
          normalStrength: 0.45,
          wear: 0.1,
          emissiveIntensity: 0.08,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.006, autoGround: true },
        physicsParams: { massKg: 19.0, friction: 0.96, restitution: 0.38, windStrength: 0.0, damping: 0.24 },
        audioParams: { profile: 'hollow_wood', baseFreqHz: 138, resonance: 0.44, decaySec: 0.3 },
        vrmAnchors: [
          { id: 'grip_left', role: 'hand_grip_l', position: [-0.36, 0.36, 0], rotationEuler: [0, 0, Math.PI / 2] },
          { id: 'grip_right', role: 'hand_grip_r', position: [0.36, 0.36, 0], rotationEuler: [0, 0, -Math.PI / 2] },
        ],
      },
    },
    {
      id: 'tire_heavy_crawler',
      label: 'Heavy Crawler Wheel',
      recipe: {
        version: '1.0.0',
        name: 'Meraki Heavy Crawler Tire',
        seed: 2049,
        family: 'custom_asset',
        customAssetId: 'tire_wheel',
        presetId: 'tire_heavy_crawler',
        geometryParams: {
          outerRadius: 0.5,
          tireWidth: 0.38,
          rimRatio: 0.48,
          treadRibs: 16,
          treadDepth: 0.03,
          treadAngle: 30,
          spokeCount: 5,
          sidewallBulge: 0.038,
        },
        constructionTiers: {
          explodeM: 0.0,
          wallThicknessM: 0.028,
          showInternalFrame: true,
          hallmarkDeboss: true,
        },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#2a3038',
          accentColor: '#f0b649',
          roughness: 0.32,
          metalness: 0.65,
          clearcoat: 0.55,
          normalStrength: 0.85,
          wear: 0.4,
          emissiveIntensity: 0.15,
          patternScale: 3.4,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.01, autoGround: true },
        physicsParams: { massKg: 48.0, friction: 0.95, restitution: 0.42, windStrength: 0.0, damping: 0.26 },
        audioParams: { profile: 'hollow_wood', baseFreqHz: 88, resonance: 0.55, decaySec: 0.45 },
        vrmAnchors: [
          { id: 'grip_left', role: 'hand_grip_l', position: [-0.52, 0.52, 0], rotationEuler: [0, 0, Math.PI / 2] },
          { id: 'grip_right', role: 'hand_grip_r', position: [0.52, 0.52, 0], rotationEuler: [0, 0, -Math.PI / 2] },
        ],
      },
    },
    {
      id: 'tire_baja_beadlock',
      label: 'Baja 37" Beadlock',
      recipe: {
        version: '1.0.0',
        name: 'Baja 37" CNC Beadlock Mud-Terrain Wheel',
        seed: 3717,
        family: 'custom_asset',
        customAssetId: 'tire_wheel',
        presetId: 'tire_baja_beadlock',
        geometryParams: {
          wheelStyle: 2,
          sidewallStyle: 1,
          outerRadius: 0.47,
          tireWidth: 0.34,
          rimRatio: 0.5,
          treadRibs: 20,
          treadDepth: 0.028,
          treadAngle: 28,
          spokeCount: 6,
          sidewallBulge: 0.032,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.026, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#2c323c',
          accentColor: '#e59a38',
          roughness: 0.28,
          metalness: 0.88,
          clearcoat: 0.35,
          normalStrength: 0.72,
          wear: 0.28,
          emissiveIntensity: 0.08,
          patternScale: 3.4,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.008, autoGround: true },
        physicsParams: { massKg: 38.5, friction: 0.96, restitution: 0.44, windStrength: 0, damping: 0.25 },
        audioParams: { profile: 'hollow_wood', baseFreqHz: 94, resonance: 0.52, decaySec: 0.4 },
        vrmAnchors: [
          { id: 'grip_left', role: 'hand_grip_l', position: [-0.48, 0.48, 0], rotationEuler: [0, 0, Math.PI / 2] },
          { id: 'grip_right', role: 'hand_grip_r', position: [0.48, 0.48, 0], rotationEuler: [0, 0, -Math.PI / 2] },
        ],
      },
    },
  ],

  generate: (recipe, materials, isSoftwareGl) => {
    const root = new THREE.Group();
    root.name = 'Custom_TireWheel_Asset';

    const g = recipe.geometryParams;
    const outerRadius = THREE.MathUtils.clamp(g.outerRadius ?? 0.41, 0.24, 0.65);
    const tireWidth = THREE.MathUtils.clamp(g.tireWidth ?? 0.29, 0.14, 0.5);
    const rimRatio = THREE.MathUtils.clamp(g.rimRatio ?? 0.56, 0.42, 0.78);
    const treadRibs = Math.max(10, Math.min(48, Math.round(g.treadRibs ?? 24)));
    const treadDepth = THREE.MathUtils.clamp(g.treadDepth ?? 0.022, 0.003, 0.036);
    const treadAngleRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(g.treadAngle ?? 22, 0, 42));
    const spokeCount = Math.max(4, Math.min(14, Math.round(g.spokeCount ?? 6)));
    const sidewallBulge = THREE.MathUtils.clamp(g.sidewallBulge ?? 0.026, 0.004, 0.055);
    const wheelStyle = Math.max(0, Math.min(2, Math.round(g.wheelStyle ?? 0)));
    const sidewallStyle = Math.max(0, Math.min(2, Math.round(g.sidewallStyle ?? 0)));
    const seed = recipe.seed;

    const rimRadius = outerRadius * rimRatio;
    const carcassRadius = outerRadius - treadDepth * 0.65;
    const halfW = tireWidth * 0.5;
    const bulgeW = halfW + sidewallBulge;
    const centerY = outerRadius + treadDepth * 0.35;

    const disposables: Array<{ dispose: () => void }> = [];

    // Dedicated vulcanized rubber PBR material for the tire carcass & lugs
    const rubberTex = createTireRubberTexture(seed, isSoftwareGl);
    const rubberMat = new THREE.MeshStandardMaterial({
      color: 0x202329,
      ...(rubberTex ? { map: rubberTex } : {}),
      roughness: 0.84,
      metalness: 0.04,
    });
    const treadRubberMat = new THREE.MeshStandardMaterial({
      color: 0x181b20,
      map: rubberTex,
      roughness: 0.78,
      metalness: 0.06,
    });
    const rotorMat = new THREE.MeshStandardMaterial({
      color: 0xa6aeb8,
      roughness: 0.34,
      metalness: 0.92,
    });
    const whiteLetterMat = new THREE.MeshStandardMaterial({ color: 0xeff2f7, roughness: 0.65, metalness: 0.04 });
    const redStripeMat = new THREE.MeshStandardMaterial({ color: 0xd92626, roughness: 0.35, metalness: 0.1 });
    const chromeBoltMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.15, metalness: 0.98 });
    if (rubberTex) disposables.push(rubberTex);
    disposables.push(rubberMat, treadRubberMat, rotorMat, whiteLetterMat, redStripeMat, chromeBoltMat);

    // Master rotating wheel assembly group (`tire_wheel_spin`) for live Bench Spin & Three.js Port
    const wheelSpinGroup = new THREE.Group();
    wheelSpinGroup.name = 'tire_wheel_spin';
    wheelSpinGroup.position.y = centerY;
    root.add(wheelSpinGroup);

    // =========================================================================
    // TIER 0: VULCANIZED TIRE CARCASS + DIRECTIONAL CHEVRON TREAD RIBS + BITERS
    // =========================================================================
    const tireTier = new THREE.Group();
    tireTier.name = 'Tier0_TireCarcassAndTread';

    const radialSegs = isSoftwareGl ? 40 : 60;
    const rMid = (rimRadius + carcassRadius) * 0.5;
    const rShoulder = carcassRadius - (carcassRadius - rimRadius) * 0.14;

    // Closed CCW profile in (radius, axialY) plane => outward normals (+r on outer crown, -r on inner bead)
    const carcassPts: THREE.Vector2[] = [
      new THREE.Vector2(rimRadius - 0.004, -halfW * 0.86),
      new THREE.Vector2(rimRadius + 0.012, -halfW * 0.92),
      new THREE.Vector2(rMid, -bulgeW),
      new THREE.Vector2(rShoulder, -halfW * 0.97),
      new THREE.Vector2(carcassRadius, -halfW * 0.78),
      new THREE.Vector2(carcassRadius + 0.004, -halfW * 0.25),
      new THREE.Vector2(carcassRadius + 0.004, halfW * 0.25),
      new THREE.Vector2(carcassRadius, halfW * 0.78),
      new THREE.Vector2(rShoulder, halfW * 0.97),
      new THREE.Vector2(rMid, bulgeW),
      new THREE.Vector2(rimRadius + 0.012, halfW * 0.92),
      new THREE.Vector2(rimRadius - 0.004, halfW * 0.86),
      new THREE.Vector2(rimRadius - 0.004, -halfW * 0.86),
    ];
    const carcassGeo = new THREE.LatheGeometry(carcassPts, radialSegs);
    carcassGeo.rotateX(Math.PI / 2); // +Y axial -> +Z wheel axle (det = +1)
    carcassGeo.computeVertexNormals();
    disposables.push(carcassGeo);

    const carcassMesh = new THREE.Mesh(carcassGeo, rubberMat);
    carcassMesh.name = 'Tire_Carcass';
    carcassMesh.castShadow = true;
    carcassMesh.receiveShadow = true;
    tireTier.add(carcassMesh);

    // Molded sidewall concentric rim-protector ribs on both sides
    const ringGeo = new THREE.TorusGeometry(rimRadius + (carcassRadius - rimRadius) * 0.32, 0.0045, 8, radialSegs);
    disposables.push(ringGeo);
    for (const sz of [-1, 1]) {
      const sideRing = new THREE.Mesh(ringGeo, treadRubberMat);
      sideRing.position.z = sz * (bulgeW - 0.004);
      tireTier.add(sideRing);
    }

    // Center circumferential drainage rib
    const centerRibW = tireWidth * 0.14;
    const centerRibPts: THREE.Vector2[] = [
      new THREE.Vector2(carcassRadius - 0.002, -centerRibW * 0.5),
      new THREE.Vector2(carcassRadius + treadDepth * 0.82, -centerRibW * 0.38),
      new THREE.Vector2(carcassRadius + treadDepth * 0.82, centerRibW * 0.38),
      new THREE.Vector2(carcassRadius - 0.002, centerRibW * 0.5),
    ];
    const centerRibGeo = new THREE.LatheGeometry(centerRibPts, radialSegs);
    centerRibGeo.rotateX(Math.PI / 2);
    centerRibGeo.computeVertexNormals();
    disposables.push(centerRibGeo);
    const centerRibMesh = new THREE.Mesh(centerRibGeo, treadRubberMat);
    centerRibMesh.name = 'Tire_CenterRib';
    centerRibMesh.castShadow = true;
    tireTier.add(centerRibMesh);

    // Directional staggered chevron tread lugs (Left + det>0 Mirrored Right via InstancedMesh)
    const arcStep = (Math.PI * 2 * carcassRadius) / treadRibs;
    const lugLen = Math.min(arcStep * 0.64, 0.085);
    const lugSpanZ = tireWidth * 0.34;
    const skew = Math.tan(treadAngleRad) * (lugSpanZ * 0.42);

    const lugShape = new THREE.Shape();
    lugShape.moveTo(-lugLen * 0.45, -lugSpanZ * 0.5);
    lugShape.lineTo(lugLen * 0.45, -lugSpanZ * 0.5);
    lugShape.lineTo(lugLen * 0.45 + skew, lugSpanZ * 0.5);
    lugShape.lineTo(-lugLen * 0.45 + skew, lugSpanZ * 0.5);
    lugShape.closePath();

    const lugExtrudeDepth = Math.max(0.003, treadDepth * 0.92);
    const lugBevel = Math.min(0.0035, lugExtrudeDepth * 0.25);
    const lugGeoLeft = new THREE.ExtrudeGeometry(lugShape, {
      depth: lugExtrudeDepth,
      bevelEnabled: true,
      bevelThickness: lugBevel,
      bevelSize: lugBevel,
      bevelSegments: 1,
    });
    // Map extrude depth (+Z in 2D shape space) to +Y radial outward, shape X to circumferential tangent, shape Y to axial Z
    lugGeoLeft.rotateX(-Math.PI / 2);
    lugGeoLeft.computeVertexNormals();
    const lugGeoRight = createMirroredGeometry(lugGeoLeft);
    disposables.push(lugGeoLeft, lugGeoRight);

    const lugsLeft = new THREE.InstancedMesh(lugGeoLeft, treadRubberMat, treadRibs);
    const lugsRight = new THREE.InstancedMesh(lugGeoRight, treadRubberMat, treadRibs);
    lugsLeft.name = 'Tire_TreadLugs_Left';
    lugsRight.name = 'Tire_TreadLugs_Right';
    lugsLeft.castShadow = true;
    lugsRight.castShadow = true;

    const dummy = new THREE.Object3D();
    const lateralOffset = centerRibW * 0.55 + lugSpanZ * 0.52;

    for (let i = 0; i < treadRibs; i++) {
      // Left chevron lug
      const angL = (i / treadRibs) * Math.PI * 2;
      const rPlace = carcassRadius - 0.003;
      dummy.position.set(Math.cos(angL) * rPlace, Math.sin(angL) * rPlace, -lateralOffset);
      dummy.rotation.set(0, 0, angL - Math.PI / 2);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lugsLeft.setMatrixAt(i, dummy.matrix);

      // Right staggered lug (half-pitch offset for realistic noise-canceling tread)
      const angR = ((i + 0.5) / treadRibs) * Math.PI * 2;
      dummy.position.set(Math.cos(angR) * rPlace, Math.sin(angR) * rPlace, lateralOffset);
      dummy.rotation.set(0, 0, angR - Math.PI / 2);
      dummy.updateMatrix();
      lugsRight.setMatrixAt(i, dummy.matrix);
    }
    lugsLeft.instanceMatrix.needsUpdate = true;
    lugsRight.instanceMatrix.needsUpdate = true;
    lugsLeft.computeBoundingSphere();
    lugsRight.computeBoundingSphere();
    tireTier.add(lugsLeft, lugsRight);

    // Sidewall shoulder bite lugs (scale with treadDepth so mud tires look beefy & slicks stay clean)
    if (treadDepth >= 0.012) {
      const biterGeo = new THREE.BoxGeometry(lugLen * 0.62, (carcassRadius - rimRadius) * 0.24, treadDepth * 0.65);
      disposables.push(biterGeo);
      const biterInst = new THREE.InstancedMesh(biterGeo, treadRubberMat, treadRibs * 2);
      biterInst.name = 'Tire_SidewallBiters';
      const biterR = rShoulder - (carcassRadius - rimRadius) * 0.06;
      let bi = 0;
      for (let i = 0; i < treadRibs; i++) {
        for (const sz of [-1, 1]) {
          const ang = ((i + (sz > 0 ? 0.5 : 0)) / treadRibs) * Math.PI * 2;
          dummy.position.set(Math.cos(ang) * biterR, Math.sin(ang) * biterR, sz * (halfW * 0.96 + sidewallBulge * 0.25));
          dummy.rotation.set(0, 0, ang - Math.PI / 2);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          biterInst.setMatrixAt(bi++, dummy.matrix);
        }
      }
      biterInst.instanceMatrix.needsUpdate = true;
      biterInst.computeBoundingSphere();
      tireTier.add(biterInst);
    }

    // Enthusiast Sidewall Treatments: Raised White Motorsport Lettering OR Red Track Pinstripe
    if (sidewallStyle === 1) {
      const letterR = rimRadius + (carcassRadius - rimRadius) * 0.52;
      const letterH = Math.max(0.012, (carcassRadius - rimRadius) * 0.16);
      const blockGeo = new THREE.BoxGeometry(letterH * 0.72, letterH, 0.004);
      disposables.push(blockGeo);
      const letterCount = 18;
      const letterInst = new THREE.InstancedMesh(blockGeo, whiteLetterMat, letterCount * 2);
      let li = 0;
      for (const arcOffset of [0.35, Math.PI + 0.35]) {
        for (let k = 0; k < 9; k++) {
          const ang = arcOffset + (k - 4) * 0.145;
          for (const sz of [-1, 1]) {
            dummy.position.set(Math.cos(ang) * letterR, Math.sin(ang) * letterR, sz * (bulgeW + 0.001));
            dummy.rotation.set(0, 0, ang - Math.PI / 2);
            dummy.scale.set(k === 4 ? 0.4 : 1, 1, 1);
            dummy.updateMatrix();
            letterInst.setMatrixAt(li++, dummy.matrix);
          }
        }
      }
      letterInst.instanceMatrix.needsUpdate = true;
      tireTier.add(letterInst);
    } else if (sidewallStyle === 2) {
      const stripeGeo = new THREE.TorusGeometry(rimRadius + (carcassRadius - rimRadius) * 0.46, 0.005, 8, radialSegs);
      disposables.push(stripeGeo);
      for (const sz of [-1, 1]) {
        const stripe = new THREE.Mesh(stripeGeo, redStripeMat);
        stripe.position.z = sz * (bulgeW - 0.001);
        tireTier.add(stripe);
      }
    }

    wheelSpinGroup.add(tireTier);

    // =========================================================================
    // TIER 1: FORGED ALLOY RIM BARREL, SPOKES, BEADLOCK RING, LUG NUTS & VALVE STEM
    // =========================================================================
    const rimTier = new THREE.Group();
    rimTier.name = 'Tier1_ForgedAlloyRim';

    const rimHalfW = halfW * 0.88;
    const barrelPts: THREE.Vector2[] = [
      new THREE.Vector2(rimRadius - 0.018, -rimHalfW),
      new THREE.Vector2(rimRadius + 0.008, -rimHalfW),
      new THREE.Vector2(rimRadius + 0.008, -rimHalfW + 0.016),
      new THREE.Vector2(rimRadius - 0.008, -rimHalfW + 0.028),
      new THREE.Vector2(rimRadius - 0.008, rimHalfW - 0.028),
      new THREE.Vector2(rimRadius + 0.008, rimHalfW - 0.016),
      new THREE.Vector2(rimRadius + 0.008, rimHalfW),
      new THREE.Vector2(rimRadius - 0.018, rimHalfW),
      new THREE.Vector2(rimRadius - 0.024, rimHalfW * 0.55),
      new THREE.Vector2(rimRadius - 0.024, -rimHalfW * 0.55),
      new THREE.Vector2(rimRadius - 0.018, -rimHalfW),
    ];
    const barrelGeo = new THREE.LatheGeometry(barrelPts, radialSegs);
    barrelGeo.rotateX(Math.PI / 2);
    barrelGeo.computeVertexNormals();
    disposables.push(barrelGeo);

    const barrelMesh = new THREE.Mesh(barrelGeo, materials.primary);
    barrelMesh.name = 'Rim_ForgedBarrel';
    barrelMesh.castShadow = true;
    barrelMesh.receiveShadow = true;
    rimTier.add(barrelMesh);

    // Center hub boss with recessed lug pocket
    const hubR = rimRadius * 0.34;
    const hubGeo = new THREE.CylinderGeometry(hubR, hubR * 1.08, rimHalfW * 0.52, 24);
    hubGeo.rotateX(Math.PI / 2);
    const capGeo = new THREE.CylinderGeometry(hubR * 0.42, hubR * 0.48, 0.018, 20);
    capGeo.rotateX(Math.PI / 2);
    disposables.push(hubGeo, capGeo);

    const hubMesh = new THREE.Mesh(hubGeo, materials.primary);
    hubMesh.position.z = rimHalfW * 0.38;
    hubMesh.castShadow = true;
    rimTier.add(hubMesh);

    const capMesh = new THREE.Mesh(capGeo, materials.accent);
    capMesh.position.z = rimHalfW * 0.65;
    rimTier.add(capMesh);

    // Sculpted beveled alloy spokes (det = +1 ExtrudeGeometry)
    const spokeLen = rimRadius - hubR * 0.72;
    const spokeBaseW = Math.min(0.056, (Math.PI * 2 * hubR) / (spokeCount * 1.75));
    const spokeTipW = spokeBaseW * 0.68;
    const spokeShape = new THREE.Shape();
    spokeShape.moveTo(-spokeBaseW * 0.5, 0);
    spokeShape.lineTo(spokeBaseW * 0.5, 0);
    spokeShape.lineTo(spokeTipW * 0.5, spokeLen);
    spokeShape.lineTo(-spokeTipW * 0.5, spokeLen);
    spokeShape.closePath();

    const spokeDepth = 0.022;
    const spokeGeo = new THREE.ExtrudeGeometry(spokeShape, {
      depth: spokeDepth,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    spokeGeo.translate(0, hubR * 0.68, -spokeDepth * 0.5);
    spokeGeo.computeVertexNormals();
    disposables.push(spokeGeo);

    if (wheelStyle === 1) {
      // Split-Y Motorsport Forged Mesh Spokes (paired angled twin branches per spoke)
      const splitSpokeGeo = spokeGeo.clone();
      splitSpokeGeo.scale(0.56, 1.02, 0.92);
      disposables.push(splitSpokeGeo);
      for (let i = 0; i < spokeCount; i++) {
        const ang = (i / spokeCount) * Math.PI * 2;
        for (const sgn of [-1, 1]) {
          const sp = new THREE.Mesh(splitSpokeGeo, materials.primary);
          sp.rotation.z = ang + sgn * 0.11;
          sp.position.z = rimHalfW * 0.54;
          sp.castShadow = true;
          rimTier.add(sp);
        }
      }
    } else {
      for (let i = 0; i < spokeCount; i++) {
        const ang = (i / spokeCount) * Math.PI * 2;
        const spoke = new THREE.Mesh(spokeGeo, materials.primary);
        spoke.rotation.z = ang;
        spoke.position.z = rimHalfW * 0.54;
        spoke.castShadow = true;
        spoke.receiveShadow = true;
        rimTier.add(spoke);
      }
    }

    // True CNC Beadlock Ring + 20 Recessed Stainless Perimeter Hex Bolts!
    if (wheelStyle === 2) {
      const blShape = new THREE.Shape();
      blShape.absarc(0, 0, rimRadius + 0.011, 0, Math.PI * 2, false);
      const blHole = new THREE.Path();
      blHole.absarc(0, 0, rimRadius - 0.022, 0, Math.PI * 2, true);
      blShape.holes.push(blHole);
      const blGeo = new THREE.ExtrudeGeometry(blShape, {
        depth: 0.012,
        bevelEnabled: true,
        bevelThickness: 0.002,
        bevelSize: 0.002,
        bevelSegments: 1,
        curveSegments: isSoftwareGl ? 28 : 40,
      });
      blGeo.computeVertexNormals();
      const blBoltGeo = new THREE.CylinderGeometry(0.0052, 0.0052, 0.016, 6);
      blBoltGeo.rotateX(Math.PI / 2);
      disposables.push(blGeo, blBoltGeo);

      const blRing = new THREE.Mesh(blGeo, materials.accent);
      blRing.name = 'Rim_CNCBeadlockRing';
      blRing.position.z = rimHalfW - 0.002;
      blRing.castShadow = true;
      rimTier.add(blRing);

      const blBolts = 20;
      const blBoltInst = new THREE.InstancedMesh(blBoltGeo, chromeBoltMat, blBolts);
      const boltR = rimRadius - 0.006;
      for (let i = 0; i < blBolts; i++) {
        const a = (i / blBolts) * Math.PI * 2;
        dummy.position.set(Math.cos(a) * boltR, Math.sin(a) * boltR, rimHalfW + 0.01);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        blBoltInst.setMatrixAt(i, dummy.matrix);
      }
      blBoltInst.instanceMatrix.needsUpdate = true;
      rimTier.add(blBoltInst);
    }

    // Hexagonal lug nuts (InstancedMesh so draw-calls stay tight even with Beadlock + Split-Y!)
    const lugCount = spokeCount % 2 === 0 ? 6 : 5;
    const lugNutGeo = new THREE.CylinderGeometry(0.011, 0.012, 0.022, 6);
    lugNutGeo.rotateX(Math.PI / 2);
    disposables.push(lugNutGeo);
    const lugInst = new THREE.InstancedMesh(lugNutGeo, materials.accent, lugCount);
    for (let i = 0; i < lugCount; i++) {
      const ang = (i / lugCount) * Math.PI * 2 + Math.PI / lugCount;
      dummy.position.set(Math.cos(ang) * hubR * 0.68, Math.sin(ang) * hubR * 0.68, rimHalfW * 0.64);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lugInst.setMatrixAt(i, dummy.matrix);
    }
    lugInst.instanceMatrix.needsUpdate = true;
    rimTier.add(lugInst);

    // Brass Schrader valve stem mounted cleanly inside rim lip
    const valveGeo = new THREE.CylinderGeometry(0.004, 0.005, 0.026, 10);
    disposables.push(valveGeo);
    const valveStem = new THREE.Mesh(valveGeo, materials.accent);
    valveStem.position.set(0, -(rimRadius - 0.026), rimHalfW * 0.62);
    rimTier.add(valveStem);

    wheelSpinGroup.add(rimTier);

    // =========================================================================
    // TIER 2: INTERNAL VENTILATED BRAKE ROTOR + MULTI-PISTON CALIPER
    // =========================================================================
    const brakeTier = new THREE.Group();
    brakeTier.name = 'Tier2_VentilatedBrakeAssembly';
    brakeTier.position.y = centerY;

    const rotorR = rimRadius * 0.78;
    const rotorShape = new THREE.Shape();
    rotorShape.absarc(0, 0, rotorR, 0, Math.PI * 2, false);
    const boreHole = new THREE.Path();
    boreHole.absarc(0, 0, hubR * 0.42, 0, Math.PI * 2, true); // CW true aperture bore
    rotorShape.holes.push(boreHole);

    const rotorGeo = new THREE.ExtrudeGeometry(rotorShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 1,
    });
    rotorGeo.translate(0, 0, -0.011);
    rotorGeo.computeVertexNormals();
    disposables.push(rotorGeo);

    const rotorMesh = new THREE.Mesh(rotorGeo, rotorMat);
    rotorMesh.name = 'Brake_VentilatedRotor';
    rotorMesh.position.z = -rimHalfW * 0.12;
    rotorMesh.castShadow = true;
    brakeTier.add(rotorMesh);

    // Multi-piston anodized brake caliper clamped cleanly over upper-left rotor arc
    const caliperW = rotorR * 0.34;
    const caliperH = rotorR * 0.72;
    const caliperD = 0.068;
    const caliperGeo = new THREE.BoxGeometry(caliperW, caliperH, caliperD);
    disposables.push(caliperGeo);

    const caliperMesh = new THREE.Mesh(caliperGeo, materials.accent);
    caliperMesh.name = 'Brake_MultiPistonCaliper';
    caliperMesh.position.set(-rotorR * 0.76, rotorR * 0.24, -rimHalfW * 0.12);
    caliperMesh.rotation.z = 0.28;
    caliperMesh.castShadow = true;
    brakeTier.add(caliperMesh);

    root.add(brakeTier);

    const applyExplode = (explodeM: number) => {
      rimTier.position.z = explodeM * 1.15;
      brakeTier.position.z = -explodeM * 1.05;
    };
    applyExplode(recipe.constructionTiers.explodeM);

    const mountPadZ = rimHalfW * 0.12;
    const pcd = Number(Math.min(hubR * 1.85, Math.max(0.1, g.boltCircle ?? 0.139)).toFixed(4));
    const partSockets = [
      {
        id: 'wheel_hub_pad',
        socketId: 'wheel_hub_lug_pattern',
        role: 'flange' as const,
        label: 'Wheel Hub Mounting Pad',
        protocol: `${lugCount}-Lug Bolt Circle`,
        position: [0, Number(centerY.toFixed(4)), Number(mountPadZ.toFixed(4))] as [
          number,
          number,
          number,
        ],
        axis: [0, 0, -1] as [number, number, number],
        rotationEuler: [0, Math.PI, 0] as [number, number, number],
        connectsToId: 'hub_upright',
        interfaceSpec: {
          boltCount: lugCount,
          boltCircleM: pcd,
          boreDiameterM: Number((hubR * 0.84).toFixed(4)),
          outerDiameterM: Number((hubR * 2).toFixed(4)),
          clearanceM: 0.004,
        },
      },
    ];

    return {
      root,
      partSockets,
      needsContinuousLoop: false,
      update: (_dt, _elapsed, explodeM) => {
        applyExplode(explodeM);
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Off-Road / Sport Tire & Forged Alloy Wheel
  const outerRadius = THREE.MathUtils.clamp(params.outerRadius ?? 0.41, 0.24, 0.65);
  const tireWidth = THREE.MathUtils.clamp(params.tireWidth ?? 0.29, 0.14, 0.5);
  const rimRatio = THREE.MathUtils.clamp(params.rimRatio ?? 0.56, 0.42, 0.78);
  const treadRibs = Math.max(10, Math.min(48, Math.round(params.treadRibs ?? 24)));
  const treadDepth = THREE.MathUtils.clamp(params.treadDepth ?? 0.022, 0.003, 0.036);
  const treadAngleRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(params.treadAngle ?? 22, 0, 42));
  const spokeCount = Math.max(4, Math.min(14, Math.round(params.spokeCount ?? 6)));
  const sidewallBulge = THREE.MathUtils.clamp(params.sidewallBulge ?? 0.026, 0.004, 0.055);

  const rimRadius = outerRadius * rimRatio;
  const carcassRadius = outerRadius - treadDepth * 0.65;
  const halfW = tireWidth * 0.5;
  const bulgeW = halfW + sidewallBulge;
  const centerY = outerRadius + treadDepth * 0.35;

  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1d2026, roughness: 0.84, metalness: 0.04 });
  const treadMat = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.78, metalness: 0.06 });
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0xa6aeb8, roughness: 0.34, metalness: 0.92 });
  disposables.push(rubberMat, treadMat, rotorMat);

  // Tier 0: Tire Carcass + Directional Chevron Tread Ribs
  const tireTier = new THREE.Group();
  tireTier.position.y = centerY;
  const rMid = (rimRadius + carcassRadius) * 0.5;
  const rShoulder = carcassRadius - (carcassRadius - rimRadius) * 0.14;
  const carcassPts = [
    new THREE.Vector2(rimRadius - 0.004, -halfW * 0.86),
    new THREE.Vector2(rimRadius + 0.012, -halfW * 0.92),
    new THREE.Vector2(rMid, -bulgeW),
    new THREE.Vector2(rShoulder, -halfW * 0.97),
    new THREE.Vector2(carcassRadius, -halfW * 0.78),
    new THREE.Vector2(carcassRadius + 0.004, -halfW * 0.25),
    new THREE.Vector2(carcassRadius + 0.004, halfW * 0.25),
    new THREE.Vector2(carcassRadius, halfW * 0.78),
    new THREE.Vector2(rShoulder, halfW * 0.97),
    new THREE.Vector2(rMid, bulgeW),
    new THREE.Vector2(rimRadius + 0.012, halfW * 0.92),
    new THREE.Vector2(rimRadius - 0.004, halfW * 0.86),
    new THREE.Vector2(rimRadius - 0.004, -halfW * 0.86),
  ];
  const carcassGeo = new THREE.LatheGeometry(carcassPts, 52);
  carcassGeo.rotateX(Math.PI / 2);
  carcassGeo.computeVertexNormals();
  disposables.push(carcassGeo);
  const carcassMesh = new THREE.Mesh(carcassGeo, rubberMat);
  carcassMesh.castShadow = carcassMesh.receiveShadow = true;
  tireTier.add(carcassMesh);

  // Center rib + staggered chevron lugs
  const centerRibW = tireWidth * 0.14;
  const arcStep = (Math.PI * 2 * carcassRadius) / treadRibs;
  const lugLen = Math.min(arcStep * 0.64, 0.085);
  const lugSpanZ = tireWidth * 0.34;
  const skew = Math.tan(treadAngleRad) * (lugSpanZ * 0.42);
  const lugShape = new THREE.Shape();
  lugShape.moveTo(-lugLen * 0.45, -lugSpanZ * 0.5);
  lugShape.lineTo(lugLen * 0.45, -lugSpanZ * 0.5);
  lugShape.lineTo(lugLen * 0.45 + skew, lugSpanZ * 0.5);
  lugShape.lineTo(-lugLen * 0.45 + skew, lugSpanZ * 0.5);
  lugShape.closePath();

  const lugGeoL = new THREE.ExtrudeGeometry(lugShape, {
    depth: Math.max(0.003, treadDepth * 0.92),
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.0025,
    bevelSegments: 1,
  });
  lugGeoL.rotateX(-Math.PI / 2);
  lugGeoL.computeVertexNormals();

  // X-mirrored positive-winding right lug geometry
  const lugGeoR = lugGeoL.clone();
  const lPos = lugGeoR.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < lPos.count; i++) lPos.setX(i, -lPos.getX(i));
  lPos.needsUpdate = true;
  for (let i = 0; i < lPos.count; i += 3) {
    const x1 = lPos.getX(i + 1), y1 = lPos.getY(i + 1), z1 = lPos.getZ(i + 1);
    lPos.setXYZ(i + 1, lPos.getX(i + 2), lPos.getY(i + 2), lPos.getZ(i + 2));
    lPos.setXYZ(i + 2, x1, y1, z1);
  }
  lugGeoR.computeVertexNormals();
  disposables.push(lugGeoL, lugGeoR);

  const lugsL = new THREE.InstancedMesh(lugGeoL, treadMat, treadRibs);
  const lugsR = new THREE.InstancedMesh(lugGeoR, treadMat, treadRibs);
  const dummy = new THREE.Object3D();
  const latOff = centerRibW * 0.55 + lugSpanZ * 0.52;
  for (let i = 0; i < treadRibs; i++) {
    const aL = (i / treadRibs) * Math.PI * 2;
    dummy.position.set(Math.cos(aL) * (carcassRadius - 0.003), Math.sin(aL) * (carcassRadius - 0.003), -latOff);
    dummy.rotation.set(0, 0, aL - Math.PI / 2);
    dummy.updateMatrix();
    lugsL.setMatrixAt(i, dummy.matrix);

    const aR = ((i + 0.5) / treadRibs) * Math.PI * 2;
    dummy.position.set(Math.cos(aR) * (carcassRadius - 0.003), Math.sin(aR) * (carcassRadius - 0.003), latOff);
    dummy.rotation.set(0, 0, aR - Math.PI / 2);
    dummy.updateMatrix();
    lugsR.setMatrixAt(i, dummy.matrix);
  }
  lugsL.instanceMatrix.needsUpdate = true;
  lugsR.instanceMatrix.needsUpdate = true;
  tireTier.add(lugsL, lugsR);
  root.add(tireTier);

  // Tier 1: Forged Alloy Rim & Spokes
  const rimTier = new THREE.Group();
  rimTier.position.y = centerY;
  const rimHalfW = halfW * 0.88;
  const barrelGeo = new THREE.CylinderGeometry(rimRadius, rimRadius, rimHalfW * 2, 48, 1, true);
  barrelGeo.rotateX(Math.PI / 2);
  const hubR = rimRadius * 0.34;
  const hubGeo = new THREE.CylinderGeometry(hubR, hubR * 1.06, rimHalfW * 0.5, 24);
  hubGeo.rotateX(Math.PI / 2);
  const spokeLen = rimRadius - hubR * 0.72;
  const spokeGeo = new THREE.BoxGeometry(Math.min(0.052, (Math.PI * 2 * hubR) / (spokeCount * 1.8)), spokeLen, 0.022);
  spokeGeo.translate(0, hubR * 0.68 + spokeLen * 0.5, 0);
  disposables.push(barrelGeo, hubGeo, spokeGeo);

  rimTier.add(new THREE.Mesh(barrelGeo, primaryMat));
  const hubMesh = new THREE.Mesh(hubGeo, primaryMat);
  hubMesh.position.z = rimHalfW * 0.38;
  rimTier.add(hubMesh);
  for (let i = 0; i < spokeCount; i++) {
    const spoke = new THREE.Mesh(spokeGeo, primaryMat);
    spoke.rotation.z = (i / spokeCount) * Math.PI * 2;
    spoke.position.z = rimHalfW * 0.54;
    rimTier.add(spoke);
  }
  root.add(rimTier);

  // Tier 2: Ventilated Brake Rotor & Caliper
  const brakeTier = new THREE.Group();
  brakeTier.position.y = centerY;
  const rotorR = rimRadius * 0.78;
  const rotorGeo = new THREE.CylinderGeometry(rotorR, rotorR, 0.022, 36);
  rotorGeo.rotateX(Math.PI / 2);
  const caliperGeo = new THREE.BoxGeometry(rotorR * 0.34, rotorR * 0.72, 0.068);
  disposables.push(rotorGeo, caliperGeo);
  const rotorMesh = new THREE.Mesh(rotorGeo, rotorMat);
  rotorMesh.position.z = -rimHalfW * 0.12;
  const caliperMesh = new THREE.Mesh(caliperGeo, accentMat);
  caliperMesh.position.set(-rotorR * 0.76, rotorR * 0.24, -rimHalfW * 0.12);
  caliperMesh.rotation.z = 0.28;
  brakeTier.add(rotorMesh, caliperMesh);
  root.add(brakeTier);

  rimTier.position.z = recipe.constructionTiers.explodeM * 1.15;
  brakeTier.position.z = -recipe.constructionTiers.explodeM * 1.05;

  // Call asset.update(dt, elapsed) in your Three.js game loop to spin the wheel!
  const update = (_dt: number, _elapsed: number) => {};`,
};
