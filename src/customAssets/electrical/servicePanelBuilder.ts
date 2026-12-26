import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  AssetInteractiveBridge,
  GeneratedAssetHandle,
  ServicePanelOverlaySnapshot,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { hash01 } from '../../utils/hash';
import { bevelRawPrimitiveGeometry } from '../../utils/universalCadBeveler';
import {
  BranchBreakerSpec,
  BreakerState,
  createDefaultBreakerStates,
  evaluateServicePanelTelemetry,
  getBreakersForArchetype,
  getServicePanelArchetype,
  PanelScenarioId,
  ServicePanelArchetypeSpec,
} from './servicePanelMath';

function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function tagInteractivePart(
  obj: THREE.Object3D,
  meta: { partId: string; label: string; description: string },
): void {
  obj.userData.interactivePartId = meta.partId;
  obj.userData.partLabel = meta.label;
  obj.userData.partDescription = meta.description;
}

const DOOR_MAX_OPEN_RAD = -1.98; // swings open left ~113°

function safeMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  let addedTris = 0;
  const maxAddedTris = 4200;
  const prepared = geos.map((raw) => {
    let source = raw;
    if (addedTris < maxAddedTris && (raw.type === 'BoxGeometry' || raw.type === 'CylinderGeometry')) {
      const beveled = bevelRawPrimitiveGeometry(raw, 'chamfer', { boxSegments: 1 });
      if (beveled) {
        const oldTris = raw.index
          ? raw.index.count / 3
          : (raw.getAttribute('position')?.count ?? 0) / 3;
        const newTris = beveled.index
          ? beveled.index.count / 3
          : (beveled.getAttribute('position')?.count ?? 0) / 3;
        if (addedTris + Math.max(0, newTris - oldTris) <= maxAddedTris) {
          addedTris += Math.max(0, newTris - oldTris);
          source = beveled;
        } else {
          beveled.dispose();
        }
      }
    }
    const g = source.index ? source.toNonIndexed() : source.clone();
    if (source !== raw) source.dispose();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) {
      const count = g.getAttribute('position').count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    raw.dispose();
    return g;
  });
  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  return merged;
}

function createCwRectHole(cx: number, cy: number, w: number, h: number): THREE.Path {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hole = new THREE.Path();
  // Clockwise winding inside CCW outer shape
  hole.moveTo(cx - hw, cy - hh);
  hole.lineTo(cx - hw, cy + hh);
  hole.lineTo(cx + hw, cy + hh);
  hole.lineTo(cx + hw, cy - hh);
  hole.closePath();
  return hole;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const rr = Math.min(r, hw * 0.25, hh * 0.25);
  const s = new THREE.Shape();
  // Counter-clockwise outer contour
  s.moveTo(-hw + rr, -hh);
  s.lineTo(hw - rr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rr);
  s.lineTo(hw, hh - rr);
  s.quadraticCurveTo(hw, hh, hw - rr, hh);
  s.lineTo(-hw + rr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rr);
  s.lineTo(-hw, -hh + rr);
  s.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);
  return s;
}

function createPanelEnamelTexture(baseHex: string, seed: number): THREE.CanvasTexture | null {
  return createCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4200; i++) {
      const px = hash01(i * 3 + 1, seed) * w;
      const py = hash01(i * 3 + 2, seed) * h;
      const lum = hash01(i * 3 + 3, seed);
      const sz = 1 + (lum > 0.72 ? 2 : 1);
      ctx.fillStyle = lum > 0.5 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.045)';
      ctx.fillRect(px, py, sz, sz);
    }
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(255,255,255,0.06)');
    grad.addColorStop(0.5, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
}

function createDeadfrontWarningTexture(spec: ServicePanelArchetypeSpec): THREE.CanvasTexture | null {
  return createCanvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f4f4f1';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#f4f4f1';
    ctx.fillRect(16, 16, w - 32, h - 32);

    ctx.fillStyle = '#ea580c';
    ctx.fillRect(20, 20, w - 40, 62);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('▲ WARNING · ARC FLASH', w * 0.5, 51);

    ctx.fillStyle = '#111827';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`${spec.mainAmps}A · 120/240V AC · 1Φ 3W`, w * 0.5, 118);

    ctx.font = 'bold 18px sans-serif';
    ctx.fillStyle = '#334155';
    ctx.fillText(`${spec.nemaRating.toUpperCase()} · ${spec.spaces} SPACE LOAD CENTER`, w * 0.5, 156);

    ctx.fillStyle = '#b91c1c';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('DE-ENERGIZE BEFORE REMOVING DEADFRONT', w * 0.5, 194);

    ctx.fillStyle = '#475569';
    ctx.font = '13px monospace';
    ctx.fillText(
      spec.id === 'subpanel_100a'
        ? 'SUB-PANEL: NEUTRAL ISOLATED (NEC 250.24)'
        : 'MAIN SERVICE: NEUTRAL BONDED TO GROUND',
      w * 0.5,
      222,
    );
  });
}

function createDirectoryCardTexture(
  spec: ServicePanelArchetypeSpec,
  breakers: BranchBreakerSpec[],
): THREE.CanvasTexture | null {
  return createCanvasTexture(512, 768, (ctx, w, h) => {
    ctx.fillStyle = '#efe9d5';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, w - 28, h - 28);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(14, 14, w - 28, 74);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CIRCUIT DIRECTORY', w * 0.5, 48);
    ctx.font = '15px monospace';
    ctx.fillStyle = '#fde68a';
    ctx.fillText(`${spec.label.toUpperCase()} · ${spec.mainAmps}A`, w * 0.5, 74);

    const topY = 108;
    const rowH = Math.min(62, Math.floor((h - 160) / Math.max(6, spec.rowsPerSide)));
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(22, topY - 24, w - 44, 24);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('ODD / LEFT BUS', 30, topY - 7);
    ctx.textAlign = 'right';
    ctx.fillText('EVEN / RIGHT BUS', w - 30, topY - 7);

    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, topY - 24);
    ctx.lineTo(w * 0.5, topY + spec.rowsPerSide * rowH);
    ctx.stroke();

    for (let r = 0; r < spec.rowsPerSide; r++) {
      const y = topY + r * rowH;
      ctx.fillStyle = r % 2 === 0 ? '#f8f5ea' : '#ebe4cd';
      ctx.fillRect(22, y, w - 44, rowH);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      ctx.strokeRect(22, y, w - 44, rowH);
    }

    for (const b of breakers) {
      const xStart = b.side === 'left' ? 28 : w * 0.5 + 8;
      const yCenter = topY + (b.rowStart + b.poles * 0.5) * rowH;
      ctx.textAlign = 'left';
      ctx.fillStyle = b.poles === 2 ? '#b45309' : '#1e3a8a';
      ctx.font = 'bold 17px monospace';
      ctx.fillText(`${b.slotLabel}`, xStart, yCenter - 8);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(
        `${b.ratedAmps}A ${b.poles === 2 ? '2P' : b.protection === 'gfci' ? 'GFCI' : b.protection === 'afci' ? 'AFCI' : b.protection === 'dual' ? 'DF' : '1P'}`,
        xStart + 48,
        yCenter - 8,
      );
      ctx.fillStyle = '#334155';
      ctx.font = '14px sans-serif';
      ctx.fillText(b.shortLabel, xStart, yCenter + 14);
    }

    ctx.fillStyle = '#475569';
    ctx.font = '12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('L1 = BLACK PHASE   |   L2 = RED PHASE   |   N = WHITE   |   G = BARE CU', w * 0.5, h - 30);
  });
}

