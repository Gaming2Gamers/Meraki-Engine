import * as THREE from 'three';
import {
  CalibrationUnit,
  CaliperPoint3D,
  computeCaliperMeasurement,
  formatCalibrationLength,
  getIso2768MediumToleranceMm,
  IsoClearanceGateSpec,
  VrmAnthropometricProfile,
} from '../calibration/isoCalibration';

export interface BuildIsoDimensionCageOptions {
  boundsM: { w: number; h: number; d: number; minY: number };
  unit: CalibrationUnit;
  showDimensionCage: boolean;
  showClearanceGate: boolean;
  clearanceGate: IsoClearanceGateSpec;
  vrmProfile: VrmAnthropometricProfile;
  showVrmDatumCallouts?: boolean;
  vrmStandPos?: [number, number, number];
}

function createMeasurementBadgeSprite(
  primaryText: string,
  secondaryText: string,
  accentCss: string,
  worldHeightM: number,
): THREE.Sprite {
  let texture: THREE.Texture;

  if (typeof document === 'undefined') {
    const fallback = new THREE.DataTexture(new Uint8Array([15, 20, 30, 240]), 1, 1);
    fallback.colorSpace = THREE.SRGBColorSpace;
    fallback.needsUpdate = true;
    texture = fallback;
  } else {
    const canvas = document.createElement('canvas');
    canvas.width = 416;
    canvas.height = 104;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Crisp rounded obsidian technical plate
      const pad = 6;
      const w = canvas.width - pad * 2;
      const h = canvas.height - pad * 2;
      const r = 14;
      ctx.beginPath();
      ctx.moveTo(pad + r, pad);
      ctx.lineTo(pad + w - r, pad);
      ctx.quadraticCurveTo(pad + w, pad, pad + w, pad + r);
      ctx.lineTo(pad + w, pad + h - r);
      ctx.quadraticCurveTo(pad + w, pad + h, pad + w - r, pad + h);
      ctx.lineTo(pad + r, pad + h);
      ctx.quadraticCurveTo(pad, pad + h, pad, pad + h - r);
      ctx.lineTo(pad, pad + r);
      ctx.quadraticCurveTo(pad, pad, pad + r, pad);
      ctx.closePath();

      ctx.fillStyle = 'rgba(13, 17, 26, 0.94)';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = accentCss;
      ctx.stroke();

      // Primary dimension readout
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 33px "JetBrains Mono", "IBM Plex Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(primaryText, canvas.width / 2, secondaryText ? 40 : 52, w - 24);

      if (secondaryText) {
        ctx.fillStyle = accentCss;
        ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.fillText(secondaryText, canvas.width / 2, 74, w - 24);
      }
    }

    const canvasTex = new THREE.CanvasTexture(canvas);
    canvasTex.colorSpace = THREE.SRGBColorSpace;
    canvasTex.minFilter = THREE.LinearFilter;
    canvasTex.magFilter = THREE.LinearFilter;
    canvasTex.needsUpdate = true;
    texture = canvasTex;
  }

  const mat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  const clampedH = THREE.MathUtils.clamp(worldHeightM, 0.045, 2.2);
  sprite.scale.set(clampedH * 4.0, clampedH, 1);
  sprite.renderOrder = 14;
  return sprite;
}

function buildLineSegments(coords: number[], colorHex: number, alwaysOnTop = false): THREE.LineSegments {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(coords), 3));
  const mat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: alwaysOnTop,
    opacity: alwaysOnTop ? 0.92 : 1.0,
    depthTest: !alwaysOnTop,
  });
  const segs = new THREE.LineSegments(geo, mat);
  if (alwaysOnTop) {
    segs.renderOrder = 12;
  }
  return segs;
}

/**
 * Builds the 3D ISO Technical Dimension Cage (X Width, Y Stadia Height, Z Depth/Length),
 * optional VRM 1.0 anthropometric landmark ticks, and optional ISO 21542 / ISO 7176-5 3D Clearance Gate.
 * Mounted strictly inside `studioRig.contextRoot` so `.GLB` exports from `assetRoot` remain 100% pure.
 */
