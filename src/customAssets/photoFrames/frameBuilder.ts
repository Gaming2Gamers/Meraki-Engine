import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash01 } from '../../utils/hash';
import {
  AutoFrameDimensions,
  computeAutoFrameDimensions,
  FrameArchetypeId,
  solveEaselStandKinematics,
} from './framePhotoMath';
import { buildHouseholdPhotoTexture, photoFrameStore } from './photoFrameStore';

export type FrameMaterialStyle = 'wood' | 'gilded' | 'metal' | 'painted' | 'acrylic';

export interface FrameFinishPreset {
  id: string;
  label: string;
  style: FrameMaterialStyle;
  frameHex: string;
  accentHex: string;
  matHex: string;
  backingHex: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
}

export interface BuildPhotoFrameSpec {
  archetype: FrameArchetypeId;
  seed: number;
  finish: FrameFinishPreset;
  sizeScale: number;
  matWidthScale: number;
  photoAspect: number;
  glassSheen: number;
  isSoftwareGl: boolean;
}

export interface BuiltPhotoFrameRig {
  root: THREE.Group;
  dims: AutoFrameDimensions;
  slotCount: number;
  glazingTier: THREE.Group;
  mouldingTier: THREE.Group;
  matTier: THREE.Group;
  photoTier: THREE.Group;
  backingTier: THREE.Group;
  refreshPhotoTextures: () => void;
  applyExplode: (explodeM: number) => void;
  disposables: Array<{ dispose: () => void }>;
}

/** Ensures every vertex in a BufferGeometry has finite unit normals (Sanity Gate #2). */
function sanitizeNormals(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  const n = geo.getAttribute('normal');
  if (n) {
    for (let i = 0; i < n.count; i++) {
      const nx = n.getX(i);
      const ny = n.getY(i);
      const nz = n.getZ(i);
      const len = Math.hypot(nx, ny, nz);
      if (!Number.isFinite(len) || len < 1e-4) {
        n.setXYZ(i, 0, 0, 1);
      } else if (Math.abs(len - 1) > 1e-3) {
        n.setXYZ(i, nx / len, ny / len, nz / len);
      }
    }
    n.needsUpdate = true;
  }
  return geo;
}

/** Builds a CCW rounded rectangle THREE.Shape centered at (0, 0). */
function createRectShapeCCW(w: number, h: number, radius = 0): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const r = Math.min(Math.max(0, radius), hw * 0.45, hh * 0.45);
  const s = new THREE.Shape();
  if (r < 1e-4) {
    s.moveTo(-hw, -hh);
    s.lineTo(hw, -hh);
    s.lineTo(hw, hh);
    s.lineTo(-hw, hh);
    s.closePath();
    return s;
  }
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  s.closePath();
  return s;
}

/** Builds a CW rectangular aperture THREE.Path centered at (cx, cy). */
function createRectHoleCW(w: number, h: number, cx = 0, cy = 0): THREE.Path {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const p = new THREE.Path();
  p.moveTo(cx - hw, cy - hh);
  p.lineTo(cx - hw, cy + hh);
  p.lineTo(cx + hw, cy + hh);
  p.lineTo(cx + hw, cy - hh);
  p.closePath();
  return p;
}

/** Builds a CCW ellipse THREE.Shape centered at (0, 0). */
function createEllipseShapeCCW(rx: number, ry: number, segments = 64): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

/** Builds a CW elliptical aperture THREE.Path centered at (0, 0). */
function createEllipseHoleCW(rx: number, ry: number, segments = 64): THREE.Path {
  const p = new THREE.Path();
  for (let i = 0; i <= segments; i++) {
    const a = -(i / segments) * Math.PI * 2;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    if (i === 0) p.moveTo(x, y);
    else p.lineTo(x, y);
  }
  p.closePath();
  return p;
}

/**
 * Generates realistic procedural frame moulding surface textures
 * (wood grain, antique gilded patina, brushed metal, or woven conservation linen).
 */
