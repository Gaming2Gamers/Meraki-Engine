import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { computeVehicleHardpoints } from './vehicleHardpoints';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';

function makeFenderSideGeo(
  lengthZ: number,
  fenderTopY: number,
  thicknessX: number,
  frontWheelZ: number,
  rearWheelZ: number,
  axleY: number,
  archR: number,
  bodyStyle: number,
): THREE.BufferGeometry {
  // Sketch side profile in (x2d = +Z, y2d = +Y), extrude +Z, center, rotateY(-PI/2) => +x2d maps to +Z (det = +1)
  const halfL = lengthZ * 0.5;
  const frontLipY = bodyStyle === 1 ? 0.2 : 0.12;
  const rearLipY = bodyStyle === 1 ? 0.22 : 0.14;
  const clampR = Math.min(archR, (frontWheelZ - rearWheelZ) * 0.36);
  const archApexY = axleY + clampR;

  // Guarantee beltline always rides cleanly above the cleared wheel arches
  const beltFrontY = Math.max(fenderTopY * 0.94, archApexY + 0.085);
  const beltRearY = Math.max(bodyStyle === 2 ? fenderTopY * 1.02 : fenderTopY * 0.98, archApexY + 0.11);
  const noseTopY = Math.max(frontLipY + 0.34, beltFrontY - 0.14);

  const archSteps = 20;
  const shape = new THREE.Shape();
  shape.moveTo(-halfL, rearLipY + 0.02);

  const rwBack = Math.max(-halfL + 0.08, rearWheelZ - clampR);
  const rwFront = rearWheelZ + clampR;
  shape.lineTo(rwBack, rearLipY);

  // Rear circular cleared wheel arch
  for (let i = 0; i <= archSteps; i++) {
    const t = i / archSteps;
    const ang = Math.PI - t * Math.PI;
    const px = rearWheelZ + Math.cos(ang) * clampR;
    const py = Math.max(rearLipY, axleY + Math.sin(ang) * clampR);
    shape.lineTo(px, py);
  }

  // Rocker sill between rear and front wheelhouses
  const fwBack = frontWheelZ - clampR;
  const fwFront = Math.min(halfL - 0.08, frontWheelZ + clampR);
  shape.lineTo(rwFront, Math.min(frontLipY, rearLipY));
  shape.lineTo(fwBack, Math.min(frontLipY, rearLipY));

  // Front circular cleared wheel arch (full steering lock + bump envelope)
  for (let i = 0; i <= archSteps; i++) {
    const t = i / archSteps;
    const ang = Math.PI - t * Math.PI;
    const px = frontWheelZ + Math.cos(ang) * clampR;
    const py = Math.max(frontLipY, axleY + Math.sin(ang) * clampR);
    shape.lineTo(px, py);
  }

  // Front overhang, sloped nose, fender crest & beltline
  shape.lineTo(fwFront, frontLipY);
  shape.lineTo(halfL, frontLipY + 0.06);
  shape.lineTo(halfL - 0.04, noseTopY);
  shape.lineTo(frontWheelZ + clampR * 0.45, beltFrontY);
  shape.lineTo(frontWheelZ - clampR * 0.65, beltFrontY + 0.02);
  shape.lineTo(rearWheelZ + clampR * 0.55, beltRearY);
  shape.lineTo(-halfL + 0.04, beltRearY - 0.02);
  shape.lineTo(-halfL, rearLipY + 0.16);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thicknessX,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 3,
    curveSegments: 20,
  });
  geo.translate(0, 0, -thicknessX * 0.5);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function makeStrutSegment(a: THREE.Vector3, b: THREE.Vector3, width: number, depth: number): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.01, dir.length());
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const geo = makeChamferedBoxGeo(width, len, depth, Math.min(width, depth) * 0.24, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  geo.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
  return geo;
}

