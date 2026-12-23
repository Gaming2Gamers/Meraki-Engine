export type FrameArchetypeId =
  | 'frame_tabletop_portrait'
  | 'frame_gallery_matted'
  | 'frame_ornate_baroque'
  | 'frame_canvas_floater'
  | 'frame_oval_heirloom'
  | 'frame_collage_triptych'
  | 'frame_shadow_box'
  | 'frame_acrylic_magnetic';

export type PhotoFitMode = 'auto_frame' | 'cover' | 'border_fit';

export type PhotoPaperLook = 'home_print' | 'original' | 'vintage_film' | 'heirloom_bw';

export interface AutoFrameDimensions {
  /** Clamped aspect ratio (width / height) applied to the opening */
  aspectRatio: number;
  /** Visible inner photo opening width in meters */
  openingW: number;
  /** Visible inner photo opening height in meters */
  openingH: number;
  /** Total outer width of the frame including mat and moulding in meters */
  outerW: number;
  /** Total outer height of the frame including mat and moulding in meters */
  outerH: number;
  orientation: 'Portrait' | 'Landscape' | 'Square';
  /** Friendly real-world household print size label (e.g. '8×10" Portrait') */
  printSizeLabel: string;
}

export interface ImageDrawRect {
  /** Source crop rectangle in source image pixels */
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** Destination draw rectangle in output canvas pixels */
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  /** Optional inner white household photo paper border width in px */
  borderPx: number;
}

export interface EaselStandKinematics {
  /** Backward tilt angle of the standing frame in radians (positive = leans back) */
  tiltRad: number;
  /** Y center of the tilted frame so bottom edge rests strictly at y = 0 */
  frameBottomY: number;
  /** Z depth of the rear kickstand foot resting cleanly at y = 0 */
  kickstandFootZ: number;
  /** Length of the hinged rear easel leg in meters */
  kickstandLen: number;
  /** Hinge height along the frame back in local frame coordinates */
  hingeLocalY: number;
}

/**
 * Clamps arbitrary photo aspect ratios into physically realistic household frame bounds
 * while preserving portrait/landscape orientation cleanly.
 */
export function clampFrameAspect(rawAspect: number): number {
  if (!Number.isFinite(rawAspect) || rawAspect <= 0) return 0.8;
  return Math.max(0.5, Math.min(2.05, rawAspect));
}

/**
 * Classifies a photo's natural aspect ratio into a familiar household print label.
 */
export function computeHouseholdPrintLabel(aspect: number, baseAreaScale = 1): string {
  const a = clampFrameAspect(aspect);
  const orient = a > 1.07 ? 'Landscape' : a < 0.93 ? 'Portrait' : 'Square';
  const ratio = a >= 1 ? a : 1 / a;

  let inches = '8×10"';
  if (orient === 'Square') {
    inches = baseAreaScale > 1.2 ? '12×12"' : '8×8"';
  } else if (ratio >= 1.65) {
    inches = baseAreaScale > 1.2 ? '12×24"' : '6×12"';
  } else if (ratio >= 1.42) {
    inches = baseAreaScale > 1.2 ? '16×24"' : '4×6"';
  } else if (ratio >= 1.28) {
    inches = baseAreaScale > 1.2 ? '11×14"' : '5×7"';
  } else {
    inches = baseAreaScale > 1.2 ? '16×20"' : '8×10"';
  }
  return `${inches} ${orient}`;
}

/**
 * Computes physically balanced 3D frame and photo opening dimensions in meters
 * so uploading any portrait, landscape, or square photo automatically resizes
 * the frame while preserving constant visual mass/area (never comically giant or tiny).
 */