function createFrameSurfaceTexture(
  style: FrameMaterialStyle | 'mat_linen' | 'velvet_back',
  baseHex: string,
  seed: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Texture {
  if (typeof document === 'undefined') {
    const c = new THREE.Color(baseHex);
    const data = new Uint8Array(4 * 4 * 4);
    for (let i = 0; i < 16; i++) {
      data[i * 4] = Math.round(c.r * 255);
      data[i * 4 + 1] = Math.round(c.g * 255);
      data[i * 4 + 2] = Math.round(c.b * 255);
      data[i * 4 + 3] = 255;
    }
    const tex = new THREE.DataTexture(data, 4, 4);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    disposables.push(tex);
    return tex;
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  if (style === 'wood') {
    // Rich warm timber grain streaks
    for (let y = 0; y < size; y += 2) {
      const n = hash01(y * 17, seed);
      const dark = n > 0.5;
      ctx.fillStyle = dark ? 'rgba(22, 12, 6, 0.14)' : 'rgba(255, 232, 198, 0.08)';
      ctx.fillRect(0, y, size, 1 + Math.floor(n * 2));
    }
    for (let i = 0; i < 28; i++) {
      const y0 = hash01(i * 31, seed) * size;
      ctx.strokeStyle = 'rgba(28, 16, 8, 0.16)';
      ctx.lineWidth = 1 + hash01(i * 43, seed) * 2;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      ctx.bezierCurveTo(
        size * 0.33,
        y0 + (hash01(i * 5, seed) - 0.5) * 14,
        size * 0.66,
        y0 + (hash01(i * 7, seed) - 0.5) * 14,
        size,
        y0,
      );
      ctx.stroke();
    }
  } else if (style === 'gilded') {
    // Hand-burnished antique gold/silver leaf patina with subtle warm dark rub
    for (let i = 0; i < 220; i++) {
      const x = hash01(i * 11, seed) * size;
      const y = hash01(i * 19, seed) * size;
      const r = 6 + hash01(i * 23, seed) * 20;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(72, 42, 10, 0.08)' : 'rgba(255, 245, 200, 0.08)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'metal') {
    // Fine horizontal directional metal brushing
    for (let y = 0; y < size; y++) {
      const v = hash01(y * 29, seed);
      ctx.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(0, y, size, 1);
    }
  } else if (style === 'mat_linen') {
    // Acid-free museum cotton rag weave
    for (let i = 0; i < size; i += 3) {
      ctx.fillStyle = 'rgba(80, 72, 62, 0.035)';
      ctx.fillRect(i, 0, 1, size);
      ctx.fillRect(0, i, size, 1);
    }
  } else if (style === 'velvet_back') {
    // Soft matte easel velvet/flock micro-speckle
    for (let i = 0; i < 650; i++) {
      const x = hash01(i * 13, seed) * size;
      const y = hash01(i * 17, seed) * size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, y, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

/**
 * Builds an extruded 3D frame ring or matboard centered cleanly along Z.
 */
function buildApertureSlab(
  shape: THREE.Shape,
  depth: number,
  bevelThickness: number,
  bevelSize: number,
  bevelSegments = 2,
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelThickness > 0.0001 && bevelSize > 0.0001,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 28,
  });
  geo.translate(0, 0, -depth * 0.5);
  return sanitizeNormals(geo);
}

/**
 * Builds an elliptical photo mesh with normalized [0..1] planar UVs so uploaded
 * household photos map seamlessly without distortion inside oval portrait frames.
 */
function buildOvalPhotoGeo(rx: number, ry: number, segments = 56): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const positions: number[] = [0, 0, 0];
  const normals: number[] = [0, 0, 1];
  const uvs: number[] = [0.5, 0.5];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    positions.push(c * rx, s * ry, 0);
    normals.push(0, 0, 1);
    uvs.push(0.5 + c * 0.5, 0.5 + s * 0.5);
  }
  for (let i = 1; i <= segments; i++) {
    indices.push(0, i, i + 1);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Constructs a complete, realistic, multi-tier household Photo or Art Frame assembly
 * with true beveled apertures, rear easel/hanging hardware, anti-reflective glazing,
 * and live-updatable household photo print material(s).
 */
export function buildProceduralPhotoFrame(spec: BuildPhotoFrameSpec): BuiltPhotoFrameRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  root.name = `photo_frame_${spec.archetype}`;

  const S = THREE.MathUtils.clamp(spec.sizeScale, 0.65, 1.85);
  const matMul = THREE.MathUtils.clamp(spec.matWidthScale, 0, 1.8);
  const isTriptych = spec.archetype === 'frame_collage_triptych';
  const isOval = spec.archetype === 'frame_oval_heirloom';
  const isFloater = spec.archetype === 'frame_canvas_floater';
  const isShadowBox = spec.archetype === 'frame_shadow_box';
  const isAcrylic = spec.archetype === 'frame_acrylic_magnetic';
  const isOrnate = spec.archetype === 'frame_ornate_baroque';
  const isTabletop =
    spec.archetype === 'frame_tabletop_portrait' || isOval || isAcrylic;

  // Base household real-world meter footprints
  const baseSideM =
    spec.archetype === 'frame_tabletop_portrait'
      ? 0.215 * S
      : isOval
        ? 0.205 * S
        : isAcrylic
          ? 0.195 * S
          : isTriptych
            ? 0.23 * S
            : isOrnate
              ? 0.42 * S
              : isFloater
                ? 0.44 * S
                : isShadowBox
                  ? 0.34 * S
                  : 0.38 * S; // Gallery matted

  const matWidthM =
    isFloater || isAcrylic
      ? 0
      : (isTriptych ? 0.032 : isTabletop ? 0.026 : isShadowBox ? 0.034 : 0.046) * S * matMul;

  const mouldingWidthM = isAcrylic
    ? 0.018 * S
    : isFloater
      ? 0.015 * S
      : isOrnate
        ? 0.052 * S
        : isTabletop
          ? 0.024 * S
          : 0.028 * S;

  const frameDepthM = isShadowBox
    ? 0.056 * S
    : isFloater
      ? 0.044 * S
      : isAcrylic
        ? 0.026 * S
        : isOrnate
          ? 0.038 * S
          : isTabletop
            ? 0.022 * S
            : 0.030 * S;

  // Compute auto-sized dimensions
  const activeSlot0 = photoFrameStore.getEffectiveDimensions(0);
  const dims = isTriptych
    ? (() => {
        // Wide horizontal 3-photo household triptych collage
        const singleW = 0.145 * S;
        const singleH = singleW / THREE.MathUtils.clamp(spec.photoAspect, 0.62, 1.35);
        const gap = 0.024 * S;
        const totalOpenW = singleW * 3 + gap * 2;
        const outerW = totalOpenW + (matWidthM + mouldingWidthM) * 2;
        const outerH = singleH + (matWidthM + mouldingWidthM) * 2;
        return {
          aspectRatio: Number((singleW / singleH).toFixed(3)),
          openingW: singleW,
          openingH: singleH,
          outerW,
          outerH,
          orientation: 'Landscape' as const,
          printSizeLabel: '3× (5×7") Collage',
        };
      })()
    : computeAutoFrameDimensions({
        imageWidth: activeSlot0.effectiveW,
        imageHeight: activeSlot0.effectiveH,
        baseOpeningSideM: baseSideM,
        matWidthM,
        mouldingWidthM,
        overrideAspect: spec.photoAspect,
      });

  // Materials
  const frameTex = createFrameSurfaceTexture(spec.finish.style, spec.finish.frameHex, spec.seed, disposables);
  const frameMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: frameTex,
    roughness: spec.finish.roughness,
    metalness: spec.finish.metalness,
    clearcoat: spec.finish.clearcoat,
    clearcoatRoughness: Math.max(0.12, spec.finish.roughness * 0.55),
  });

  const accentTex = createFrameSurfaceTexture(
    isOrnate ? 'gilded' : 'metal',
    spec.finish.accentHex,
    spec.seed + 17,
    disposables,
  );
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: accentTex,
    roughness: isOrnate ? 0.24 : 0.22,
    metalness: isOrnate ? 0.88 : 0.85,
    clearcoat: 0.35,
  });

  const matTex = createFrameSurfaceTexture('mat_linen', spec.finish.matHex, spec.seed + 33, disposables);
  const matboardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: matTex,
    roughness: 0.88,
    metalness: 0.0,
  });

  const backTex = createFrameSurfaceTexture('velvet_back', spec.finish.backingHex, spec.seed + 51, disposables);
  const backingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: backTex,
    roughness: 0.92,
    metalness: 0.0,
  });

  const hardwareMat = new THREE.MeshStandardMaterial({
    color: 0xc9a85c,
    roughness: 0.28,
    metalness: 0.88,
  });
  const clipMat = new THREE.MeshStandardMaterial({
    color: 0x1d2129,
    roughness: 0.42,
    metalness: 0.72,
  });

  const glassOpacity = THREE.MathUtils.clamp(0.05 + spec.glassSheen * 0.14, 0.03, 0.22);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7fbff,
    transparent: true,
    opacity: isAcrylic ? Math.min(0.24, glassOpacity + 0.06) : glassOpacity,
    roughness: 0.04,
    metalness: 0.02,
    ior: 1.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 0.9,
    depthWrite: false,
  });

  const acrylicEdgeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.finish.frameHex),
    transparent: true,
    opacity: 0.42,
    roughness: 0.06,
    metalness: 0.05,
    ior: 1.49,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false,
  });

  disposables.push(frameMat, accentMat, matboardMat, backingMat, hardwareMat, clipMat, glassMat, acrylicEdgeMat);

  // Frame Pivot Group (tilts back 12° on tabletop frames, upright on gallery/wall frames)
  const framePivot = new THREE.Group();
  framePivot.name = 'frame_assembly_pivot';
  const easelKin = solveEaselStandKinematics(dims.outerH, frameDepthM, isTabletop && !isAcrylic ? 12 : 0);

  if (isTabletop && !isAcrylic) {
    // Pivot sits at bottom-rear contact line y = 0, leaning back around X by -tiltRad
    framePivot.position.set(0, 0, 0);
    framePivot.rotation.x = -easelKin.tiltRad;
  } else {
    framePivot.position.set(0, 0, 0);
  }
  root.add(framePivot);

  // Center of the frame face inside framePivot local space: (0, dims.outerH * 0.5, 0)
  const centerGroup = new THREE.Group();
  centerGroup.name = 'frame_face_center';
  centerGroup.position.set(0, dims.outerH * 0.5, 0);
  framePivot.add(centerGroup);

  const glazingTier = new THREE.Group();
  glazingTier.name = 'tier_glazing';
  const mouldingTier = new THREE.Group();
  mouldingTier.name = 'tier_moulding';
  const matTier = new THREE.Group();
  matTier.name = 'tier_matboard';
  const photoTier = new THREE.Group();
  photoTier.name = 'tier_photo_print';
  const backingTier = new THREE.Group();
  backingTier.name = 'tier_backing_hardware';

  centerGroup.add(backingTier, photoTier, matTier, mouldingTier, glazingTier);

  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    name: string,
    cast = true,
    receive = true,
  ) => {
    sanitizeNormals(geo);
    disposables.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = receive;
    parent.add(m);
    return m;
  };

  // Helper to track photo slots for live texture refresh when user uploads / toggles look
  const photoSlotTargets: Array<{
    slotIndex: number;
    material: THREE.MeshPhysicalMaterial;
    openingAspect: number;
  }> = [];

  const createPhotoMaterial = (slotIndex: number, openingAspect: number): THREE.MeshPhysicalMaterial => {
    const storeState = photoFrameStore.getState();
    const tex = buildHouseholdPhotoTexture({
      slot: photoFrameStore.getSlot(slotIndex),
      openingAspect,
      fitMode: storeState.fitMode,
      paperLook: storeState.paperLook,
      hasMatBevel: matWidthM > 0.005,
      seed: spec.seed + slotIndex * 73,
      maxAnisotropy: spec.isSoftwareGl ? 2 : 8,
      disposables,
    });
    const isCanvas = isFloater;
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tex,
      roughness: isCanvas ? 0.78 : storeState.paperLook === 'home_print' ? 0.42 : 0.34,
      metalness: 0.0,
      clearcoat: isCanvas ? 0.0 : 0.18,
      clearcoatRoughness: 0.36,
    });
    disposables.push(mat);
    photoSlotTargets.push({ slotIndex, material: mat, openingAspect });
    return mat;
  };

  const innerRabbetW = dims.outerW - mouldingWidthM * 2;
  const innerRabbetH = dims.outerH - mouldingWidthM * 2;
  const frontZ = frameDepthM * 0.5;
  const backZ = -frameDepthM * 0.5;

  // =========================================================================
  // 1. OUTER MOULDING / FRAME ARCHITECTURE (TRUE APERTURE `shape.holes`)
  // =========================================================================
  if (isAcrylic) {
    // Thick crystal-clear beveled magnetic acrylic front & back blocks + 4 brass/steel corner pins!
    const frontBlockShape = createRectShapeCCW(dims.outerW, dims.outerH, 0.006 * S);
    const frontBlockGeo = buildApertureSlab(frontBlockShape, frameDepthM * 0.44, 0.0024 * S, 0.0024 * S, 2);
    const frontBlock = addMesh(glazingTier, frontBlockGeo, glassMat, 'acrylic_front_block', false, false);
    frontBlock.position.z = frameDepthM * 0.28;
    frontBlock.renderOrder = 3;

    // Subtle crystal edge collar giving realistic thick refractive acrylic rim read
    const rimShape = createRectShapeCCW(dims.outerW, dims.outerH, 0.006 * S);
    rimShape.holes.push(createRectHoleCW(dims.outerW - 0.01 * S, dims.outerH - 0.01 * S));
    const rimGeo = buildApertureSlab(rimShape, frameDepthM * 0.96, 0.002 * S, 0.002 * S, 2);
    const rimMesh = addMesh(mouldingTier, rimGeo, acrylicEdgeMat, 'acrylic_optical_rim', false, false);
    rimMesh.renderOrder = 2;

    const backBlockShape = createRectShapeCCW(dims.outerW, dims.outerH, 0.006 * S);
    const backBlockGeo = buildApertureSlab(backBlockShape, frameDepthM * 0.44, 0.0024 * S, 0.0024 * S, 2);
    const backBlock = addMesh(backingTier, backBlockGeo, acrylicEdgeMat, 'acrylic_rear_block', true, true);
    backBlock.position.z = -frameDepthM * 0.28;

    // 4 machined magnetic corner standoff barrels
    const pinOffX = dims.outerW * 0.5 - 0.013 * S;
    const pinOffY = dims.outerH * 0.5 - 0.013 * S;
    for (let i = 0; i < 4; i++) {
      const sx = i % 2 === 0 ? -1 : 1;
      const sy = i < 2 ? -1 : 1;
      const pinGeo = new THREE.CylinderGeometry(0.0055 * S, 0.0055 * S, frameDepthM * 1.12, 16);
      pinGeo.rotateX(Math.PI * 0.5);
      const pin = addMesh(mouldingTier, pinGeo, accentMat, `acrylic_magnet_pin_${i}`);
      pin.position.set(sx * pinOffX, sy * pinOffY, 0);
    }
  } else if (isOval) {
    // Sculpted Heirloom Oval Portrait Frame (CCW outer ellipse + CW inner aperture!)
    const outerRx = dims.outerW * 0.5;
    const outerRy = dims.outerH * 0.5;
    const innerRx = innerRabbetW * 0.5;
    const innerRy = innerRabbetH * 0.5;

    const ovalOuter = createEllipseShapeCCW(outerRx, outerRy, 64);
    ovalOuter.holes.push(createEllipseHoleCW(innerRx, innerRy, 64));
    const ovalBevel = 0.0045 * S;
    const ovalGeo = buildApertureSlab(ovalOuter, frameDepthM * 0.85, ovalBevel, ovalBevel, 3);
    addMesh(mouldingTier, ovalGeo, frameMat, 'oval_moulding_ring');
    const ovalFrontZ = frameDepthM * 0.425 + ovalBevel;

    // Gilded inner fillet ring hugging the rabbet cleanly proud of the beveled front face
    const filletDepth = frameDepthM * 0.32;
    const filletBevel = 0.0016 * S;
    const filletShape = createEllipseShapeCCW(innerRx + 0.007 * S, innerRy + 0.007 * S, 56);
    filletShape.holes.push(createEllipseHoleCW(innerRx - 0.001 * S, innerRy - 0.001 * S, 56));
    const filletGeo = buildApertureSlab(filletShape, filletDepth, filletBevel, filletBevel, 2);
    const fillet = addMesh(mouldingTier, filletGeo, accentMat, 'oval_inner_fillet');
    fillet.position.z = ovalFrontZ + 0.0022 * S - (filletDepth * 0.5 + filletBevel);

    // Oval top bow/ribbon crest medallion
    const crestGeo = new THREE.TorusGeometry(0.015 * S, 0.0045 * S, 10, 22);
    const crest = addMesh(mouldingTier, crestGeo, accentMat, 'oval_top_crest');
    crest.scale.set(1.55, 0.72, 0.65);
    crest.position.set(0, outerRy + 0.004 * S, ovalFrontZ * 0.55);
  } else if (isFloater) {
    // Modern Gallery Floater Frame: crisp L-channel outer wood box with dark 10mm shadow gap!
    const gap = 0.01 * S;
    const outerShape = createRectShapeCCW(dims.outerW, dims.outerH, 0.002 * S);
    outerShape.holes.push(createRectHoleCW(dims.openingW + gap * 2, dims.openingH + gap * 2));
    const outerGeo = buildApertureSlab(outerShape, frameDepthM, 0.0016 * S, 0.0016 * S, 2);
    addMesh(mouldingTier, outerGeo, frameMat, 'floater_outer_channel');

    // Recessed dark shadow-channel backplate that visually separates the floating canvas
    const trayGeo = new THREE.BoxGeometry(dims.outerW - mouldingWidthM * 1.4, dims.outerH - mouldingWidthM * 1.4, 0.008 * S);
    const tray = addMesh(backingTier, trayGeo, backingMat, 'floater_shadow_tray');
    tray.position.z = backZ + 0.005 * S;
  } else {
    // Stepped Mitered Moulding (Tabletop, Gallery Matted, Ornate Baroque, Collage Triptych, Shadow Box)
    const outerShape = createRectShapeCCW(dims.outerW, dims.outerH, isOrnate ? 0.004 * S : 0.0018 * S);
    outerShape.holes.push(createRectHoleCW(innerRabbetW, innerRabbetH));
    const outerBevel = isOrnate ? 0.0055 * S : 0.0026 * S;
    const outerGeo = buildApertureSlab(outerShape, frameDepthM * 0.9, outerBevel, outerBevel, isOrnate ? 3 : 2);
    addMesh(mouldingTier, outerGeo, frameMat, 'frame_outer_moulding');
    const outerFrontZ = frameDepthM * 0.45 + outerBevel;

    // Secondary front stepped profile ridge strictly proud of outerFrontZ (classic custom picture-framer stepped profile)
    const stepInset = mouldingWidthM * (isOrnate ? 0.24 : 0.36);
    const stepShape = createRectShapeCCW(dims.outerW - stepInset * 2, dims.outerH - stepInset * 2, 0.0012 * S);
    stepShape.holes.push(createRectHoleCW(innerRabbetW, innerRabbetH));
    const stepDepth = isOrnate ? frameDepthM * 0.24 : frameDepthM * 0.16;
    const stepBevel = 0.0016 * S;
    const stepProtrusion = isOrnate ? 0.0042 * S : 0.0022 * S;
    const stepGeo = buildApertureSlab(stepShape, stepDepth, stepBevel, stepBevel, 2);
    const stepMesh = addMesh(
      mouldingTier,
      stepGeo,
      isOrnate ? accentMat : frameMat,
      'frame_stepped_lip',
    );
    stepMesh.position.z = outerFrontZ + stepProtrusion - (stepDepth * 0.5 + stepBevel);

    if (isOrnate) {
      // Sculpted Baroque inner gilded fillet & proud corner/midpoint acanthus cartouche reliefs
      const filletDepth = frameDepthM * 0.18;
      const filletBevel = 0.0016 * S;
      const filletShape = createRectShapeCCW(innerRabbetW + 0.014 * S, innerRabbetH + 0.014 * S);
      filletShape.holes.push(createRectHoleCW(innerRabbetW - 0.001 * S, innerRabbetH - 0.001 * S));
      const filletGeo = buildApertureSlab(filletShape, filletDepth, filletBevel, filletBevel, 2);
      const filletMesh = addMesh(mouldingTier, filletGeo, accentMat, 'baroque_inner_fillet');
      filletMesh.position.z = outerFrontZ + stepProtrusion + 0.0024 * S - (filletDepth * 0.5 + filletBevel);

      const reliefZ = outerFrontZ + stepProtrusion + 0.0012 * S;
      const cX = dims.outerW * 0.5 - mouldingWidthM * 0.46;
      const cY = dims.outerH * 0.5 - mouldingWidthM * 0.46;
      const ornamentParts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 4; i++) {
        const sx = i % 2 === 0 ? -1 : 1;
        const sy = i < 2 ? -1 : 1;
        // Raised acanthus corner rosette ring
        const rosette = new THREE.TorusGeometry(mouldingWidthM * 0.34, mouldingWidthM * 0.12, 10, 18);
        rosette.scale(1.05, 1.05, 0.52);
        rosette.translate(sx * cX, sy * cY, reliefZ + 0.0018 * S);
        ornamentParts.push(rosette);

        // Center cabochon jewel boss
        const gem = new THREE.SphereGeometry(mouldingWidthM * 0.17, 12, 10);
        gem.scale(1, 1, 0.55);
        gem.translate(sx * cX, sy * cY, reliefZ + 0.004 * S);
        ornamentParts.push(gem);

        // Flanking Baroque scroll volutes reaching inward along both moulding rails
        const scrollX = new THREE.TorusGeometry(mouldingWidthM * 0.2, mouldingWidthM * 0.075, 8, 14);
        scrollX.scale(1.25, 0.8, 0.48);
        scrollX.translate(sx * (cX - mouldingWidthM * 0.58), sy * cY, reliefZ + 0.0012 * S);
        ornamentParts.push(scrollX);

        const scrollY = new THREE.TorusGeometry(mouldingWidthM * 0.2, mouldingWidthM * 0.075, 8, 14);
        scrollY.scale(0.8, 1.25, 0.48);
        scrollY.translate(sx * cX, sy * (cY - mouldingWidthM * 0.58), reliefZ + 0.0012 * S);
        ornamentParts.push(scrollY);
      }

      // Top & bottom center Baroque crest medallions
      for (const sy of [-1, 1]) {
        const crestRing = new THREE.TorusGeometry(mouldingWidthM * 0.26, mouldingWidthM * 0.095, 10, 18);
        crestRing.scale(1.6, 0.82, 0.5);
        crestRing.translate(0, sy * cY, reliefZ + 0.0018 * S);
        ornamentParts.push(crestRing);

        const crestGem = new THREE.SphereGeometry(mouldingWidthM * 0.13, 12, 10);
        crestGem.scale(1.3, 0.9, 0.52);
        crestGem.translate(0, sy * cY, reliefZ + 0.0036 * S);
        ornamentParts.push(crestGem);
      }

      const mergedOrnaments = mergeGeometries(ornamentParts, false);
      ornamentParts.forEach((p) => p.dispose());
      if (mergedOrnaments) {
        addMesh(mouldingTier, mergedOrnaments, accentMat, 'baroque_relief_ornaments');
      }
    }
  }

  // =========================================================================
  // 2. MUSEUM CONSERVATION MATBOARD (TRUE APERTURE `shape.holes`)
  // =========================================================================
  const photoZ = isFloater
    ? frontZ - 0.004 * S
    : isShadowBox
      ? backZ + 0.018 * S
      : isAcrylic
        ? 0.0005 * S
        : frontZ - frameDepthM * 0.32;

  if (matWidthM > 0.004 && !isFloater && !isAcrylic) {
    const matDepth = 0.0036 * S;
    const matZ = photoZ + 0.0032 * S;
    if (isOval) {
      const mShape = createEllipseShapeCCW(innerRabbetW * 0.5 + 0.004 * S, innerRabbetH * 0.5 + 0.004 * S, 56);
      mShape.holes.push(createEllipseHoleCW(dims.openingW * 0.5, dims.openingH * 0.5, 56));
      const mGeo = buildApertureSlab(mShape, matDepth, 0.0014 * S, 0.0016 * S, 1);
      const mMesh = addMesh(matTier, mGeo, matboardMat, 'museum_oval_matboard');
      mMesh.position.z = matZ;
    } else if (isTriptych) {
      // Single continuous conservation matboard with THREE true CW photo cutouts!
      const mShape = createRectShapeCCW(innerRabbetW + 0.004 * S, innerRabbetH + 0.004 * S);
      const gap = 0.024 * S;
      const pitch = dims.openingW + gap;
      for (let slot = 0; slot < 3; slot++) {
        const cx = (slot - 1) * pitch;
        mShape.holes.push(createRectHoleCW(dims.openingW, dims.openingH, cx, 0));
      }
      const mGeo = buildApertureSlab(mShape, matDepth, 0.0014 * S, 0.0016 * S, 1);
      const mMesh = addMesh(matTier, mGeo, matboardMat, 'museum_triptych_matboard');
      mMesh.position.z = matZ;
    } else if (isShadowBox) {
      // Shadow box linen-lined back pinboard + deep foam spacer behind floating photo
      const linerGeo = new THREE.BoxGeometry(innerRabbetW + 0.004 * S, innerRabbetH + 0.004 * S, 0.004 * S);
      const liner = addMesh(matTier, linerGeo, matboardMat, 'shadowbox_linen_pinboard');
      liner.position.z = backZ + 0.008 * S;

      const spacerGeo = new THREE.BoxGeometry(dims.openingW * 0.88, dims.openingH * 0.88, 0.011 * S);
      const spacer = addMesh(matTier, spacerGeo, backingMat, 'shadowbox_float_spacer');
      spacer.position.z = backZ + 0.013 * S;
    } else {
      const mShape = createRectShapeCCW(innerRabbetW + 0.004 * S, innerRabbetH + 0.004 * S);
      mShape.holes.push(createRectHoleCW(dims.openingW, dims.openingH));
      const mGeo = buildApertureSlab(mShape, matDepth, 0.0014 * S, 0.0016 * S, 1);
      const mMesh = addMesh(matTier, mGeo, matboardMat, 'museum_bevel_matboard');
      mMesh.position.z = matZ;
    }
  }

  // =========================================================================
  // 3. HOUSEHOLD PHOTO PRINT PLANE(S) (AUTO-SIZED & CLICKABLE)
  // =========================================================================
  if (isTriptych) {
    const gap = 0.024 * S;
    const pitch = dims.openingW + gap;
    for (let slot = 0; slot < 3; slot++) {
      const cx = (slot - 1) * pitch;
      const pMat = createPhotoMaterial(slot, dims.openingW / dims.openingH);
      // Slight bleed (+3mm) so beveled matboard overlaps the photo cleanly with zero seam gaps
      const pGeo = new THREE.PlaneGeometry(dims.openingW + 0.006 * S, dims.openingH + 0.006 * S);
      const pMesh = addMesh(photoTier, pGeo, pMat, `photo_print_slot_${slot}`, false, true);
      pMesh.position.set(cx, 0, photoZ);
      pMesh.userData.photoSlot = slot;
    }
  } else if (isOval) {
    const pMat = createPhotoMaterial(0, dims.openingW / dims.openingH);
    const pGeo = buildOvalPhotoGeo(dims.openingW * 0.5 + 0.004 * S, dims.openingH * 0.5 + 0.004 * S);
    const pMesh = addMesh(photoTier, pGeo, pMat, 'photo_print_slot_0', false, true);
    pMesh.position.z = photoZ;
    pMesh.userData.photoSlot = 0;
  } else if (isFloater) {
    // Stretched deep-edge gallery canvas block floating inside the L-channel
    const canvasDepth = frameDepthM * 0.78;
    const stretchGeo = new THREE.BoxGeometry(dims.openingW, dims.openingH, canvasDepth);
    const stretchMesh = addMesh(photoTier, stretchGeo, matboardMat, 'floater_canvas_stretcher', true, true);
    stretchMesh.position.z = photoZ - canvasDepth * 0.5 - 0.0008 * S;

    const pMat = createPhotoMaterial(0, dims.openingW / dims.openingH);
    const pGeo = new THREE.PlaneGeometry(dims.openingW, dims.openingH);
    const pMesh = addMesh(photoTier, pGeo, pMat, 'photo_print_slot_0', false, true);
    pMesh.position.z = photoZ;
    pMesh.userData.photoSlot = 0;
  } else {
    const bleed = isAcrylic ? -0.018 * S : isShadowBox ? 0 : 0.006 * S;
    const pW = Math.max(0.05, dims.openingW + bleed);
    const pH = Math.max(0.05, dims.openingH + bleed);
    const pMat = createPhotoMaterial(0, pW / pH);
    const pGeo = new THREE.PlaneGeometry(pW, pH);
    const pMesh = addMesh(photoTier, pGeo, pMat, 'photo_print_slot_0', false, true);
    pMesh.position.z = photoZ;
    pMesh.userData.photoSlot = 0;
  }

  // =========================================================================
  // 4. FRONT ANTI-REFLECTIVE MUSEUM GLAZING (SKIP FOR CANVAS FLOATER)
  // =========================================================================
  if (!isFloater && !isAcrylic) {
    const glassZ = frontZ - 0.0038 * S;
    if (isOval) {
      const gGeo = buildOvalPhotoGeo(innerRabbetW * 0.5 + 0.002 * S, innerRabbetH * 0.5 + 0.002 * S);
      const gMesh = addMesh(glazingTier, gGeo, glassMat, 'anti_reflective_glazing', false, false);
      gMesh.position.z = glassZ;
      gMesh.renderOrder = 3;
    } else {
      const gGeo = new THREE.PlaneGeometry(innerRabbetW + 0.003 * S, innerRabbetH + 0.003 * S);
      const gMesh = addMesh(glazingTier, gGeo, glassMat, 'anti_reflective_glazing', false, false);
      gMesh.position.z = glassZ;
      gMesh.renderOrder = 3;
    }
  }

  // =========================================================================
  // 5. REAR BACKING BOARD, TURN-BUTTON CLIPS & EASEL / WALL HARDWARE
  // =========================================================================
  if (!isAcrylic && !isFloater) {
    const backThickness = 0.005 * S;
    if (isOval) {
      const bShape = createEllipseShapeCCW(innerRabbetW * 0.5 + 0.003 * S, innerRabbetH * 0.5 + 0.003 * S, 48);
      const bGeo = buildApertureSlab(bShape, backThickness, 0, 0, 1);
      const bMesh = addMesh(backingTier, bGeo, backingMat, 'frame_velvet_backing');
      bMesh.position.z = backZ + backThickness * 0.5;
    } else {
      const bGeo = new THREE.BoxGeometry(innerRabbetW + 0.004 * S, innerRabbetH + 0.004 * S, backThickness);
      const bMesh = addMesh(backingTier, bGeo, backingMat, 'frame_mdf_backing');
      bMesh.position.z = backZ + backThickness * 0.5;

      // 4 black metal swivel turn-button retainer tabs around perimeter
      const tabPositions: Array<[number, number, number]> = [
        [0, innerRabbetH * 0.5 - 0.004 * S, 0],
        [0, -innerRabbetH * 0.5 + 0.004 * S, 0],
        [innerRabbetW * 0.5 - 0.004 * S, 0, Math.PI * 0.5],
        [-innerRabbetW * 0.5 + 0.004 * S, 0, Math.PI * 0.5],
      ];
      tabPositions.forEach(([tx, ty, rotZ], idx) => {
        const tabGeo = new THREE.BoxGeometry(0.018 * S, 0.006 * S, 0.0022 * S);
        const tab = addMesh(backingTier, tabGeo, clipMat, `backing_turn_clip_${idx}`, false, false);
        tab.position.set(tx, ty, backZ - 0.0012 * S);
        tab.rotation.z = rotZ;
      });
    }

    if (isTabletop) {
      // Hinged velvet-backed tabletop easel kickstand leg that rests squarely at y = 0!
      const hingeYInCenter = easelKin.hingeLocalY - dims.outerH * 0.5;
      const easelLegW = Math.min(dims.outerW * 0.34, 0.072 * S);
      const legGeo = new THREE.BoxGeometry(easelLegW, easelKin.kickstandLen, 0.006 * S);
      // Shift leg downward from top hinge pivot
      legGeo.translate(0, -easelKin.kickstandLen * 0.5, 0);

      // Compute exact backward splay angle relative to tilted frame so foot meets y = 0 cleanly
      const hingeWorldY = easelKin.hingeLocalY * Math.cos(easelKin.tiltRad);
      const splayFromVertical = Math.atan2(
        Math.max(0.065, dims.outerH * 0.34),
        Math.max(0.05, hingeWorldY),
      );
      const legMesh = addMesh(backingTier, legGeo, backingMat, 'tabletop_easel_kickstand');
      legMesh.position.set(0, hingeYInCenter, backZ - 0.002 * S);
      legMesh.rotation.x = easelKin.tiltRad + splayFromVertical;

      // Brass hinge knuckle at top of easel kickstand
      const knuckleGeo = new THREE.CylinderGeometry(0.0032 * S, 0.0032 * S, easelLegW * 0.72, 12);
      knuckleGeo.rotateZ(Math.PI * 0.5);
      const knuckle = addMesh(backingTier, knuckleGeo, hardwareMat, 'easel_brass_hinge', false, false);
      knuckle.position.set(0, hingeYInCenter, backZ - 0.003 * S);
    } else {
      // Wall-mount gallery brass D-rings + taut steel hanging wire!
      const wireY = innerRabbetH * 0.24;
      const dx = innerRabbetW * 0.42;
      for (const side of [-1, 1]) {
        const ringGeo = new THREE.TorusGeometry(0.007 * S, 0.0018 * S, 8, 16);
        const ring = addMesh(backingTier, ringGeo, hardwareMat, `wall_dring_${side > 0 ? 'r' : 'l'}`, false, false);
        ring.position.set(side * dx, wireY, backZ - 0.0025 * S);
      }
      const wireCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-dx, wireY, backZ - 0.003 * S),
        new THREE.Vector3(0, wireY + 0.028 * S, backZ - 0.004 * S),
        new THREE.Vector3(dx, wireY, backZ - 0.003 * S),
      ]);
      const wireGeo = new THREE.TubeGeometry(wireCurve, 18, 0.0011 * S, 6, false);
      addMesh(backingTier, wireGeo, hardwareMat, 'wall_hanging_wire', false, false);
    }
  }

  // Live texture hot-swap handler (called when user uploads photo, changes paper look, fit mode, or rotates)
  const refreshPhotoTextures = () => {
    const st = photoFrameStore.getState();
    for (const target of photoSlotTargets) {
      const oldMap = target.material.map;
      const newTex = buildHouseholdPhotoTexture({
        slot: photoFrameStore.getSlot(target.slotIndex),
        openingAspect: target.openingAspect,
        fitMode: st.fitMode,
        paperLook: st.paperLook,
        hasMatBevel: matWidthM > 0.005,
        seed: spec.seed + target.slotIndex * 73,
        maxAnisotropy: spec.isSoftwareGl ? 2 : 8,
        disposables,
      });
      target.material.map = newTex;
      if (!isFloater) {
        target.material.roughness = st.paperLook === 'home_print' ? 0.42 : 0.34;
      }
      target.material.needsUpdate = true;
      if (oldMap) oldMap.dispose();
    }
  };

  // Multi-tier Z-axis Explode separation showing real framing anatomy!
  const applyExplode = (explodeM: number) => {
    const e = THREE.MathUtils.clamp(explodeM, 0, 0.35);
    glazingTier.position.z = e * 0.46;
    mouldingTier.position.z = e * 0.2;
    matTier.position.z = 0;
    photoTier.position.z = -e * 0.18;
    backingTier.position.z = -e * 0.42;
  };

  return {
    root,
    dims,
    slotCount: isTriptych ? 3 : 1,
    glazingTier,
    mouldingTier,
    matTier,
    photoTier,
    backingTier,
    refreshPhotoTextures,
    applyExplode,
    disposables,
  };
}