export const BODY_SHELL_PANELS_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'body_shell_panels',
  shortLabel: 'Body & Wheel Wells',
  name: 'Modular Widebody Shell, Hood & Inner Wheel-Well Liners',
  category: 'Bodywork & Aero',
  description:
    'Complete modular body-panel kit computed directly from the locked tire-clearance envelope (full steering lock + full suspension bump): true circular fender wheel arches, bolted widebody overfenders, curved inner wheel-well liners, louvered or cowl-scoop hood with anodized hood pins, sculpted doors with mirrors, and selectable Solid or Ghost X-Ray view.',
  sliders: [
    {
      key: 'bodyStyle',
      label: 'Body Silhouette',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'GT Wide' },
        { value: 1, label: 'Buggy' },
        { value: 2, label: 'Rally' },
      ],
    },
    {
      key: 'hoodStyle',
      label: 'Hood Treatment',
      min: 0,
      max: 2,
      step: 1,
      options: [
        { value: 0, label: 'Louvered' },
        { value: 1, label: 'Scoop' },
        { value: 2, label: 'Smooth' },
      ],
    },
    {
      key: 'panelView',
      label: 'Shell Opacity',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Solid' },
        { value: 1, label: 'Ghost' },
      ],
    },
    { key: 'wheelbase', label: 'Wheelbase Span', min: 2.2, max: 2.9, step: 0.05, unit: 'm' },
    { key: 'tireOuterR', label: 'Cleared Tire R', min: 0.3, max: 0.46, step: 0.02, unit: 'm' },
    { key: 'maxSteerLock', label: 'Max Steer Lock', min: 24, max: 46, step: 2, unit: '°' },
  ],
  presets: [
    {
      id: 'body_gt_widebody',
      label: 'GT3 Widebody + Louvered Hood',
      recipe: {
        version: '1.0.0',
        name: 'GT3 Widebody Carbon Shell, Louvered Hood & Inner Wheel-Well Liners',
        seed: 6104,
        family: 'custom_asset',
        customAssetId: 'body_shell_panels',
        presetId: 'body_gt_widebody',
        geometryParams: {
          bodyStyle: 0,
          hoodStyle: 0,
          panelView: 0,
          wheelbase: 2.6,
          tireOuterR: 0.36,
          maxSteerLock: 36,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.018, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#b9262e',
          accentColor: '#1b2029',
          roughness: 0.16,
          metalness: 0.36,
          clearcoat: 1.0,
          normalStrength: 0.35,
          wear: 0.04,
          emissiveIntensity: 0,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 78, friction: 0.42, restitution: 0.14, windStrength: 0, damping: 0.28 },
        audioParams: { profile: 'hollow_wood', baseFreqHz: 260, resonance: 0.56, decaySec: 0.28 },
        vrmAnchors: [
          { id: 'hood_pin_fl', role: 'strap_mount', position: [-0.46, 0.84, 1.48], rotationEuler: [0, 0, 0] },
          { id: 'hood_pin_fr', role: 'strap_mount', position: [0.46, 0.84, 1.48], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'body_trophy_buggy_ghost',
      label: 'Trophy Buggy + Ghost Clearance',
      recipe: {
        version: '1.0.0',
        name: 'Trophy Buggy High-Clearance Fenders & Ghost Wheel-Well Inspection',
        seed: 6148,
        family: 'custom_asset',
        customAssetId: 'body_shell_panels',
        presetId: 'body_trophy_buggy_ghost',
        geometryParams: {
          bodyStyle: 1,
          hoodStyle: 1,
          panelView: 1,
          wheelbase: 2.75,
          tireOuterR: 0.44,
          maxSteerLock: 40,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.02, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#d2862c',
          accentColor: '#202630',
          roughness: 0.28,
          metalness: 0.44,
          clearcoat: 0.65,
          normalStrength: 0.4,
          wear: 0.14,
          emissiveIntensity: 0,
          patternScale: 3.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 62, friction: 0.45, restitution: 0.15, windStrength: 0, damping: 0.28 },
        audioParams: { profile: 'hollow_wood', baseFreqHz: 240, resonance: 0.54, decaySec: 0.28 },
        vrmAnchors: [
          { id: 'hood_pin_fl', role: 'strap_mount', position: [-0.44, 0.9, 1.56], rotationEuler: [0, 0, 0] },
          { id: 'hood_pin_fr', role: 'strap_mount', position: [0.44, 0.9, 1.56], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'body_rally_hatch',
      label: 'WRC Rally Widebody Hatch',
      recipe: {
        version: '1.0.0',
        name: 'WRC Box-Flare Rally Shell, Cowl Scoop & Inner Splash Liners',
        seed: 6192,
        family: 'custom_asset',
        customAssetId: 'body_shell_panels',
        presetId: 'body_rally_hatch',
        geometryParams: {
          bodyStyle: 2,
          hoodStyle: 1,
          panelView: 0,
          wheelbase: 2.48,
          tireOuterR: 0.34,
          maxSteerLock: 38,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.018, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#1f54a6',
          accentColor: '#e5b324',
          roughness: 0.2,
          metalness: 0.34,
          clearcoat: 0.92,
          normalStrength: 0.36,
          wear: 0.08,
          emissiveIntensity: 0,
          patternScale: 3.0,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 82, friction: 0.44, restitution: 0.14, windStrength: 0, damping: 0.28 },
        audioParams: { profile: 'hollow_wood', baseFreqHz: 255, resonance: 0.55, decaySec: 0.28 },
        vrmAnchors: [
          { id: 'hood_pin_fl', role: 'strap_mount', position: [-0.45, 0.84, 1.4], rotationEuler: [0, 0, 0] },
          { id: 'hood_pin_fr', role: 'strap_mount', position: [0.45, 0.84, 1.4], rotationEuler: [0, 0, 0] },
        ],
      },
    },
  ],

  generate: (recipe) => {
    const root = new THREE.Group();
    root.name = 'Custom_BodyShellPanels_Asset';

    const g = recipe.geometryParams;
    const bodyStyle = Math.max(0, Math.min(2, Math.round(g.bodyStyle ?? 0)));
    const hoodStyle = Math.max(0, Math.min(2, Math.round(g.hoodStyle ?? 0)));
    const isGhost = Math.round(g.panelView ?? 0) === 1;
    const wheelbase = THREE.MathUtils.clamp(g.wheelbase ?? 2.6, 2.15, 3.0);
    const tireOuterR = THREE.MathUtils.clamp(g.tireOuterR ?? 0.36, 0.28, 0.48);
    const maxSteerLock = THREE.MathUtils.clamp(g.maxSteerLock ?? 36, 20, 48);

    const trackW = bodyStyle === 1 ? 1.84 : 1.74;
    const hardpoints = computeVehicleHardpoints(wheelbase, trackW, 0.24, {
      outerRadiusM: tireOuterR,
      tireWidthM: 0.3,
      maxSteerDeg: maxSteerLock,
      bumpTravelM: 0.14,
      droopTravelM: 0.14,
      clearanceMarginM: 0.035,
    });
    const env = hardpoints.tireClearance;
    const archR = Math.max(env.minArchRadiusM, tireOuterR + 0.085);

    root.userData.vehicleHardpoints = hardpoints;
    root.userData.computedArchRadiusM = Number(archR.toFixed(4));

    const disposables: Array<{ dispose: () => void }> = [];
    const halfWb = wheelbase * 0.5;
    const clampR = Math.min(archR, wheelbase * 0.36);
    const bodyW = trackW + 0.12;
    const halfW = bodyW * 0.5;
    const totalLen = wheelbase + (bodyStyle === 1 ? 0.96 : 1.18);
    const axleY = Math.max(0.26, tireOuterR - 0.06);
    const archApexY = axleY + clampR;
    // Guarantee outer fender crest & hood ALWAYS clear wheel arches and inner wheel-well tubs cleanly
    const fenderH = Math.max(bodyStyle === 1 ? 0.94 : 0.88, archApexY + 0.13);
    const beltFrontY = Math.max(fenderH * 0.94, archApexY + 0.085);
    const beltRearY = Math.max(bodyStyle === 2 ? fenderH * 1.02 : fenderH * 0.98, archApexY + 0.11);

    const bodyPaintMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#b9262e'),
      roughness: isGhost ? 0.12 : THREE.MathUtils.clamp(recipe.materialParams.roughness ?? 0.18, 0.08, 0.5),
      metalness: isGhost ? 0.18 : THREE.MathUtils.clamp(recipe.materialParams.metalness ?? 0.36, 0.1, 0.75),
      clearcoat: isGhost ? 0.8 : 0.95,
      clearcoatRoughness: 0.08,
      transparent: isGhost,
      opacity: isGhost ? 0.34 : 1.0,
      depthWrite: !isGhost,
      side: isGhost ? THREE.DoubleSide : THREE.FrontSide,
    });
    const trimCarbonMat = new THREE.MeshStandardMaterial({
      color: 0x1b2029,
      roughness: 0.36,
      metalness: 0.45,
    });
    const linerMat = new THREE.MeshStandardMaterial({
      color: 0x262c36,
      roughness: 0.76,
      metalness: 0.12,
      side: THREE.DoubleSide,
    });
    const billetMat = new THREE.MeshStandardMaterial({
      color: 0xdbe3ee,
      roughness: 0.2,
      metalness: 0.94,
    });
    const accentPinMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#e5b324'),
      roughness: 0.26,
      metalness: 0.85,
    });
    disposables.push(bodyPaintMat, trimCarbonMat, linerMat, billetMat, accentPinMat);

    // =========================================================================
    // TIER 0: FRONT FENDERS, WIDEBODY OVERFENDERS, HOOD & HOOD PINS
    // =========================================================================
    const hoodFenderTier = new THREE.Group();
    hoodFenderTier.name = 'body_hood_fenders';

    const paintParts: THREE.BufferGeometry[] = [];
    const trimParts: THREE.BufferGeometry[] = [];
    const pinParts: THREE.BufferGeometry[] = [];
    const boltParts: THREE.BufferGeometry[] = [];

    for (const side of [-1, 1]) {
      const sideSkin = makeFenderSideGeo(
        totalLen,
        fenderH,
        0.13,
        halfWb,
        -halfWb,
        axleY,
        archR,
        bodyStyle,
      );
      sideSkin.translate(side * (halfW - 0.065), 0, 0);
      paintParts.push(sideSkin);

      // Bolted Widebody Overfender Flares hugging the exact cleared arch perimeter
      for (const wz of [halfWb, -halfWb]) {
        const flareR = clampR + 0.018;
        const flareTube = bodyStyle === 0 ? 0.036 : 0.03;
        const flare = new THREE.TorusGeometry(flareR, flareTube, 10, 22, Math.PI * 0.96);
        flare.rotateY(Math.PI / 2);
        flare.translate(side * (halfW + 0.012), axleY, wz);
        trimParts.push(flare);

        for (let r = 0; r < 7; r++) {
          const ang = 0.22 + (r / 6) * (Math.PI - 0.44);
          const rivet = new THREE.CylinderGeometry(0.007, 0.007, 0.016, 8);
          rivet.rotateZ(Math.PI / 2);
          rivet.translate(
            side * (halfW + 0.044),
            axleY + Math.sin(ang) * (flareR + 0.004),
            wz - Math.cos(ang) * (flareR + 0.004),
          );
          boltParts.push(rivet);
        }
      }
    }

    // Sculpted Hood Deck sitting flush with beltline & sloping cleanly to the nose fascia
    const noseZ = totalLen * 0.5 - 0.05;
    const cowlZ = halfWb - clampR * 0.72;
    const hoodLen = noseZ - cowlZ;
    const hoodW = bodyW - 0.22;
    const hoodRearY = beltFrontY - 0.01;
    const hoodFrontY = Math.max(0.56, beltFrontY - 0.13);
    const hoodMidY = (hoodRearY + hoodFrontY) * 0.5;
    const hoodSlope = Math.atan2(hoodRearY - hoodFrontY, hoodLen);

    const hoodSlab = makeChamferedBoxGeo(hoodW, 0.048, hoodLen, 0.018, 2);
    hoodSlab.rotateX(hoodSlope);
    hoodSlab.translate(0, hoodMidY, (noseZ + cowlZ) * 0.5);
    paintParts.push(hoodSlab);

    // Sculpted Cowl / Dash Scuttle Deck bridging hood trailing edge to A-pillars
    const cowlDeck = makeChamferedBoxGeo(bodyW - 0.12, 0.06, 0.18, 0.014, 1);
    cowlDeck.translate(0, hoodRearY - 0.01, cowlZ - 0.07);
    trimParts.push(cowlDeck);

    // Front Bumper Fascia & Grille Surround
    const frontH = hoodFrontY - 0.16;
    const frontMask = makeChamferedBoxGeo(bodyW - 0.06, frontH, 0.14, 0.028, 2);
    frontMask.translate(0, 0.16 + frontH * 0.5, noseZ - 0.01);
    paintParts.push(frontMask);

    const grilleInsert = makeChamferedBoxGeo(hoodW * 0.72, frontH * 0.56, 0.05, 0.012, 1);
    grilleInsert.translate(0, 0.18 + frontH * 0.44, noseZ + 0.048);
    trimParts.push(grilleInsert);
    for (let i = -2; i <= 2; i++) {
      const slat = new THREE.BoxGeometry(hoodW * 0.7, 0.011, 0.022);
      slat.translate(0, 0.18 + frontH * 0.44 + i * 0.036, noseZ + 0.07);
      boltParts.push(slat);
    }

    // Hood Style Detail: Louvers / Cowl Scoop / Power Dome (seated cleanly on sloped hood surface)
    const hoodYAtZ = (z: number) => hoodFrontY + ((noseZ - z) / hoodLen) * (hoodRearY - hoodFrontY);
    if (hoodStyle === 0) {
      for (const side of [-1, 1]) {
        const lz = halfWb + 0.02;
        const ly = hoodYAtZ(lz) + 0.022;
        const bank = makeChamferedBoxGeo(0.28, 0.016, 0.36, 0.006, 1);
        bank.rotateX(hoodSlope);
        bank.translate(side * 0.3, ly, lz);
        trimParts.push(bank);
        for (let l = 0; l < 5; l++) {
          const vz = lz - 0.12 + l * 0.06;
          const vane = new THREE.BoxGeometry(0.24, 0.012, 0.028);
          vane.rotateX(hoodSlope + 0.28);
          vane.translate(side * 0.3, hoodYAtZ(vz) + 0.032, vz);
          trimParts.push(vane);
        }
      }
    } else if (hoodStyle === 1) {
      const sz = halfWb - 0.02;
      const sy = hoodYAtZ(sz) + 0.052;
      const scoopBody = makeChamferedBoxGeo(0.46, 0.095, 0.54, 0.024, 2);
      scoopBody.rotateX(hoodSlope * 0.7);
      scoopBody.translate(0, sy, sz);
      paintParts.push(scoopBody);
      const scoopMouth = makeChamferedBoxGeo(0.38, 0.06, 0.04, 0.010, 1);
      scoopMouth.translate(0, hoodYAtZ(sz + 0.26) + 0.046, sz + 0.26);
      trimParts.push(scoopMouth);
    } else {
      const dome = makeChamferedBoxGeo(0.56, 0.046, hoodLen * 0.72, 0.016, 2);
      dome.rotateX(hoodSlope);
      dome.translate(0, hoodMidY + 0.026, (noseZ + cowlZ) * 0.5 - 0.03);
      paintParts.push(dome);
    }

    // CNC Anodized Hood Pins & Scuff Plates seated flush on leading hood edge
    for (const side of [-1, 1]) {
      const px = side * (hoodW * 0.34);
      const pz = noseZ - 0.18;
      const py = hoodYAtZ(pz) + 0.022;
      const plate = new THREE.CylinderGeometry(0.03, 0.032, 0.008, 16);
      plate.rotateX(hoodSlope);
      plate.translate(px, py, pz);
      pinParts.push(plate);
      const pin = new THREE.CylinderGeometry(0.007, 0.007, 0.03, 10);
      pin.translate(px, py + 0.015, pz);
      boltParts.push(pin);
      const clip = new THREE.TorusGeometry(0.015, 0.003, 6, 12);
      clip.rotateX(Math.PI / 2);
      clip.translate(px + side * 0.013, py + 0.02, pz);
      boltParts.push(clip);
    }

    const paintGeo = mergeStaticGeometries(paintParts);
    const trimGeo = mergeStaticGeometries(trimParts);
    const pinGeo = mergeStaticGeometries(pinParts);
    const boltGeo = mergeStaticGeometries(boltParts);
    disposables.push(paintGeo, trimGeo, pinGeo, boltGeo);

    const paintMesh = new THREE.Mesh(paintGeo, bodyPaintMat);
    paintMesh.castShadow = true;
    paintMesh.receiveShadow = true;
    hoodFenderTier.add(
      paintMesh,
      new THREE.Mesh(trimGeo, trimCarbonMat),
      new THREE.Mesh(pinGeo, accentPinMat),
      new THREE.Mesh(boltGeo, billetMat),
    );

    // =========================================================================
    // TIER 1: CURVED INNER WHEEL-WELL LINERS (ZERO VOID, EXACT SWEPT ENVELOPE)
    // =========================================================================
    const linersTier = new THREE.Group();
    linersTier.name = 'wheel_well_liners';
    const linerParts: THREE.BufferGeometry[] = [];
    const linerDepth = THREE.MathUtils.clamp(env.sweptLateralWidthM * 0.56, 0.28, 0.42);
    const linerR = clampR - 0.012;

    for (const side of [-1, 1]) {
      for (const wz of [halfWb, -halfWb]) {
        // Curved inner wheelhouse tub recessed cleanly below the fender crest
        const tub = new THREE.CylinderGeometry(
          linerR,
          linerR,
          linerDepth,
          20,
          1,
          true,
          -Math.PI * 0.5,
          Math.PI,
        );
        tub.rotateZ(Math.PI / 2);
        tub.rotateY(Math.PI / 2);
        tub.translate(side * (halfW - linerDepth * 0.5 - 0.075), axleY, wz);
        linerParts.push(tub);

        // Inner splash bulkhead wall sealing engine bay / cabin void
        const innerWall = new THREE.CircleGeometry(linerR * 0.96, 20, 0, Math.PI);
        innerWall.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2);
        innerWall.translate(side * (halfW - linerDepth - 0.075), axleY, wz);
        linerParts.push(innerWall);

        // Recessed coilover strut-tower cap inside wheelhouse (never pokes through hood)
        const tower = new THREE.CylinderGeometry(0.068, 0.082, 0.06, 14);
        tower.translate(side * (halfW - linerDepth * 0.72 - 0.06), axleY + linerR - 0.04, wz);
        linerParts.push(tower);
      }
    }

    const underFloor = new THREE.BoxGeometry(bodyW - linerDepth * 1.35, 0.045, wheelbase * 0.94);
    underFloor.translate(0, 0.16, 0);
    linerParts.push(underFloor);

    const linersGeo = mergeStaticGeometries(linerParts);
    disposables.push(linersGeo);
    const linersMesh = new THREE.Mesh(linersGeo, linerMat);
    linersMesh.castShadow = true;
    linersMesh.receiveShadow = true;
    linersTier.add(linersMesh);

    // =========================================================================
    // TIER 2: SCULPTED DOORS, SIDE MIRRORS, FLUSH GREENHOUSE ROOF & DECKLID
    // =========================================================================
    const doorsRoofTier = new THREE.Group();
    doorsRoofTier.name = 'body_doors_roof';

    const upperPaintParts: THREE.BufferGeometry[] = [];
    const upperTrimParts: THREE.BufferGeometry[] = [];
    const doorLen = Math.max(0.84, wheelbase - clampR * 2.02);

    for (const side of [-1, 1]) {
      const doorH = beltFrontY - 0.16;
      const doorSkin = makeChamferedBoxGeo(0.085, doorH, doorLen, 0.022, 2);
      doorSkin.translate(side * (halfW - 0.042), 0.16 + doorH * 0.5, 0.02);
      upperPaintParts.push(doorSkin);

      const sillBlade = makeChamferedBoxGeo(0.036, 0.09, doorLen * 0.92, 0.010, 1);
      sillBlade.translate(side * (halfW + 0.004), 0.19, 0.02);
      upperTrimParts.push(sillBlade);

      const handle = makeChamferedBoxGeo(0.022, 0.028, 0.14, 0.007, 1);
      handle.translate(side * (halfW + 0.006), beltFrontY - 0.12, -0.14);
      upperTrimParts.push(handle);

      // Side Mirror stalk + housing seated at front door corner
      const mirrorZ = cowlZ - 0.14;
      const stalk = makeChamferedBoxGeo(0.11, 0.026, 0.042, 0.008, 1);
      stalk.rotateZ(side * 0.24);
      stalk.translate(side * (halfW + 0.045), beltFrontY - 0.02, mirrorZ);
      upperTrimParts.push(stalk);

      const mirrorCap = makeChamferedBoxGeo(0.15, 0.085, 0.092, 0.022, 2);
      mirrorCap.translate(side * (halfW + 0.1), beltFrontY + 0.015, mirrorZ - 0.02);
      upperPaintParts.push(mirrorCap);
    }

    // Greenhouse Roof Canopy with Exact Point-to-Point Flush A/B/C Pillars
    const roofY = beltRearY + (bodyStyle === 1 ? 0.44 : 0.4);
    const roofLen = bodyStyle === 2 ? 1.46 : bodyStyle === 1 ? 1.04 : 1.12;
    const roofZ = bodyStyle === 2 ? -0.34 : -0.18;
    const roofW = bodyW * 0.72;
    const roofFrontZ = roofZ + roofLen * 0.5;
    const roofRearZ = roofZ - roofLen * 0.5;

    const roofSkin = makeChamferedBoxGeo(roofW, 0.052, roofLen, 0.020, 2);
    roofSkin.translate(0, roofY, roofZ);
    upperPaintParts.push(roofSkin);

    // Roof Air Scoop for Rally Hatch / GT
    if (bodyStyle === 2 || bodyStyle === 0) {
      const roofScoop = makeChamferedBoxGeo(0.24, 0.062, 0.34, 0.016, 1);
      roofScoop.translate(0, roofY + 0.044, roofFrontZ - 0.24);
      upperTrimParts.push(roofScoop);
    }

    // Rear Decklid / Tailgate & Rear Fascia
    const tailZ = -totalLen * 0.5 + 0.05;
    const rearCowlZ = Math.min(roofRearZ - 0.36, -halfWb + clampR * 0.2);
    const deckLen = Math.max(0.42, rearCowlZ - tailZ + 0.16);
    const decklid = makeChamferedBoxGeo(hoodW, 0.048, deckLen, 0.016, 2);
    decklid.rotateX(-0.06);
    decklid.translate(0, beltRearY - 0.02, tailZ + deckLen * 0.5);
    upperPaintParts.push(decklid);

    const rearFasciaH = beltRearY - 0.16;
    const rearFascia = makeChamferedBoxGeo(bodyW - 0.06, rearFasciaH, 0.12, 0.026, 2);
    rearFascia.translate(0, 0.16 + rearFasciaH * 0.5, tailZ);
    upperPaintParts.push(rearFascia);

    // Exact Point-to-Point Flush A-Pillars, B-Pillars & C-Pillars (zero floating gaps!)
    for (const side of [-1, 1]) {
      const aBot = new THREE.Vector3(side * (halfW - 0.07), hoodRearY - 0.01, cowlZ - 0.04);
      const aTop = new THREE.Vector3(side * (roofW * 0.5 - 0.02), roofY - 0.01, roofFrontZ - 0.02);
      upperTrimParts.push(makeStrutSegment(aBot, aTop, 0.054, 0.058));

      const bBot = new THREE.Vector3(side * (halfW - 0.07), beltFrontY, roofZ - 0.05);
      const bTop = new THREE.Vector3(side * (roofW * 0.5 - 0.02), roofY - 0.01, roofZ - 0.05);
      upperTrimParts.push(makeStrutSegment(bBot, bTop, 0.042, 0.052));

      const cBot = new THREE.Vector3(
        side * (halfW - 0.07),
        beltRearY - 0.02,
        bodyStyle === 2 ? tailZ + 0.12 : rearCowlZ,
      );
      const cTop = new THREE.Vector3(side * (roofW * 0.5 - 0.02), roofY - 0.01, roofRearZ + 0.02);
      upperPaintParts.push(makeStrutSegment(cBot, cTop, 0.072, bodyStyle === 2 ? 0.12 : 0.095));
    }

    // Windshield Top Header & Rear Window Header Bars
    const frontHeader = new THREE.BoxGeometry(roofW, 0.046, 0.056);
    frontHeader.translate(0, roofY - 0.005, roofFrontZ);
    const rearHeader = new THREE.BoxGeometry(roofW, 0.046, 0.056);
    rearHeader.translate(0, roofY - 0.005, roofRearZ);
    upperTrimParts.push(frontHeader, rearHeader);

    const upperPaintGeo = mergeStaticGeometries(upperPaintParts);
    const upperTrimGeo = mergeStaticGeometries(upperTrimParts);
    disposables.push(upperPaintGeo, upperTrimGeo);

    const upperPaintMesh = new THREE.Mesh(upperPaintGeo, bodyPaintMat);
    upperPaintMesh.castShadow = true;
    upperPaintMesh.receiveShadow = true;
    doorsRoofTier.add(upperPaintMesh, new THREE.Mesh(upperTrimGeo, trimCarbonMat));

    root.add(hoodFenderTier, linersTier, doorsRoofTier);

    const applyExplode = (explodeM: number) => {
      hoodFenderTier.position.z = explodeM * 0.35;
      linersTier.position.y = -explodeM * 0.32;
      doorsRoofTier.position.y = explodeM * 0.58;
    };
    applyExplode(recipe.constructionTiers.explodeM);

    return {
      root,
      needsContinuousLoop: false,
      update: (_dt, _elapsed, explodeM) => {
        applyExplode(explodeM);
      },
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  },

  generateThreeModuleBody: () => `  // Custom Parametric Asset: Modular Widebody Shell, Hood & Inner Wheel-Well Liners
  const wb = params.wheelbase ?? 2.6;
  const tireR = params.tireOuterR ?? 0.36;
  const archR = Math.max(tireR + 0.12, 0.46);
  const bodyGeo = new THREE.BoxGeometry(1.82, 0.78, wb + 1.1);
  const roofGeo = new THREE.BoxGeometry(1.36, 0.42, 1.16);
  const linerGeo = new THREE.CylinderGeometry(archR, archR, 0.34, 18, 1, true, 0, Math.PI);
  disposables.push(bodyGeo, roofGeo, linerGeo);

  const hoodFenderTier = new THREE.Group();
  hoodFenderTier.name = 'body_hood_fenders';
  const body = new THREE.Mesh(bodyGeo, primaryMat);
  body.position.set(0, 0.5, recipe.constructionTiers.explodeM * 0.35);
  hoodFenderTier.add(body);

  const linersTier = new THREE.Group();
  linersTier.name = 'wheel_well_liners';
  const liner = new THREE.Mesh(linerGeo, secondaryMat);
  liner.rotation.z = Math.PI / 2;
  liner.position.set(-0.72, 0.34 - recipe.constructionTiers.explodeM * 0.32, wb * 0.5);
  linersTier.add(liner);

  const doorsRoofTier = new THREE.Group();
  doorsRoofTier.name = 'body_doors_roof';
  const roof = new THREE.Mesh(roofGeo, primaryMat);
  roof.position.set(0, 1.1 + recipe.constructionTiers.explodeM * 0.58, -0.14);
  doorsRoofTier.add(roof);

  root.add(hoodFenderTier, linersTier, doorsRoofTier);
  const update = (_dt: number, _elapsed: number) => {};`,
};