export function computeAutoFrameDimensions(params: {
  imageWidth: number;
  imageHeight: number;
  /** Target diagonal/area reference side in meters for a 1:1 opening */
  baseOpeningSideM: number;
  /** Matboard border width around opening in meters (0 for frameless/floater) */
  matWidthM: number;
  /** Frame moulding face width in meters */
  mouldingWidthM: number;
  /** Explicit override aspect ratio if user manually adjusts slider */
  overrideAspect?: number;
}): AutoFrameDimensions {
  const rawAspect =
    params.overrideAspect && params.overrideAspect > 0
      ? params.overrideAspect
      : params.imageWidth > 0 && params.imageHeight > 0
        ? params.imageWidth / params.imageHeight
        : 0.8;

  const aspect = clampFrameAspect(rawAspect);
  // Constant-area scaling: openingW * openingH = baseOpeningSideM^2
  const area = Math.max(0.015, params.baseOpeningSideM * params.baseOpeningSideM);
  const openingW = Math.sqrt(area * aspect);
  const openingH = area / openingW;

  const outerW = openingW + (params.matWidthM + params.mouldingWidthM) * 2;
  const outerH = openingH + (params.matWidthM + params.mouldingWidthM) * 2;

  const orientation: 'Portrait' | 'Landscape' | 'Square' =
    aspect > 1.07 ? 'Landscape' : aspect < 0.93 ? 'Portrait' : 'Square';

  return {
    aspectRatio: Number(aspect.toFixed(3)),
    openingW,
    openingH,
    outerW,
    outerH,
    orientation,
    printSizeLabel: computeHouseholdPrintLabel(aspect, params.baseOpeningSideM / 0.22),
  };
}

/**
 * Computes exact source crop and destination draw coordinates for mapping any uploaded
 * photo into a frame's texture canvas with zero stretching or distortion.
 */
export function computeImageDrawRect(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  fitMode: PhotoFitMode,
): ImageDrawRect {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const safeDstW = Math.max(1, dstW);
  const safeDstH = Math.max(1, dstH);

  const srcAspect = safeSrcW / safeSrcH;
  const dstAspect = safeDstW / safeDstH;

  if (fitMode === 'border_fit') {
    const borderPx = Math.round(Math.min(safeDstW, safeDstH) * 0.055);
    const innerW = Math.max(8, safeDstW - borderPx * 2);
    const innerH = Math.max(8, safeDstH - borderPx * 2);
    const innerAspect = innerW / innerH;

    let dw = innerW;
    let dh = innerH;
    if (srcAspect > innerAspect) {
      dh = innerW / srcAspect;
    } else {
      dw = innerH * srcAspect;
    }
    const dx = Math.round((safeDstW - dw) * 0.5);
    const dy = Math.round((safeDstH - dh) * 0.5);
    return {
      sx: 0,
      sy: 0,
      sw: safeSrcW,
      sh: safeSrcH,
      dx,
      dy,
      dw: Math.round(dw),
      dh: Math.round(dh),
      borderPx,
    };
  }

  // 'auto_frame' and 'cover' use smart center-weighted cover crop (zero bars, zero stretch)
  let sw = safeSrcW;
  let sh = safeSrcH;
  let sx = 0;
  let sy = 0;

  if (srcAspect > dstAspect) {
    // Source is wider -> crop horizontally, centered
    sw = safeSrcH * dstAspect;
    sx = (safeSrcW - sw) * 0.5;
  } else if (srcAspect < dstAspect) {
    // Source is taller -> crop vertically with slight upper bias (42% from top) to preserve faces/heads in household portraits!
    sh = safeSrcW / dstAspect;
    sy = (safeSrcH - sh) * 0.42;
  }

  return {
    sx,
    sy,
    sw,
    sh,
    dx: 0,
    dy: 0,
    dw: safeDstW,
    dh: safeDstH,
    borderPx: 0,
  };
}

/**
 * Solves exact grounding kinematics for tabletop frames leaning back on a hinged easel leg
 * so both the bottom front bezel and the rear kickstand tip touch y = 0 simultaneously.
 */
export function solveEaselStandKinematics(
  outerH: number,
  frameDepth: number,
  tiltDeg = 12,
): EaselStandKinematics {
  const tiltRad = (tiltDeg * Math.PI) / 180;
  // Hinge mounted at 58% of frame height along the rear backing face (-frameDepth/2)
  const hingeLocalY = outerH * 0.58;
  // When frame pivots around its bottom-rear corner (y=0, z=0) by -tiltRad (leaning back toward -Z):
  // World position of hinge on the back face:
  const hingeWorldY = hingeLocalY * Math.cos(tiltRad);
  const hingeWorldZ = -hingeLocalY * Math.sin(tiltRad) - frameDepth * 0.5 * Math.cos(tiltRad);

  // Kickstand swings further back so it creates a stable tripod triangle resting on y = 0
  const kickstandSpreadZ = Math.max(0.065, outerH * 0.34);
  const kickstandFootZ = hingeWorldZ - kickstandSpreadZ;
  const kickstandLen = Math.hypot(hingeWorldY, kickstandSpreadZ);

  return {
    tiltRad,
    frameBottomY: 0,
    kickstandFootZ,
    kickstandLen,
    hingeLocalY,
  };
}