export function buildIsoDimensionCageGroup(options: BuildIsoDimensionCageOptions): THREE.Group {
  const group = new THREE.Group();
  group.name = 'IsoDimensionCageGroup';

  const w = Math.max(0.02, options.boundsM.w);
  const h = Math.max(0.02, options.boundsM.h);
  const d = Math.max(0.02, options.boundsM.d);
  const y0 = Number.isFinite(options.boundsM.minY) ? options.boundsM.minY : 0;
  const maxSpan = Math.max(w, h, d);
  const margin = THREE.MathUtils.clamp(maxSpan * 0.14, 0.045, 1.4);
  const tickHalf = THREE.MathUtils.clamp(maxSpan * 0.032, 0.012, 0.35);
  const badgeHeight = THREE.MathUtils.clamp(maxSpan * 0.085, 0.052, 1.35);

  if (options.showDimensionCage) {
    const cageGroup = new THREE.Group();
    cageGroup.name = 'IsoTechnicalDimensions';

    const halfW = w * 0.5;
    const halfD = d * 0.5;
    const yBase = Math.max(0.004, y0 + 0.004);

    // 1. Width (X) — Amber (#f59e0b) along front baseline (z = +halfD + margin)
    const zFront = halfD + margin;
    const xCoords: number[] = [
      // Witness extension lines from asset corners to dimension line
      -halfW, yBase, halfD + margin * 0.16, -halfW, yBase, zFront + tickHalf,
      halfW, yBase, halfD + margin * 0.16, halfW, yBase, zFront + tickHalf,
      // Main X dimension span
      -halfW, yBase, zFront, halfW, yBase, zFront,
      // Architectural 45° / cross ticks at ends
      -halfW, yBase - tickHalf * 0.6, zFront - tickHalf, -halfW, yBase + tickHalf * 0.6, zFront + tickHalf,
      halfW, yBase - tickHalf * 0.6, zFront - tickHalf, halfW, yBase + tickHalf * 0.6, zFront + tickHalf,
    ];
    cageGroup.add(buildLineSegments(xCoords, 0xf59e0b));

    const wTol = getIso2768MediumToleranceMm(w * 1000);
    const widthBadge = createMeasurementBadgeSprite(
      `W ${formatCalibrationLength(w, options.unit)}`,
      `ISO X · ±${wTol.toFixed(1)} mm`,
      '#f59e0b',
      badgeHeight,
    );
    widthBadge.position.set(0, yBase + badgeHeight * 0.62, zFront + tickHalf * 0.6);
    cageGroup.add(widthBadge);

    // 2. Depth / Length (Z) — Sky Cyan (#38bdf8) along right baseline (x = +halfW + margin)
    const xRight = halfW + margin;
    const zCoords: number[] = [
      halfW + margin * 0.16, yBase, -halfD, xRight + tickHalf, yBase, -halfD,
      halfW + margin * 0.16, yBase, halfD, xRight + tickHalf, yBase, halfD,
      xRight, yBase, -halfD, xRight, yBase, halfD,
      xRight - tickHalf, yBase - tickHalf * 0.6, -halfD, xRight + tickHalf, yBase + tickHalf * 0.6, -halfD,
      xRight - tickHalf, yBase - tickHalf * 0.6, halfD, xRight + tickHalf, yBase + tickHalf * 0.6, halfD,
    ];
    cageGroup.add(buildLineSegments(zCoords, 0x38bdf8));

    const dTol = getIso2768MediumToleranceMm(d * 1000);
    const depthBadge = createMeasurementBadgeSprite(
      `L ${formatCalibrationLength(d, options.unit)}`,
      `ISO Z · ±${dTol.toFixed(1)} mm`,
      '#38bdf8',
      badgeHeight,
    );
    depthBadge.position.set(xRight + tickHalf * 0.6, yBase + badgeHeight * 0.62, 0);
    cageGroup.add(depthBadge);

    // 3. Height (Y) Stadia Pole — Emerald (#10b981) at right-rear corner (x = +halfW + margin, z = -halfD)
    const yTop = y0 + h;
    const zPole = -halfD;
    const yCoords: number[] = [
      halfW + margin * 0.16, yBase, zPole, xRight + tickHalf, yBase, zPole,
      halfW + margin * 0.16, yTop, zPole, xRight + tickHalf, yTop, zPole,
      xRight, yBase, zPole, xRight, yTop, zPole,
      xRight - tickHalf, yBase, zPole, xRight + tickHalf, yBase, zPole,
      xRight - tickHalf, yTop, zPole, xRight + tickHalf, yTop, zPole,
    ];

    // Add graduated metric stadia ticks along the vertical height pole
    const stepM = h <= 0.4 ? 0.05 : h <= 2.5 ? 0.25 : h <= 10 ? 1.0 : 5.0;
    for (let ty = y0 + stepM; ty < yTop - stepM * 0.25; ty += stepM) {
      yCoords.push(xRight - tickHalf * 0.55, ty, zPole, xRight + tickHalf * 0.55, ty, zPole);
    }
    cageGroup.add(buildLineSegments(yCoords, 0x10b981));

    const hTol = getIso2768MediumToleranceMm(h * 1000);
    const heightBadge = createMeasurementBadgeSprite(
      `H ${formatCalibrationLength(h, options.unit)}`,
      `ISO Y · ±${hTol.toFixed(1)} mm`,
      '#10b981',
      badgeHeight,
    );
    heightBadge.position.set(xRight + badgeHeight * 1.65, y0 + h * 0.55, zPole);
    cageGroup.add(heightBadge);

    // Subtle top wireframe bounding crown box so exact envelope limits read clearly in 3D
    const crownBoxCoords: number[] = [
      -halfW, yTop, -halfD, halfW, yTop, -halfD,
      halfW, yTop, -halfD, halfW, yTop, halfD,
      halfW, yTop, halfD, -halfW, yTop, halfD,
      -halfW, yTop, halfD, -halfW, yTop, -halfD,
      -halfW, yBase, -halfD, -halfW, yTop, -halfD,
      halfW, yBase, -halfD, halfW, yTop, -halfD,
      halfW, yBase, halfD, halfW, yTop, halfD,
      -halfW, yBase, halfD, -halfW, yTop, halfD,
    ];
    const crownMat = new THREE.LineBasicMaterial({
      color: 0x64748b,
      transparent: true,
      opacity: 0.35,
    });
    const crownGeo = new THREE.BufferGeometry();
    crownGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(crownBoxCoords), 3));
    cageGroup.add(new THREE.LineSegments(crownGeo, crownMat));

    group.add(cageGroup);
  }

  // Optional 3D VRM Anthropometric Stature Badge above the VRM reference figure
  if (options.showVrmDatumCallouts && options.vrmStandPos) {
    const [vx, vy, vz] = options.vrmStandPos;
    const vp = options.vrmProfile;
    const vrmGroup = new THREE.Group();
    vrmGroup.name = 'IsoVrmDatumCallout';
    const vrmBadgeH = THREE.MathUtils.clamp(vp.statureM * 0.055, 0.068, 0.14);
    const vrmBadge = createMeasurementBadgeSprite(
      `VRM ${formatCalibrationLength(vp.statureM, options.unit)}`,
      `${vp.standardRef} · Eye ${formatCalibrationLength(vp.eyeHeightM, options.unit)}`,
      '#e59a38',
      vrmBadgeH,
    );
    vrmBadge.position.set(vx, vy + vp.statureM + vrmBadgeH * 0.85, vz);
    vrmGroup.add(vrmBadge);
    group.add(vrmGroup);
  }

  // Optional 3D ISO Clearance Gate (ISO 21542 815×2032mm Accessible Doorway + ISO 7176-5 700×1200mm Floor Envelope)
  if (options.showClearanceGate) {
    const cg = options.clearanceGate;
    const gateGroup = new THREE.Group();
    gateGroup.name = 'IsoClearanceGate3D';

    const hw = cg.gateWidthM * 0.5;
    const gh = cg.gateHeightM;
    const fhw = cg.floorBoxWidthM * 0.5;
    const fhd = cg.floorBoxDepthM * 0.5;
    const fy = 0.006;

    const gatePass = cg.fitsGateWidth && cg.fitsGateHeight;
    const gateHex = gatePass ? 0x10b981 : 0xf59e0b;
    const gateCss = gatePass ? '#10b981' : '#f59e0b';

    // 1. Vertical Doorway / Portal Frame at z = 0 with depth jambs (±0.04m) so it reads like a real architectural gauge
    const jambZ = Math.min(0.05, cg.floorBoxDepthM * 0.05);
    const portalCoords: number[] = [
      // Front portal arch
      -hw, fy, jambZ, -hw, gh, jambZ,
      hw, fy, jambZ, hw, gh, jambZ,
      -hw, gh, jambZ, hw, gh, jambZ,
      // Rear portal arch
      -hw, fy, -jambZ, -hw, gh, -jambZ,
      hw, fy, -jambZ, hw, gh, -jambZ,
      -hw, gh, -jambZ, hw, gh, -jambZ,
      // Jamb cross-ties
      -hw, fy, -jambZ, -hw, fy, jambZ,
      hw, fy, -jambZ, hw, fy, jambZ,
      -hw, gh, -jambZ, -hw, gh, jambZ,
      hw, gh, -jambZ, hw, gh, jambZ,
    ];
    gateGroup.add(buildLineSegments(portalCoords, gateHex));

    // Translucent laser threshold curtain inside the doorway frame
    const curtainGeo = new THREE.PlaneGeometry(cg.gateWidthM, cg.gateHeightM);
    const curtainMat = new THREE.MeshBasicMaterial({
      color: gateHex,
      transparent: true,
      opacity: 0.055,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const curtainMesh = new THREE.Mesh(curtainGeo, curtainMat);
    curtainMesh.position.set(0, cg.gateHeightM * 0.5, 0);
    curtainMesh.renderOrder = 4;
    gateGroup.add(curtainMesh);

    const marginSign = cg.gateWidthMarginMm >= 0 ? '+' : '';
    const gateBadgeH = THREE.MathUtils.clamp(cg.gateHeightM * 0.048, 0.075, 0.85);
    const gateBadge = createMeasurementBadgeSprite(
      `${cg.standardRef.split('/')[0].trim()} · ${formatCalibrationLength(cg.gateWidthM, options.unit)} W`,
      `${gatePass ? 'CLEARS' : 'EXCEEDS'} (${marginSign}${cg.gateWidthMarginMm} mm margin)`,
      gateCss,
      gateBadgeH,
    );
    gateBadge.position.set(0, gh + gateBadgeH * 0.72, 0);
    gateGroup.add(gateBadge);

    // 2. Floor Envelope Box (ISO 7176-5 700×1200mm Mobility / Chassis Platform Box)
    const floorHex = cg.fitsFloorBox ? 0x22d3ee : 0xf97316;
    const floorCss = cg.fitsFloorBox ? '#22d3ee' : '#f97316';
    const corner = Math.min(0.12, Math.min(fhw, fhd) * 0.32);
    const floorCoords: number[] = [
      // Outer perimeter rectangle
      -fhw, fy, -fhd, fhw, fy, -fhd,
      fhw, fy, -fhd, fhw, fy, fhd,
      fhw, fy, fhd, -fhw, fy, fhd,
      -fhw, fy, fhd, -fhw, fy, -fhd,
      // Inner corner L-ticks for precision floor bay aesthetic
      -fhw + corner, fy + 0.002, -fhd + 0.02, -fhw + 0.02, fy + 0.002, -fhd + 0.02,
      -fhw + 0.02, fy + 0.002, -fhd + 0.02, -fhw + 0.02, fy + 0.002, -fhd + corner,
      fhw - corner, fy + 0.002, -fhd + 0.02, fhw - 0.02, fy + 0.002, -fhd + 0.02,
      fhw - 0.02, fy + 0.002, -fhd + 0.02, fhw - 0.02, fy + 0.002, -fhd + corner,
      fhw - corner, fy + 0.002, fhd - 0.02, fhw - 0.02, fy + 0.002, fhd - 0.02,
      fhw - 0.02, fy + 0.002, fhd - 0.02, fhw - 0.02, fy + 0.002, fhd - corner,
      -fhw + corner, fy + 0.002, fhd - 0.02, -fhw + 0.02, fy + 0.002, fhd - 0.02,
      -fhw + 0.02, fy + 0.002, fhd - 0.02, -fhw + 0.02, fy + 0.002, fhd - corner,
    ];
    gateGroup.add(buildLineSegments(floorCoords, floorHex));

    const floorBadge = createMeasurementBadgeSprite(
      `Floor Bay ${Math.round(cg.floorBoxWidthM * 1000)}×${Math.round(cg.floorBoxDepthM * 1000)} mm`,
      cg.fitsFloorBox
        ? `ISO Envelope PASS (+${cg.floorWidthMarginMm}W / +${cg.floorDepthMarginMm}L mm)`
        : `Envelope Δ (${cg.floorWidthMarginMm}W / ${cg.floorDepthMarginMm}L mm)`,
      floorCss,
      gateBadgeH * 0.88,
    );
    floorBadge.position.set(0, fy + gateBadgeH * 0.52, -fhd - gateBadgeH * 0.45);
    gateGroup.add(floorBadge);

    group.add(gateGroup);
  }

  return group;
}

/**
 * Builds the interactive 3D Two-Point Laser Caliper overlay (`Point A -> Point B`)
 * with endpoint reticles, direct Euclidean beam, orthogonal ΔX/ΔY/ΔZ projections,
 * and a floating 3D midpoint badge.
 */
export function buildCaliperGizmoGroup(
  pointA: CaliperPoint3D | null,
  pointB: CaliperPoint3D | null,
  unit: CalibrationUnit,
  assetSpanM = 1.0,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'IsoLaserCaliperGroup';
  if (!pointA) return group;

  const spanRef = pointB
    ? Math.max(
        0.12,
        Math.hypot(
          pointB.positionM[0] - pointA.positionM[0],
          pointB.positionM[1] - pointA.positionM[1],
          pointB.positionM[2] - pointA.positionM[2],
        ),
        assetSpanM * 0.35,
      )
    : Math.max(0.18, assetSpanM * 0.45);

  const markerRadius = THREE.MathUtils.clamp(spanRef * 0.022, 0.008, 0.18);
  const badgeHeight = THREE.MathUtils.clamp(spanRef * 0.11, 0.052, 0.95);

  const addEndpointMarker = (pt: CaliperPoint3D, hex: number, tag: 'A' | 'B') => {
    const sphereGeo = new THREE.SphereGeometry(markerRadius, 14, 12);
    const sphereMat = new THREE.MeshBasicMaterial({
      color: hex,
      depthTest: false,
      transparent: true,
      opacity: 0.96,
    });
    const sphere = new THREE.Mesh(sphereGeo, sphereMat);
    sphere.position.set(pt.positionM[0], pt.positionM[1], pt.positionM[2]);
    sphere.renderOrder = 13;
    group.add(sphere);

    const ringGeo = new THREE.RingGeometry(markerRadius * 1.45, markerRadius * 1.9, 20);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: hex,
      side: THREE.DoubleSide,
      depthTest: false,
      transparent: true,
      opacity: 0.85,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(pt.positionM[0], pt.positionM[1], pt.positionM[2]);
    ring.renderOrder = 13;
    group.add(ring);

    if (!pointB && tag === 'A') {
      const aBadge = createMeasurementBadgeSprite(
        `Point A · ${pt.label}`,
        'Click Point B on 3D surface to measure',
        '#22d3ee',
        badgeHeight * 0.85,
      );
      aBadge.position.set(
        pt.positionM[0],
        pt.positionM[1] + badgeHeight * 0.9,
        pt.positionM[2],
      );
      group.add(aBadge);
    }
  };

  addEndpointMarker(pointA, 0x22d3ee, 'A');

  if (pointB) {
    addEndpointMarker(pointB, 0xf59e0b, 'B');
    const meas = computeCaliperMeasurement(pointA, pointB);
    const [ax, ay, az] = pointA.positionM;
    const [bx, by, bz] = pointB.positionM;

    // Direct Euclidean laser line A -> B (always visible through geometry so sunken/interior spans read cleanly)
    group.add(buildLineSegments([ax, ay, az, bx, by, bz], 0x22d3ee, true));

    // Orthogonal ΔX, ΔY, ΔZ projection legs when span has multi-axis components
    if (Math.abs(meas.deltaM[0]) > 0.003) {
      group.add(buildLineSegments([ax, ay, az, bx, ay, az], 0xf59e0b, true));
    }
    if (Math.abs(meas.deltaM[1]) > 0.003) {
      group.add(buildLineSegments([bx, ay, az, bx, by, az], 0x10b981, true));
    }
    if (Math.abs(meas.deltaM[2]) > 0.003) {
      group.add(buildLineSegments([bx, by, az, bx, by, bz], 0x38bdf8, true));
    }

    const midBadge = createMeasurementBadgeSprite(
      formatCalibrationLength(meas.distanceM, unit),
      `±${meas.iso2768ToleranceMm.toFixed(1)} mm (ISO 2768-m) · ${meas.slopeDeg.toFixed(1)}°`,
      '#22d3ee',
      badgeHeight,
    );
    midBadge.position.set(
      meas.midpointM[0],
      meas.midpointM[1] + badgeHeight * 0.68,
      meas.midpointM[2],
    );
    group.add(midBadge);
  }

  return group;
}