function createMeterFaceTexture(seed: number): THREE.CanvasTexture | null {
  return createCanvasTexture(256, 256, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.fillStyle = '#14171c';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 114, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#e5e7eb';
    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#8aa190';
    ctx.fillRect(46, 76, 164, 42);
    ctx.strokeStyle = '#374151';
    ctx.lineWidth = 2;
    ctx.strokeRect(46, 76, 164, 42);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const reading = String(42180 + Math.floor(hash01(11, seed) * 18000)).padStart(6, '0');
    ctx.fillText(reading, cx, 98);

    ctx.font = 'bold 14px sans-serif';
    ctx.fillStyle = '#1f2937';
    ctx.fillText('kWh · CL200 · 240V 3W', cx, 138);
    ctx.font = '12px monospace';
    ctx.fillStyle = '#475569';
    ctx.fillText('TYPE 2S · Kh 7.2', cx, 184);
  });
}

function createBreakerHandleGeo(): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(0.011, 0.014, 0.022);
  geo.translate(0, 0, 0.011);
  return geo;
}

export function buildServicePanelAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const seed = recipe.seed || 2001;
  const spec = getServicePanelArchetype(recipe.geometryParams.archetype ?? 0);
  const breakers = getBreakersForArchetype(spec.id);
  const mountStyle = Math.round(recipe.geometryParams.mountStyle ?? 0);
  const useStudBay = mountStyle === 0;

  const root = new THREE.Group();
  root.name = `ServicePanel_${spec.id}`;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- Shared PBR Materials ---
  const enamelTex = createPanelEnamelTexture(spec.enclosureHex, seed);
  if (enamelTex) track(enamelTex);
  const enamelMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      ...(enamelTex ? { map: enamelTex } : {}),
      roughness: 0.42,
      metalness: 0.52,
      clearcoat: 0.22,
      clearcoatRoughness: 0.38,
    }),
  );

  const galvSteelMat = track(new THREE.MeshStandardMaterial({ color: '#9aa2ab', roughness: 0.35, metalness: 0.84 }));
  const darkSteelMat = track(new THREE.MeshStandardMaterial({ color: '#252a32', roughness: 0.45, metalness: 0.65 }));
  const copperMat = track(new THREE.MeshStandardMaterial({ color: '#c97843', roughness: 0.26, metalness: 0.92 }));
  const tinBusMat = track(new THREE.MeshStandardMaterial({ color: '#d4d8de', roughness: 0.24, metalness: 0.92 }));
  const brassMat = track(new THREE.MeshStandardMaterial({ color: '#d1a847', roughness: 0.28, metalness: 0.9 }));
  const bakeliteMat = track(new THREE.MeshStandardMaterial({ color: '#1b1e23', roughness: 0.56, metalness: 0.08 }));
  const breakerBodyMat = track(new THREE.MeshStandardMaterial({ color: '#23262b', roughness: 0.48, metalness: 0.05 }));
  const tripFlagMat = track(
    new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 0.55, roughness: 0.35 }),
  );
  const greenBondMat = track(
    new THREE.MeshStandardMaterial({ color: '#16a34a', emissive: '#14532d', emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.45 }),
  );
  const wireBlackMat = track(new THREE.MeshStandardMaterial({ color: '#17191d', roughness: 0.52 }));
  const wireRedMat = track(new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.52 }));
  const wireWhiteMat = track(new THREE.MeshStandardMaterial({ color: '#eae8df', roughness: 0.56 }));
  const wireYellowMat = track(new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.52 }));
  const wireOrangeMat = track(new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.52 }));
  const ceramicMat = track(new THREE.MeshStandardMaterial({ color: '#dfd9cc', roughness: 0.28, metalness: 0.02 }));
  const woodMat = track(new THREE.MeshStandardMaterial({ color: '#b88f5e', roughness: 0.82, metalness: 0.0 }));
  const meterGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#e6f2ff',
      roughness: 0.08,
      metalness: 0.05,
      transmission: 0.65,
      transparent: true,
      opacity: 0.45,
      ior: 1.5,
    }),
  );

  const W = spec.widthM;
  const H = spec.heightM;
  const D = spec.depthM;
  const wallT = 0.004;
  const panelBottomY = useStudBay ? Math.max(0.86, 1.32 - H * 0.5) : 0.0;
  const panelCenterY = panelBottomY + H * 0.5;

  const tmpMat = new THREE.Matrix4();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3(1, 1, 1);

  // --- OPTIONAL 16"-OC ARCHITECTURAL UTILITY STUD BAY (MERGED INTO 1 DRAW CALL) ---
  if (useStudBay) {
    const studBayGroup = new THREE.Group();
    studBayGroup.name = 'UtilityStudBay';
    const studW = 0.038;
    const studD = 0.089;
    const studH = Math.max(1.88, panelBottomY + H + 0.32);
    const innerSpan = W + 0.006;
    const studZ = -D * 0.5 + studD * 0.5 - 0.01;

    const woodParts: THREE.BufferGeometry[] = [];
    const sill = new THREE.BoxGeometry(innerSpan + studW * 2 + 0.14, 0.038, studD + 0.05);
    sill.translate(0, 0.019, studZ);
    woodParts.push(sill);

    const topPlate = new THREE.BoxGeometry(innerSpan + studW * 2 + 0.14, 0.038, studD + 0.05);
    topPlate.translate(0, studH - 0.019, studZ);
    woodParts.push(topPlate);

    for (const sx of [-(innerSpan * 0.5 + studW * 0.5), innerSpan * 0.5 + studW * 0.5]) {
      const st = new THREE.BoxGeometry(studW, studH - 0.076, studD);
      st.translate(sx, studH * 0.5, studZ);
      woodParts.push(st);
    }

    const cleat = new THREE.BoxGeometry(innerSpan, 0.038, studD);
    cleat.translate(0, panelBottomY - 0.019, studZ);
    woodParts.push(cleat);

    const mergedWood = safeMerge(woodParts);
    if (mergedWood) {
      track(mergedWood);
      const woodMesh = new THREE.Mesh(mergedWood, woodMat);
      woodMesh.castShadow = true;
      woodMesh.receiveShadow = true;
      studBayGroup.add(woodMesh);
    }

    // Grounding electrode conductor (#4 bare copper wire running down to floor slab)
    const gecCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(W * 0.3, panelBottomY + 0.02, -0.015),
      new THREE.Vector3(W * 0.34, panelBottomY - 0.12, -0.02),
      new THREE.Vector3(W * 0.38, 0.35, -0.01),
      new THREE.Vector3(W * 0.38, 0.02, 0.01),
    ]);
    studBayGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(gecCurve, 16, 0.0042, 8, false)), copperMat));
    root.add(studBayGroup);
  }

  // --- ENCLOSURE ASSEMBLY (HOLLOW STEEL TUB, MERGED INTO 1 DRAW CALL) ---
  const enclosureGroup = new THREE.Group();
  enclosureGroup.name = 'EnclosureTub';
  enclosureGroup.position.set(0, panelCenterY, 0);
  root.add(enclosureGroup);

  const tubParts: THREE.BufferGeometry[] = [];
  const backWall = new THREE.BoxGeometry(W, H, wallT);
  backWall.translate(0, 0, -D * 0.5 + wallT * 0.5);
  tubParts.push(backWall);

  const leftWall = new THREE.BoxGeometry(wallT, H, D);
  leftWall.translate(-W * 0.5 + wallT * 0.5, 0, 0);
  tubParts.push(leftWall);

  const rightWall = new THREE.BoxGeometry(wallT, H, D);
  rightWall.translate(W * 0.5 - wallT * 0.5, 0, 0);
  tubParts.push(rightWall);

  const topWall = new THREE.BoxGeometry(W, wallT, D);
  topWall.translate(0, H * 0.5 - wallT * 0.5, 0);
  tubParts.push(topWall);

  const botWall = new THREE.BoxGeometry(W, wallT, D);
  botWall.translate(0, -H * 0.5 + wallT * 0.5, 0);
  tubParts.push(botWall);

  if (spec.hasRainHood) {
    const hood = new THREE.BoxGeometry(W + 0.022, 0.016, D + 0.056);
    hood.rotateX(0.08);
    hood.translate(0, H * 0.5 + 0.008, 0.022);
    tubParts.push(hood);
  }

  const tubGeo = safeMerge(tubParts);
  if (tubGeo) {
    track(tubGeo);
    const tubMesh = new THREE.Mesh(tubGeo, enamelMat);
    tubMesh.castShadow = true;
    tubMesh.receiveShadow = true;
    enclosureGroup.add(tubMesh);
  }

  // Interior galvanized steel mounting backpan + conduit riser + meter socket ring merged into 1 draw call
  const galvParts: THREE.BufferGeometry[] = [];
  const backPanGeo = new THREE.BoxGeometry(W - wallT * 4, H - wallT * 4, 0.003);
  backPanGeo.translate(0, 0, -D * 0.5 + wallT + 0.002);
  galvParts.push(backPanGeo);

  // Stamped knockouts (instanced)
  const koGeo = track(new THREE.CylinderGeometry(0.013, 0.013, 0.003, 12));
  const koPositions: Array<[number, number, number]> = [
    [-0.1, -H * 0.5 - 0.001, 0],
    [0, -H * 0.5 - 0.001, 0],
    [0.1, -H * 0.5 - 0.001, 0],
    [-0.11, H * 0.5 + 0.001, -0.01],
    [0.11, H * 0.5 + 0.001, -0.01],
  ];
  const koInst = new THREE.InstancedMesh(koGeo, darkSteelMat, koPositions.length);
  koPositions.forEach(([kx, ky, kz], i) => {
    tmpQuat.identity();
    tmpMat.compose(new THREE.Vector3(kx, ky, kz), tmpQuat, tmpScale);
    koInst.setMatrixAt(i, tmpMat);
  });
  koInst.instanceMatrix.needsUpdate = true;
  enclosureGroup.add(koInst);

  // --- SERVICE ENTRANCE FEEDER CONDUIT & CERAMIC BUSHING ---
  const riserH = useStudBay ? 0.28 : 0.14;
  const mainPipe = new THREE.CylinderGeometry(0.028, 0.028, riserH, 16);
  mainPipe.translate(0, H * 0.5 + riserH * 0.5, -0.008);
  galvParts.push(mainPipe);
  const hubFlange = new THREE.CylinderGeometry(0.044, 0.044, 0.018, 16);
  hubFlange.translate(0, H * 0.5 + 0.009, -0.008);
  galvParts.push(hubFlange);
  const clampCollar = new THREE.CylinderGeometry(0.034, 0.034, 0.016, 16);
  clampCollar.translate(0, H * 0.5 + riserH * 0.45, -0.008);
  galvParts.push(clampCollar);
  const armorTube = new THREE.CylinderGeometry(0.012, 0.012, riserH * 0.9, 10);
  armorTube.translate(-0.048, H * 0.5 + riserH * 0.45, -0.01);
  galvParts.push(armorTube);

  if (spec.hasMeterSocket) {
    const ringGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.04, 24);
    ringGeo.rotateX(Math.PI / 2);
    ringGeo.translate(0, H * 0.5 - 0.21, 0.024);
    galvParts.push(ringGeo);
  }

  const bushing = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.036, 0.016, 16)), ceramicMat);
  bushing.position.set(0, H * 0.5 - 0.01, -0.008);
  enclosureGroup.add(bushing);

  // --- INTERNAL CHASSIS ---
  const internalGroup = new THREE.Group();
  internalGroup.name = 'InternalBusAndWiring';
  enclosureGroup.add(internalGroup);

  const breakerRegionTopY = spec.hasMeterSocket ? -0.03 : H * 0.5 - 0.165;
  const rowPitch = 0.036;
  const busHeight = spec.rowsPerSide * rowPitch + 0.03;
  const breakerBankCenterY = breakerRegionTopY - busHeight * 0.5 + 0.012;
  const busZ = -D * 0.5 + 0.022;
  const barX = W * 0.5 - 0.034;
  const barH = busHeight + 0.04;
  const mainBreakerY = spec.hasMeterSocket ? 0.085 : H * 0.5 - 0.115;

  // Optional outdoor kWh meter socket (Meter-Main Combo archetype)
  let meterDiscPivot: THREE.Group | null = null;
  if (spec.hasMeterSocket) {
    const meterGroup = new THREE.Group();
    meterGroup.name = 'UtilityMeterSocket';
    meterGroup.position.set(0, H * 0.5 - 0.21, 0.024);

    const faceTex = createMeterFaceTexture(seed);
    if (faceTex) track(faceTex);
    const faceMat = track(
      new THREE.MeshStandardMaterial({
        ...(faceTex ? { map: faceTex } : {}),
        color: faceTex ? '#ffffff' : '#1f2937',
        roughness: 0.42,
      }),
    );
    const faceGeo = track(new THREE.CylinderGeometry(0.086, 0.086, 0.004, 24));
    faceGeo.rotateX(Math.PI / 2);
    const faceMesh = new THREE.Mesh(faceGeo, faceMat);
    faceMesh.position.z = 0.022;
    meterGroup.add(faceMesh);

    meterDiscPivot = new THREE.Group();
    meterDiscPivot.position.set(0, -0.028, 0.031);
    meterDiscPivot.add(new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.032, 0.003, 18)), tinBusMat));
    const mark = new THREE.Mesh(track(new THREE.BoxGeometry(0.014, 0.005, 0.008)), wireRedMat);
    mark.position.set(0.026, 0, 0);
    meterDiscPivot.add(mark);
    meterGroup.add(meterDiscPivot);

    const domeGeo = track(new THREE.CylinderGeometry(0.088, 0.09, 0.056, 20));
    domeGeo.rotateX(Math.PI / 2);
    const dome = new THREE.Mesh(domeGeo, meterGlassMat);
    dome.position.z = 0.048;
    meterGroup.add(dome);
    enclosureGroup.add(meterGroup);
  }

  // Merge bakelite insulator spine + neutral standoff into 1 draw call
  const insulatorParts: THREE.BufferGeometry[] = [];
  const spineGeo = new THREE.BoxGeometry(0.058, busHeight + 0.06, 0.018);
  spineGeo.translate(0, breakerBankCenterY + 0.015, busZ - 0.006);
  insulatorParts.push(spineGeo);
  const neutralStandGeo = new THREE.BoxGeometry(0.022, barH + 0.018, 0.012);
  neutralStandGeo.translate(-barX, breakerBankCenterY, -D * 0.5 + 0.012);
  insulatorParts.push(neutralStandGeo);
  const mergedInsulator = safeMerge(insulatorParts);
  if (mergedInsulator) {
    track(mergedInsulator);
    internalGroup.add(new THREE.Mesh(mergedInsulator, bakeliteMat));
  }

  // Merge L1/L2 busbars, alternating stabs, neutral & ground bars, and main lugs into 1 draw call!
  const tinParts: THREE.BufferGeometry[] = [];
  const l1Bar = new THREE.BoxGeometry(0.012, busHeight + 0.08, 0.004);
  l1Bar.translate(-0.013, breakerBankCenterY + 0.028, busZ + 0.004);
  tinParts.push(l1Bar);
  const l2Bar = new THREE.BoxGeometry(0.012, busHeight + 0.08, 0.004);
  l2Bar.translate(0.013, breakerBankCenterY + 0.028, busZ + 0.004);
  tinParts.push(l2Bar);
  for (let r = 0; r < spec.rowsPerSide; r++) {
    const sy = breakerRegionTopY - r * rowPitch - rowPitch * 0.5;
    const xOffset = r % 2 === 0 ? -0.006 : 0.006;
    const stab = new THREE.BoxGeometry(0.036, 0.005, 0.008);
    stab.translate(xOffset, sy, busZ + 0.008);
    tinParts.push(stab);
  }
  const neutralBar = new THREE.BoxGeometry(0.016, barH, 0.011);
  neutralBar.translate(-barX, breakerBankCenterY, -D * 0.5 + 0.022);
  tinParts.push(neutralBar);
  const groundBar = new THREE.BoxGeometry(0.016, barH, 0.011);
  groundBar.translate(barX, breakerBankCenterY, -D * 0.5 + 0.018);
  tinParts.push(groundBar);
  const lugL = new THREE.BoxGeometry(0.022, 0.016, 0.024);
  lugL.translate(-0.022, mainBreakerY + 0.036, busZ + 0.018);
  tinParts.push(lugL);
  const lugR = new THREE.BoxGeometry(0.022, 0.016, 0.024);
  lugR.translate(0.022, mainBreakerY + 0.036, busZ + 0.018);
  tinParts.push(lugR);
  const mergedTin = safeMerge(tinParts);
  if (mergedTin) {
    track(mergedTin);
    internalGroup.add(new THREE.Mesh(mergedTin, tinBusMat));
  }

  // Instanced terminal screws on both neutral & ground bars
  const screwCountPerBar = spec.rowsPerSide * 2;
  const screwGeo = track(new THREE.CylinderGeometry(0.0032, 0.0032, 0.007, 8));
  screwGeo.rotateX(Math.PI / 2);
  const screwInst = new THREE.InstancedMesh(screwGeo, brassMat, screwCountPerBar * 2);
  let si = 0;
  for (let i = 0; i < screwCountPerBar; i++) {
    const sy = breakerBankCenterY + barH * 0.45 - (i / Math.max(1, screwCountPerBar - 1)) * barH * 0.9;
    tmpQuat.identity();
    tmpMat.compose(new THREE.Vector3(-barX, sy, -D * 0.5 + 0.029), tmpQuat, tmpScale);
    screwInst.setMatrixAt(si++, tmpMat);
    tmpMat.compose(new THREE.Vector3(barX, sy, -D * 0.5 + 0.025), tmpQuat, tmpScale);
    screwInst.setMatrixAt(si++, tmpMat);
  }
  screwInst.instanceMatrix.needsUpdate = true;
  internalGroup.add(screwInst);

  // Iconic Green Main Bonding Screw (NEC 250.24)
  const bondingScrewGroup = new THREE.Group();
  bondingScrewGroup.name = 'GreenBondingScrew';
  bondingScrewGroup.position.set(-barX, breakerBankCenterY - barH * 0.44, -D * 0.5 + 0.03);
  const bondHeadGeo = track(new THREE.CylinderGeometry(0.0068, 0.0068, 0.008, 6));
  bondHeadGeo.rotateX(Math.PI / 2);
  const bondHead = new THREE.Mesh(bondHeadGeo, greenBondMat);
  tagInteractivePart(bondHead, {
    partId: 'bonding_screw',
    label: 'Green Bonding Screw',
    description: 'NEC 250.24 bonding screw: installed in main service panels, removed in sub-panels.',
  });
  bondingScrewGroup.add(bondHead);
  internalGroup.add(bondingScrewGroup);

  // Main Disconnect Breaker Toggle Pivot
  const mainTogglePivot = new THREE.Group();
  mainTogglePivot.name = 'MainBreakerTogglePivot';
  mainTogglePivot.position.set(0, mainBreakerY, busZ + 0.042);
  const mainHandle = new THREE.Mesh(track(new THREE.BoxGeometry(0.036, 0.018, 0.03)), bakeliteMat);
  mainHandle.position.set(0, 0, 0.015);
  tagInteractivePart(mainHandle, {
    partId: 'main_breaker',
    label: `${spec.mainAmps}A Main Disconnect`,
    description: 'Throws both L1 & L2 hot legs simultaneously to de-energize the panel bus.',
  });
  mainTogglePivot.add(mainHandle);
  internalGroup.add(mainTogglePivot);

  // --- BRANCH BREAKERS, TEST BUTTONS, TRIP FLAGS & MERGED COLOR-CODED WIRING ---
  const breakerWidth = 0.088;
  const handleGeo = track(createBreakerHandleGeo());
  const testBtnGeo = track(new THREE.BoxGeometry(0.008, 0.008, 0.008));
  const flagGeo = track(new THREE.BoxGeometry(0.009, 0.005, 0.008));

  const bodyGeos: THREE.BufferGeometry[] = [];
  const mainBody = new THREE.BoxGeometry(0.118, 0.068, 0.046);
  mainBody.translate(0, mainBreakerY, busZ + 0.022);
  bodyGeos.push(mainBody);

  const hotBlackGeos: THREE.BufferGeometry[] = [
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.014, H * 0.5 - 0.012, -0.008),
        new THREE.Vector3(-0.048, mainBreakerY + 0.075, -0.01),
        new THREE.Vector3(-0.022, mainBreakerY + 0.026, busZ + 0.014),
      ]),
      14,
      0.0082,
      8,
      false,
    ),
  ];
  const hotRedGeos: THREE.BufferGeometry[] = [
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.014, H * 0.5 - 0.012, -0.008),
        new THREE.Vector3(0.048, mainBreakerY + 0.075, -0.01),
        new THREE.Vector3(0.022, mainBreakerY + 0.026, busZ + 0.014),
      ]),
      14,
      0.0082,
      8,
      false,
    ),
  ];
  const neutralGeos: THREE.BufferGeometry[] = [
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.004, H * 0.5 - 0.012, -0.018),
        new THREE.Vector3(-barX + 0.015, H * 0.5 - 0.09, -0.018),
        new THREE.Vector3(-barX, breakerBankCenterY + barH * 0.44, -D * 0.5 + 0.026),
      ]),
      16,
      0.0076,
      8,
      false,
    ),
  ];
  const groundGeos: THREE.BufferGeometry[] = [];
  const romexWhiteGeos: THREE.BufferGeometry[] = [];
  const romexYellowGeos: THREE.BufferGeometry[] = [];
  const romexOrangeGeos: THREE.BufferGeometry[] = [];
  const romexBlackGeos: THREE.BufferGeometry[] = [];
  const clampGeos: THREE.BufferGeometry[] = [];

  const afciBtns: Array<{ id: string; pos: THREE.Vector3 }> = [];
  const gfciBtns: Array<{ id: string; pos: THREE.Vector3 }> = [];
  const dualBtns: Array<{ id: string; pos: THREE.Vector3 }> = [];

  const breakerToggles = new Map<
    string,
    {
      pivot: THREE.Group;
      flagIndex: number;
      flagPos: THREE.Vector3;
      side: 'left' | 'right';
      worldPosLocalToBox: THREE.Vector3;
    }
  >();

  breakers.forEach((b, idx) => {
    const isLeft = b.side === 'left';
    const xSign = isLeft ? -1 : 1;
    const bh = rowPitch * b.poles - 0.003;
    const by = breakerRegionTopY - (b.rowStart + b.poles * 0.5) * rowPitch;
    const bx = xSign * (0.015 + breakerWidth * 0.5);
    const bz = busZ + 0.022;

    const bGeo = new THREE.BoxGeometry(breakerWidth, bh, 0.044);
    bGeo.translate(bx, by, bz);
    bodyGeos.push(bGeo);

    const togglePivot = new THREE.Group();
    togglePivot.name = `BreakerToggle_${b.id}`;
    togglePivot.position.set(bx + xSign * -0.022, by, bz + 0.021);
    const handleMesh = new THREE.Mesh(handleGeo, bakeliteMat);
    if (b.poles === 2) handleMesh.scale.set(1, 2.05, 1.05);
    tagInteractivePart(handleMesh, {
      partId: `breaker:${b.id}`,
      label: `Slot ${b.slotLabel} · ${b.ratedAmps}A ${b.shortLabel}`,
      description: b.label,
    });
    togglePivot.add(handleMesh);
    internalGroup.add(togglePivot);

    if (b.protection === 'afci') afciBtns.push({ id: b.id, pos: new THREE.Vector3(bx + xSign * 0.016, by, bz + 0.024) });
    else if (b.protection === 'gfci') gfciBtns.push({ id: b.id, pos: new THREE.Vector3(bx + xSign * 0.016, by, bz + 0.024) });
    else if (b.protection === 'dual') dualBtns.push({ id: b.id, pos: new THREE.Vector3(bx + xSign * 0.016, by, bz + 0.024) });

    breakerToggles.set(b.id, {
      pivot: togglePivot,
      flagIndex: idx,
      flagPos: new THREE.Vector3(bx + xSign * -0.016, by, bz + 0.024),
      side: b.side,
      worldPosLocalToBox: new THREE.Vector3(bx, by, bz + 0.03),
    });

    // Neat electrician's branch wiring in side gutters
    const gutterX = xSign * (W * 0.5 - 0.064 + (idx % 3) * 0.004);
    const lugX = bx + xSign * (breakerWidth * 0.49);
    const topKoX = xSign * (0.068 + (idx % 4) * 0.024);
    const topKoZ = -D * 0.5 + 0.024 + (idx % 2) * 0.014;

    const hotCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(lugX, by, bz - 0.006),
      new THREE.Vector3(gutterX, by, bz - 0.012),
      new THREE.Vector3(gutterX, H * 0.5 - 0.08, -D * 0.5 + 0.024),
      new THREE.Vector3(topKoX, H * 0.5 - 0.008, topKoZ),
    ]);
    const hotGeo = new THREE.TubeGeometry(hotCurve, 10, b.ratedAmps >= 30 ? 0.0032 : 0.0022, 6, false);
    if (b.phase === 'L2') hotRedGeos.push(hotGeo);
    else hotBlackGeos.push(hotGeo);

    if (b.poles === 2) {
      const hot2Curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(lugX, by - rowPitch * 0.45, bz - 0.006),
        new THREE.Vector3(gutterX + xSign * 0.004, by - rowPitch * 0.45, bz - 0.014),
        new THREE.Vector3(gutterX + xSign * 0.004, H * 0.5 - 0.08, -D * 0.5 + 0.026),
        new THREE.Vector3(topKoX + xSign * 0.005, H * 0.5 - 0.008, topKoZ),
      ]);
      hotRedGeos.push(new THREE.TubeGeometry(hot2Curve, 10, 0.0032, 6, false));
    }

    const nTargetY = breakerBankCenterY + barH * 0.38 - (idx / breakers.length) * barH * 0.72;
    const nCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(topKoX, H * 0.5 - 0.01, topKoZ),
      new THREE.Vector3(-barX + 0.014, H * 0.5 - 0.055, -D * 0.5 + 0.018),
      new THREE.Vector3(-barX + 0.008, nTargetY, -D * 0.5 + 0.024),
    ]);
    neutralGeos.push(new THREE.TubeGeometry(nCurve, 10, 0.002, 5, false));

    const gCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(topKoX, H * 0.5 - 0.01, topKoZ - 0.003),
      new THREE.Vector3(barX - 0.012, H * 0.5 - 0.045, -D * 0.5 + 0.014),
      new THREE.Vector3(barX - 0.006, nTargetY - 0.01, -D * 0.5 + 0.018),
    ]);
    groundGeos.push(new THREE.TubeGeometry(gCurve, 10, 0.0018, 5, false));

    const romexH = useStudBay ? 0.24 : 0.1;
    const romexGeo = new THREE.CylinderGeometry(
      b.ratedAmps >= 30 ? 0.0072 : 0.0052,
      b.ratedAmps >= 30 ? 0.0072 : 0.0052,
      romexH,
      8,
    );
    romexGeo.translate(topKoX, H * 0.5 + romexH * 0.5, topKoZ);
    if (b.romexHex === '#e8e6de') romexWhiteGeos.push(romexGeo);
    else if (b.romexHex === '#e5b93a') romexYellowGeos.push(romexGeo);
    else if (b.romexHex === '#e67832') romexOrangeGeos.push(romexGeo);
    else romexBlackGeos.push(romexGeo);

    const clampGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.012, 8);
    clampGeo.translate(topKoX, H * 0.5 + 0.006, topKoZ);
    clampGeos.push(clampGeo);
  });

  // Single instanced mesh for ALL orange trip flags (1 draw call!)
  const tripFlagInst = new THREE.InstancedMesh(flagGeo, tripFlagMat, breakers.length);
  internalGroup.add(tripFlagInst);

  // Instanced AFCI / GFCI / Dual TEST buttons (3 draw calls total, individually clickable via instanceId!)
  const addTestBtnInst = (list: Array<{ id: string; pos: THREE.Vector3 }>, colorHex: string, kind: string) => {
    if (list.length === 0) return;
    const mat = track(new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4 }));
    const inst = new THREE.InstancedMesh(testBtnGeo, mat, list.length);
    list.forEach((item, i) => {
      tmpQuat.identity();
      tmpMat.compose(item.pos, tmpQuat, tmpScale);
      inst.setMatrixAt(i, tmpMat);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.userData.gfciTestIds = list.map((x) => x.id);
    inst.userData.partLabel = `${kind} TEST Button`;
    internalGroup.add(inst);
  };
  addTestBtnInst(afciBtns, '#2563eb', 'AFCI');
  addTestBtnInst(gfciBtns, '#facc15', 'GFCI');
  addTestBtnInst(dualBtns, '#9333ea', 'Dual-Function');

  const addMerged = (geos: THREE.BufferGeometry[], mat: THREE.Material, cast = false) => {
    const merged = safeMerge(geos);
    if (!merged) return;
    track(merged);
    const mesh = new THREE.Mesh(merged, mat);
    if (cast) mesh.castShadow = true;
    internalGroup.add(mesh);
  };
  addMerged(bodyGeos, breakerBodyMat, true);
  addMerged(hotBlackGeos, wireBlackMat);
  addMerged(hotRedGeos, wireRedMat);
  addMerged(neutralGeos, wireWhiteMat);
  addMerged(groundGeos, copperMat);
  addMerged(romexWhiteGeos, wireWhiteMat);
  addMerged(romexYellowGeos, wireYellowMat);
  addMerged(romexOrangeGeos, wireOrangeMat);
  addMerged(romexBlackGeos, wireBlackMat);
  addMerged([...galvParts, ...clampGeos], galvSteelMat, true);

  // --- REMOVABLE DEADFRONT COVER WITH TRUE `shape.holes` BREAKER CUTOUTS ---
  const deadfrontGroup = new THREE.Group();
  deadfrontGroup.name = 'DeadfrontCover';
  deadfrontGroup.position.set(0, 0, D * 0.5 - 0.004);
  const dfShape = createRoundedRectShape(W + 0.008, H + 0.008, 0.006);
  dfShape.holes.push(createCwRectHole(0, mainBreakerY, 0.056, 0.044));
  const bankCutW = 0.056;
  const bankCutH = spec.rowsPerSide * rowPitch + 0.008;
  dfShape.holes.push(createCwRectHole(-0.042, breakerBankCenterY, bankCutW, bankCutH));
  dfShape.holes.push(createCwRectHole(0.042, breakerBankCenterY, bankCutW, bankCutH));
  if (spec.hasMeterSocket) {
    const mHole = new THREE.Path();
    mHole.absarc(0, H * 0.5 - 0.21, 0.098, 0, Math.PI * 2, true);
    dfShape.holes.push(mHole);
  }
  const dfGeo = track(
    new THREE.ExtrudeGeometry(dfShape, {
      depth: 0.004,
      bevelEnabled: true,
      bevelThickness: 0.001,
      bevelSize: 0.001,
      bevelSegments: 1,
    }),
  );
  const dfMesh = new THREE.Mesh(dfGeo, enamelMat);
  dfMesh.castShadow = true;
  dfMesh.receiveShadow = true;
  tagInteractivePart(dfMesh, {
    partId: 'deadfront_cover',
    label: 'Steel Deadfront Cover',
    description: 'Protects energized busbars. Toggle off to inspect L1/L2 buses & branch wiring.',
  });
  deadfrontGroup.add(dfMesh);

  const warnTex = createDeadfrontWarningTexture(spec);
  if (warnTex) track(warnTex);
  const warnMat = track(
    new THREE.MeshStandardMaterial({
      ...(warnTex ? { map: warnTex } : {}),
      roughness: 0.48,
    }),
  );
  const warnLabel = new THREE.Mesh(track(new THREE.PlaneGeometry(0.18, 0.088)), warnMat);
  warnLabel.position.set(0, -H * 0.5 + 0.072, 0.0062);
  deadfrontGroup.add(warnLabel);
  enclosureGroup.add(deadfrontGroup);

  // --- HINGED OUTER STEEL DOOR + INSIDE PRINTED DIRECTORY CARD ---
  const doorPivot = new THREE.Group();
  doorPivot.name = 'PanelDoorPivot';
  doorPivot.position.set(-W * 0.5 - 0.004, 0, D * 0.5 + 0.004);
  doorPivot.userData.kinematicJoint = {
    jointId: 'panel_door_hinge',
    kind: 'hinge',
    axis: [0, 1, 0],
    minLimit: DOOR_MAX_OPEN_RAD,
    maxLimit: 0,
  };

  const doorH = spec.hasMeterSocket ? H * 0.56 : H + 0.012;
  const doorCenterY = spec.hasMeterSocket ? -H * 0.215 : 0;
  const doorMesh = new THREE.Mesh(track(new THREE.BoxGeometry(W + 0.012, doorH, 0.007)), enamelMat);
  doorMesh.position.set((W + 0.012) * 0.5, doorCenterY, 0.0035);
  doorMesh.castShadow = true;
  doorMesh.receiveShadow = true;
  tagInteractivePart(doorMesh, {
    partId: 'panel_door',
    label: 'Hinged Panel Door',
    description: 'Swings open to access the breakers and circuit directory card.',
  });
  doorPivot.add(doorMesh);

  const latch = new THREE.Mesh(track(new THREE.BoxGeometry(0.036, 0.068, 0.012)), darkSteelMat);
  latch.position.set(W - 0.022, doorCenterY, 0.007);
  doorPivot.add(latch);

  const dirTex = createDirectoryCardTexture(spec, breakers);
  if (dirTex) track(dirTex);
  const dirMat = track(
    new THREE.MeshStandardMaterial({
      ...(dirTex ? { map: dirTex } : {}),
      roughness: 0.78,
    }),
  );
  const dirCard = new THREE.Mesh(track(new THREE.PlaneGeometry(W * 0.76, doorH * 0.78)), dirMat);
  dirCard.rotation.y = Math.PI;
  dirCard.position.set((W + 0.012) * 0.5, doorCenterY, -0.001);
  doorPivot.add(dirCard);
  enclosureGroup.add(doorPivot);

  // --- DETERMINISTIC 3D ARC-FLASH SPARK BURST ---
  const sparkCount = 12;
  const sparkMat = track(new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.0 }));
  const sparkInst = new THREE.InstancedMesh(track(new THREE.BoxGeometry(0.003, 0.003, 0.026)), sparkMat, sparkCount);
  sparkInst.visible = false;
  enclosureGroup.add(sparkInst);

  // --- MUTABLE LIVE RUNTIME STATE ---
  let mainOn = (recipe.geometryParams.mainOn ?? 1) >= 0.5;
  let doorOpen = (recipe.geometryParams.doorOpen01 ?? 0.92) >= 0.35;
  let deadfrontRemoved = (recipe.geometryParams.deadfrontRemoved ?? 1) >= 0.5;
  let bondingScrewInstalled = spec.defaultBonded;
  let scenario: PanelScenarioId = 'normal';
  let loadFactor = Math.max(0.1, recipe.geometryParams.loadFactor ?? 0.82);
  let breakerStates: Record<string, BreakerState> = createDefaultBreakerStates(spec.id);
  let gfciFaultBreakerId: string | null = null;
  let extraLoadAmps: Record<string, number> = {};
  let lastEvent = `${spec.shortLabel} ready — click breakers, door, or run a fault scenario`;

  let doorAngleCur = doorOpen ? DOOR_MAX_OPEN_RAD : 0;
  let sparkTimer = 0;
  let sparkOrigin = new THREE.Vector3(0, mainBreakerY, 0.04);
  let meterAngle = 0;

  const triggerSparkAt = (localPos: THREE.Vector3) => {
    sparkOrigin.copy(localPos);
    sparkTimer = 0.36;
  };

  const applyScenario = (next: PanelScenarioId): string => {
    scenario = next;
    breakerStates = createDefaultBreakerStates(spec.id);
    gfciFaultBreakerId = null;
    extraLoadAmps = {};
    mainOn = true;
    loadFactor = 0.82;

    if (next === 'overload_trip') {
      loadFactor = 1.45;
      const target = breakers.find((b) => b.ratedAmps === 20 && b.protection !== 'standard') ?? breakers[1];
      if (target) {
        breakerStates[target.id] = 'tripped';
        const info = breakerToggles.get(target.id);
        if (info) triggerSparkAt(info.worldPosLocalToBox);
        return `Overload spike! Slot ${target.slotLabel} (${target.shortLabel}) tripped — shed load & reset.`;
      }
    } else if (next === 'gfci_fault') {
      const gfci = breakers.find((b) => b.protection === 'gfci') ?? breakers[0];
      if (gfci) {
        gfciFaultBreakerId = gfci.id;
        return `Ground fault leakage (>5mA) on Slot ${gfci.slotLabel} (${gfci.shortLabel}) — press TEST to trip!`;
      }
    } else if (next === 'phase_imbalance') {
      for (const b of breakers) {
        if (b.phase === 'L1') extraLoadAmps[b.id] = 10.5;
        else if (b.phase === 'L2') breakerStates[b.id] = 'off';
      }
      return 'Phase imbalance injected on L1 — neutral current spiking!';
    } else if (next === 'bond_fault') {
      bondingScrewInstalled = spec.id === 'subpanel_100a';
      return spec.id === 'subpanel_100a'
        ? 'NEC 250.24 Fault: green bonding screw left installed in sub-panel!'
        : 'NEC 250.24 Fault: main bonding screw removed from service entrance!';
    } else {
      bondingScrewInstalled = spec.defaultBonded;
    }
    return 'Normal 120/240V split-phase service restored';
  };

  const getOverlaySnapshot = (): ServicePanelOverlaySnapshot => {
    const tel = evaluateServicePanelTelemetry({
      archetype: spec,
      mainOn,
      bondingScrewInstalled,
      breakerStates,
      loadFactor,
      gfciFaultBreakerId,
      scenario,
      extraLoadAmps,
    });
    return {
      kind: 'service_panel',
      panelName: spec.label,
      archetypeId: spec.id,
      archetypeShortLabel: spec.shortLabel,
      nemaRating: spec.nemaRating,
      mainAmps: spec.mainAmps,
      mainOn,
      doorOpen,
      deadfrontRemoved,
      bondingScrewInstalled,
      scenario,
      loadFactor,
      l1Amps: tel.l1Amps,
      l2Amps: tel.l2Amps,
      neutralAmps: tel.neutralAmps,
      totalKw: tel.totalKw,
      loadPct: tel.loadPct,
      l1Volts: tel.l1Volts,
      l2Volts: tel.l2Volts,
      lineVolts240: tel.lineVolts240,
      balancePct: tel.balancePct,
      status: tel.status,
      statusMessage: tel.statusMessage,
      onCount: tel.onCount,
      offCount: tel.offCount,
      trippedCount: tel.trippedCount,
      bondFault: tel.bondFault,
      gfciFaultActive: tel.gfciFaultActive,
      breakers: breakers.map((b) => ({
        id: b.id,
        slotLabel: b.slotLabel,
        shortLabel: b.shortLabel,
        phase: b.phase,
        poles: b.poles,
        ratedAmps: b.ratedAmps,
        protection: b.protection,
        state: breakerStates[b.id] ?? b.defaultState,
        liveAmps: tel.breakerCurrents[b.id] ?? 0,
        romexGauge: b.romexGauge,
        romexHex: b.romexHex,
      })),
      lastEvent,
    };
  };

  const dispatchAction = (action: string, payload?: string): { toast?: string } | void => {
    if (action === 'panel_toggle_door') {
      doorOpen = !doorOpen;
      lastEvent = doorOpen ? 'Hinged steel door swung open' : 'Hinged steel door closed';
      return { toast: lastEvent };
    }
    if (action === 'panel_toggle_deadfront') {
      deadfrontRemoved = !deadfrontRemoved;
      if (deadfrontRemoved) doorOpen = true;
      lastEvent = deadfrontRemoved
        ? 'Deadfront removed — live L1/L2 busbars & lugs exposed'
        : 'Steel deadfront cover reinstalled';
      return { toast: lastEvent };
    }
    if (action === 'panel_toggle_main') {
      mainOn = !mainOn;
      if (!mainOn) triggerSparkAt(new THREE.Vector3(0, mainBreakerY, 0.04));
      lastEvent = mainOn ? `${spec.mainAmps}A Main energized` : `${spec.mainAmps}A Main disconnected (OFF)`;
      return { toast: lastEvent };
    }
    if (action === 'panel_toggle_bond') {
      bondingScrewInstalled = !bondingScrewInstalled;
      lastEvent = bondingScrewInstalled
        ? 'Green bonding screw installed (Neutral bonded to Ground)'
        : 'Green bonding screw removed (Neutral isolated)';
      return { toast: lastEvent };
    }
    if (action === 'panel_toggle_breaker' && payload) {
      const b = breakers.find((x) => x.id === payload);
      if (!b) return;
      const cur = breakerStates[b.id] ?? b.defaultState;
      const next: BreakerState = cur === 'on' ? 'off' : cur === 'tripped' ? 'off' : 'on';
      breakerStates[b.id] = next;
      if (next === 'on' && gfciFaultBreakerId === b.id && mainOn) {
        breakerStates[b.id] = 'tripped';
        const info = breakerToggles.get(b.id);
        if (info) triggerSparkAt(info.worldPosLocalToBox);
        lastEvent = `Instant trip! Slot ${b.slotLabel} still has ground fault — clear fault first.`;
        return { toast: lastEvent };
      }
      if (next === 'on' && loadFactor > 1.35 && b.ratedAmps <= 20 && mainOn) {
        breakerStates[b.id] = 'tripped';
        const info = breakerToggles.get(b.id);
        if (info) triggerSparkAt(info.worldPosLocalToBox);
        lastEvent = `Overload trip! Slot ${b.slotLabel} (${b.shortLabel}) tripped under surge.`;
        return { toast: lastEvent };
      }
      lastEvent = `Slot ${b.slotLabel} (${b.shortLabel}) → ${next.toUpperCase()}`;
      return { toast: lastEvent };
    }
    if (action === 'panel_gfci_test' && payload) {
      const b = breakers.find((x) => x.id === payload);
      if (!b) return;
      breakerStates[b.id] = 'tripped';
      if (gfciFaultBreakerId === b.id) gfciFaultBreakerId = null;
      const info = breakerToggles.get(b.id);
      if (info) triggerSparkAt(info.worldPosLocalToBox);
      lastEvent = `${b.protection.toUpperCase()} TEST passed — Slot ${b.slotLabel} tripped cleanly`;
      return { toast: lastEvent };
    }
    if (action === 'panel_reset_all') {
      breakerStates = createDefaultBreakerStates(spec.id);
      gfciFaultBreakerId = null;
      extraLoadAmps = {};
      loadFactor = 0.82;
      mainOn = true;
      scenario = 'normal';
      lastEvent = 'All breakers reset & demand normalized';
      return { toast: lastEvent };
    }
    if (action === 'panel_set_scenario' && payload) {
      lastEvent = applyScenario(payload as PanelScenarioId);
      return { toast: lastEvent };
    }
    if (action === 'panel_set_load' && payload) {
      const v = Number(payload);
      if (Number.isFinite(v)) {
        loadFactor = Math.max(0.15, Math.min(1.6, v));
        lastEvent = `Demand load factor set to ${Math.round(loadFactor * 100)}%`;
      }
    }
  };

  const interactiveBridge: AssetInteractiveBridge = {
    getState: getOverlaySnapshot,
    dispatchAction,
    handlePointerHit: (hit) => {
      const testIds = hit.object?.userData?.gfciTestIds as string[] | undefined;
      if (testIds && typeof hit.instanceId === 'number' && testIds[hit.instanceId]) {
        const res = dispatchAction('panel_gfci_test', testIds[hit.instanceId]);
        return { handled: true, toast: res && typeof res === 'object' ? res.toast : undefined };
      }
      const partId = hit.object?.userData?.interactivePartId as string | undefined;
      if (!partId) return { handled: false };
      if (partId === 'panel_door') {
        const res = dispatchAction('panel_toggle_door');
        return { handled: true, toast: res && typeof res === 'object' ? res.toast : undefined };
      }
      if (partId === 'deadfront_cover') {
        const res = dispatchAction('panel_toggle_deadfront');
        return { handled: true, toast: res && typeof res === 'object' ? res.toast : undefined };
      }
      if (partId === 'main_breaker') {
        const res = dispatchAction('panel_toggle_main');
        return { handled: true, toast: res && typeof res === 'object' ? res.toast : undefined };
      }
      if (partId === 'bonding_screw') {
        const res = dispatchAction('panel_toggle_bond');
        return { handled: true, toast: res && typeof res === 'object' ? res.toast : undefined };
      }
      if (partId.startsWith('breaker:')) {
        const res = dispatchAction('panel_toggle_breaker', partId.slice(8));
        return { handled: true, toast: res && typeof res === 'object' ? res.toast : undefined };
      }
      return { handled: false };
    },
  };

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'panel_door_handle',
      role: 'hand_grip_r',
      vrmBone: 'rightHand',
      label: 'Panel Door Latch',
      gripPose: 'pinch',
      position: [W * 0.5 - 0.025, panelCenterY, D * 0.5 + 0.028],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'main_breaker_grip',
      role: 'hand_grip_r',
      vrmBone: 'rightHand',
      label: `${spec.mainAmps}A Main Disconnect`,
      gripPose: 'power_grip',
      position: [0, panelCenterY + mainBreakerY, D * 0.5 + 0.01],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'branch_breaker_grip',
      role: 'hand_grip_l',
      vrmBone: 'leftHand',
      label: 'Branch Breaker Bank',
      gripPose: 'button_poke',
      position: [-0.045, panelCenterY + breakerBankCenterY, D * 0.5 + 0.01],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'inspector_look_target',
      role: 'look_target',
      vrmBone: 'head',
      label: 'Busbar & Label Sightline',
      position: [0, panelCenterY + 0.08, D * 0.5],
      rotationEuler: [0, 0, 0],
    },
  ];

  const syncVisuals = (dt: number, explodeM: number) => {
    const targetDoor = doorOpen ? DOOR_MAX_OPEN_RAD : 0;
    const lerp = Math.min(1, Math.max(0.08, dt * 8));
    doorAngleCur += (targetDoor - doorAngleCur) * lerp;
    doorPivot.rotation.y = doorAngleCur - explodeM * 0.25;

    // Keep deadfront tight against panel face unless exploded so collider bounding box stays super tight
    deadfrontGroup.position.z = D * 0.5 - 0.004 + explodeM * 0.9;
    deadfrontGroup.visible = !deadfrontRemoved || explodeM > 0.04;

    mainTogglePivot.rotation.y = mainOn ? -0.32 : 0.32;

    bondingScrewGroup.position.z = bondingScrewInstalled ? -D * 0.5 + 0.03 : -D * 0.5 + 0.056;
    bondHead.scale.setScalar(bondingScrewInstalled ? 1.0 : 0.85);
    bondHead.rotation.z = bondingScrewInstalled ? 0 : 0.6;
    greenBondMat.emissive.set(bondingScrewInstalled ? '#15803d' : '#7f1d1d');

    const zeroScale = new THREE.Vector3(0.0001, 0.0001, 0.0001);
    for (const [id, info] of breakerToggles.entries()) {
      const st = breakerStates[id] ?? 'on';
      const xSign = info.side === 'left' ? -1 : 1;
      tmpQuat.identity();
      if (st === 'on') {
        info.pivot.rotation.y = xSign * -0.38;
        tmpMat.compose(info.flagPos, tmpQuat, zeroScale);
      } else if (st === 'off') {
        info.pivot.rotation.y = xSign * 0.38;
        tmpMat.compose(info.flagPos, tmpQuat, zeroScale);
      } else {
        info.pivot.rotation.y = 0;
        tmpMat.compose(info.flagPos, tmpQuat, tmpScale);
      }
      tripFlagInst.setMatrixAt(info.flagIndex, tmpMat);
    }
    tripFlagInst.instanceMatrix.needsUpdate = true;

    if (meterDiscPivot) {
      const tel = evaluateServicePanelTelemetry({
        archetype: spec,
        mainOn,
        bondingScrewInstalled,
        breakerStates,
        loadFactor,
        gfciFaultBreakerId,
        scenario,
        extraLoadAmps,
      });
      meterAngle += dt * (mainOn ? 0.3 + tel.totalKw * 0.14 : 0);
      meterDiscPivot.rotation.y = meterAngle;
    }

    if (sparkTimer > 0) {
      sparkTimer = Math.max(0, sparkTimer - dt);
      const t = 1 - sparkTimer / 0.36;
      sparkInst.visible = true;
      sparkMat.opacity = Math.max(0, 1 - t);
      for (let i = 0; i < sparkCount; i++) {
        const ang = hash01(i * 7 + 1, seed) * Math.PI * 2;
        const spd = 0.08 + hash01(i * 7 + 2, seed) * 0.16;
        const px = sparkOrigin.x + Math.cos(ang) * spd * t;
        const py = sparkOrigin.y + Math.sin(ang) * spd * t - 0.18 * t * t;
        const pz = sparkOrigin.z + 0.02 + hash01(i * 7 + 3, seed) * 0.08 * t;
        tmpQuat.setFromEuler(new THREE.Euler(ang * 0.5, ang, 0));
        tmpMat.compose(new THREE.Vector3(px, py, pz), tmpQuat, tmpScale);
        sparkInst.setMatrixAt(i, tmpMat);
      }
      sparkInst.instanceMatrix.needsUpdate = true;
    } else {
      sparkInst.visible = false;
    }
  };

  syncVisuals(0.25, recipe.constructionTiers.explodeM ?? 0);

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt: number, _elapsed: number, explodeM: number) => {
      syncVisuals(Math.max(0.016, Math.min(0.1, dt)), explodeM);
    },
    dispose: () => {
      for (const item of disposables) item.dispose();
    },
  };
}
