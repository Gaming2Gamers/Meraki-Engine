import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  AssetInteractiveBridge,
  CircuitBreakerOverlaySnapshot,
  GeneratedAssetHandle,
} from '../../families/types';
import { MaterialBundle } from '../../materials/pbrForge';
import { ProceduralRecipe, VrmAnchor } from '../../types/recipe';
import { hash01 } from '../../utils/hash';
import { bevelRawPrimitiveGeometry } from '../../utils/universalCadBeveler';
import {
  createInitialBreakerSimState,
  estimateBimetallicTempC,
  getBreakerArchetype,
  getBreakerStatusLabel,
  stepBreakerPhysics,
  triggerBreakerGfciTest,
  triggerBreakerManualToggle,
} from './circuitBreakerMath';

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

function safeMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  let addedTris = 0;
  const maxAddedTris = 4200;
  const prepared = geos.map((raw) => {
    let source = raw;
    if (addedTris < maxAddedTris && (raw.type === 'BoxGeometry' || raw.type === 'CylinderGeometry')) {
      const beveled = bevelRawPrimitiveGeometry(raw, 'roundover', { boxSegments: 2 });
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

function createHelixTubeGeometry(
  radius: number,
  length: number,
  turns: number,
  wireRadius: number,
  segments = 56,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const ang = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(t * length - length * 0.5, Math.cos(ang) * radius, Math.sin(ang) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, segments, wireRadius, 6, false);
}

function createBreakerSidePlateTexture(
  ratedAmps: number,
  voltageLabel: string,
  aicKa: number,
  isDualFn: boolean,
  seed: number,
): THREE.CanvasTexture | null {
  return createCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#1d2026';
    ctx.fillRect(0, 0, w, h);

    // Molded phenolic grain
    for (let i = 0; i < 2400; i++) {
      const px = hash01(i * 3 + 1, seed) * w;
      const py = hash01(i * 3 + 2, seed) * h;
      const lum = hash01(i * 3 + 3, seed);
      ctx.fillStyle = lum > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(px, py, 2, 2);
    }

    // Embossed UL / specification plate
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 86, w - 96, 336);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`TYPE QO-${ratedAmps}`, 72, 148);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(`${ratedAmps}A · ${voltageLabel}`, 72, 198);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(`10 kA AIR · ${aicKa}kA AIC`, 72, 240);
    ctx.fillText('Cu/Al 60°/75°C WIRE', 72, 274);
    ctx.fillText('TORQUE: 36 lb-in', 72, 308);

    if (isDualFn) {
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(72, 332, 300, 44);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('DUAL AFCI / GFCI', 94, 362);
    } else {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '18px monospace';
      ctx.fillText('UL 489 LISTED · HACR', 72, 362);
    }

    // Directional wiring hint arrows
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('◄ LINE (BUS)', 56, 468);
    ctx.textAlign = 'right';
    ctx.fillText('LOAD (LUG) ►', w - 56, 468);
  });
}

function createBreakerHandleStampTexture(ratedAmps: number): THREE.CanvasTexture | null {
  return createCanvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#181a1f';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#3f4550';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${ratedAmps}`, w * 0.5, h * 0.52);
  });
}

export function buildCircuitBreakerAsset(
  recipe: ProceduralRecipe,
  _materials: MaterialBundle,
  _isSoftwareGl: boolean,
): GeneratedAssetHandle {
  const seed = recipe.seed || 8301;
  const spec = getBreakerArchetype(recipe.geometryParams.archetype ?? 0);
  const L = spec.depthM; // X axis (back -X line stab to front +X load lug)
  const H = spec.heightM; // Y axis (grounded y=0)
  const W = spec.widthM; // Z axis (front/back clamshell sliced cleanly by studio Z cutaway!)
  const wallT = 0.011;
  const halfW = W * 0.5;
  const poleCount = spec.poles;
  const poleSpan = W / poleCount;

  const root = new THREE.Group();
  root.name = `CircuitBreaker_${spec.id}`;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- Shared PBR Material Palette ---
  const shellTex = createBreakerSidePlateTexture(
    spec.ratedAmps,
    spec.voltageLabel,
    spec.aicRatingKa,
    spec.hasElectronicsPcb,
    seed,
  );
  if (shellTex) track(shellTex);
  const shellOuterMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#20232a',
      roughness: 0.44,
      metalness: 0.06,
      clearcoat: 0.16,
      clearcoatRoughness: 0.48,
    }),
  );
  const shellLabelMat = track(
    new THREE.MeshStandardMaterial({
      ...(shellTex ? { map: shellTex } : {}),
      color: shellTex ? '#ffffff' : '#1d2026',
      roughness: 0.48,
      metalness: 0.04,
    }),
  );
  const innerCavityMat = track(new THREE.MeshStandardMaterial({ color: '#14171c', roughness: 0.72, metalness: 0.02 }));
  const copperMat = track(new THREE.MeshStandardMaterial({ color: '#c87137', roughness: 0.24, metalness: 0.94 }));
  const enameledCuMat = track(new THREE.MeshStandardMaterial({ color: '#b85320', roughness: 0.2, metalness: 0.92 }));
  const brassMat = track(new THREE.MeshStandardMaterial({ color: '#d4ab48', roughness: 0.26, metalness: 0.92 }));
  const silverMat = track(new THREE.MeshStandardMaterial({ color: '#eef2f6', roughness: 0.12, metalness: 0.96 }));
  const steelMat = track(new THREE.MeshStandardMaterial({ color: '#8f98a3', roughness: 0.34, metalness: 0.88 }));
  const invarMat = track(
    new THREE.MeshStandardMaterial({
      color: '#737c87',
      emissive: '#000000',
      emissiveIntensity: 0,
      roughness: 0.3,
      metalness: 0.86,
    }),
  );
  const tripFlagMat = track(
    new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 0.6, roughness: 0.34 }),
  );
  const arcGlowMat = track(
    new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0 }),
  );
  const pcbMat = track(new THREE.MeshStandardMaterial({ color: '#0f6a3c', roughness: 0.38, metalness: 0.14 }));
  const ferriteMat = track(new THREE.MeshStandardMaterial({ color: '#2b2f38', roughness: 0.62, metalness: 0.25 }));
  const movBlueMat = track(new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.42, metalness: 0.08 }));
  const whiteWireMat = track(new THREE.MeshStandardMaterial({ color: '#f1f0e8', roughness: 0.56 }));
  const purpleBtnMat = track(new THREE.MeshStandardMaterial({ color: '#9333ea', roughness: 0.36 }));

  // --- SOLID MOLDED-CASE CLAMSHELL HALVES (DESIGNED FOR STUDIO Z-AXIS CUTAWAY & EXPLODE!) ---
  const createShellShape = (): THREE.Shape => {
    const s = new THREE.Shape();
    const hw = L * 0.5;
    const hTop = H * 0.78;
    // Counter-clockwise realistic Square D QO stepped breaker profile
    s.moveTo(-hw, 0.008);
    s.lineTo(hw - 0.01, 0.008);
    s.quadraticCurveTo(hw, 0.008, hw, 0.02);
    s.lineTo(hw, hTop - 0.025);
    s.quadraticCurveTo(hw, hTop - 0.008, hw - 0.018, hTop - 0.008);
    // Raised center handle chimney bump
    s.lineTo(0.056, hTop - 0.008);
    s.lineTo(0.044, hTop + 0.012);
    s.lineTo(-0.044, hTop + 0.012);
    s.lineTo(-0.058, hTop - 0.008);
    s.lineTo(-hw + 0.018, hTop - 0.008);
    s.quadraticCurveTo(-hw, hTop - 0.008, -hw, hTop - 0.026);
    s.lineTo(-hw, 0.02);
    s.quadraticCurveTo(-hw, 0.008, -hw + 0.012, 0.008);
    return s;
  };

  const shellShape = createShellShape();
  // True recessed hollow wall half using outer extrude minus inner visual liner
  const backShellGroup = new THREE.Group();
  backShellGroup.name = 'ShellBackHalf';
  const frontShellGroup = new THREE.Group();
  frontShellGroup.name = 'ShellFrontHalf';

  const makeSolidHalf = (zMin: number, zMax: number): THREE.BufferGeometry => {
    const g = new THREE.ExtrudeGeometry(shellShape, {
      depth: Math.max(0.006, zMax - zMin),
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.0025,
      bevelSegments: 2,
    });
    g.translate(0, 0, zMin);
    return g;
  };

  // Back molded half (-halfW .. -0.002) and Front molded half (+0.002 .. +halfW)
  const backHalfGeo = track(makeSolidHalf(-halfW, -0.002));
  // Thin hollow inner wall cavity rim — when sliced by Z-cutaway or exploded, innards sit crisp inside!
  const shellBackWallGeo = track(
    new THREE.ExtrudeGeometry(shellShape, {
      depth: wallT,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 1,
    }),
  );
  shellBackWallGeo.translate(0, 0, -halfW);

  const shellFrontWallGeo = track(
    new THREE.ExtrudeGeometry(shellShape, {
      depth: wallT,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 1,
    }),
  );
  shellFrontWallGeo.translate(0, 0, halfW - wallT);

  // Outer perimeter skirt walls on back half so closed breaker looks 100% solid & seamless!
  const innerHolePath = new THREE.Path();
  const iw = L * 0.5 - wallT * 1.1;
  innerHolePath.moveTo(-iw, 0.018);
  innerHolePath.lineTo(-iw, H * 0.78 - 0.018);
  innerHolePath.lineTo(iw, H * 0.78 - 0.018);
  innerHolePath.lineTo(iw, 0.018);
  innerHolePath.closePath();

  const perimeterShape = createShellShape();
  perimeterShape.holes.push(innerHolePath);
  const backRimGeo = track(
    new THREE.ExtrudeGeometry(perimeterShape, {
      depth: halfW - wallT * 0.6,
      bevelEnabled: false,
    }),
  );
  backRimGeo.translate(0, 0, -halfW + wallT * 0.6);

  const frontRimGeo = track(
    new THREE.ExtrudeGeometry(perimeterShape, {
      depth: halfW - wallT * 0.6,
      bevelEnabled: false,
    }),
  );
  frontRimGeo.translate(0, 0, 0.0);

  // Build back half
  const backPlate = new THREE.Mesh(shellBackWallGeo, shellOuterMat);
  backPlate.castShadow = true;
  backPlate.receiveShadow = true;
  backShellGroup.add(backPlate);
  const backRim = new THREE.Mesh(backRimGeo, innerCavityMat);
  backShellGroup.add(backRim);

  // Build front half (slides out +Z on explodeM; sliced away cleanly by studio Z-Cutaway!)
  const frontPlate = new THREE.Mesh(shellFrontWallGeo, shellOuterMat);
  frontPlate.castShadow = true;
  frontPlate.receiveShadow = true;
  frontShellGroup.add(frontPlate);
  const frontRim = new THREE.Mesh(frontRimGeo, innerCavityMat);
  frontShellGroup.add(frontRim);

  // Printed UL Spec / Amp rating label mounted on front outer side face (+Z)
  const labelMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(L * 0.76, H * 0.6)), shellLabelMat);
  labelMesh.position.set(0, H * 0.39, halfW + 0.003);
  frontShellGroup.add(labelMesh);

  // Also dispose unused helper geo if not attached
  backHalfGeo.dispose();

  // Instanced steel housing rivets along front/back perimeter
  const rivetPositions: Array<[number, number, number]> = [
    [-L * 0.42, 0.032, halfW + 0.001],
    [L * 0.42, 0.032, halfW + 0.001],
    [-L * 0.42, H * 0.7, halfW + 0.001],
    [L * 0.42, H * 0.7, halfW + 0.001],
  ];
  const rivetGeo = track(new THREE.CylinderGeometry(0.006, 0.006, 0.006, 10));
  rivetGeo.rotateX(Math.PI / 2);
  const rivetInst = new THREE.InstancedMesh(rivetGeo, steelMat, rivetPositions.length);
  const tmpMat = new THREE.Matrix4();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3(1, 1, 1);
  rivetPositions.forEach(([rx, ry, rz], i) => {
    tmpQuat.identity();
    tmpMat.compose(new THREE.Vector3(rx, ry, rz), tmpQuat, tmpScale);
    rivetInst.setMatrixAt(i, tmpMat);
  });
  rivetInst.instanceMatrix.needsUpdate = true;
  frontShellGroup.add(rivetInst);

  root.add(backShellGroup);
  root.add(frontShellGroup);

  // Grounding foot rail / resting lip so bottom rests dead-flat at y = 0.000m
  const baseFoot = new THREE.Mesh(track(new THREE.BoxGeometry(L * 0.92, 0.008, W * 0.94)), innerCavityMat);
  baseFoot.position.set(0, 0.004, 0);
  baseFoot.receiveShadow = true;
  root.add(baseFoot);

  // --- INTERNAL THERMAL-MAGNETIC INNARDS (BUILT ONCE PER POLE FOR 1P & 2P!) ---
  const innardsGroup = new THREE.Group();
  innardsGroup.name = 'BreakerInternalMechanism';
  root.add(innardsGroup);

  const copperStaticGeos: THREE.BufferGeometry[] = [];
  const coilGeos: THREE.BufferGeometry[] = [];
  const brassGeos: THREE.BufferGeometry[] = [];
  const silverGeos: THREE.BufferGeometry[] = [];
  const steelStaticGeos: THREE.BufferGeometry[] = [];
  const arcChuteMatrices: THREE.Matrix4[] = [];

  const contactArmPivots: THREE.Group[] = [];
  const bimetallicPivots: THREE.Group[] = [];
  const plungerMeshes: THREE.Mesh[] = [];
  const arcMeshes: THREE.Mesh[] = [];

  const poleOffsetsZ =
    poleCount === 2 ? [-poleSpan * 0.5, poleSpan * 0.5] : [0];

  const handleY = H * 0.78;
  const contactY = H * 0.35;
  const fixedContactX = -0.056;

  poleOffsetsZ.forEach((pz) => {
    // 1. Rear Copper Line Bus-Stab Jaw (spring-clip that grabs panel busbar!)
    const jawTop = new THREE.BoxGeometry(0.036, 0.009, 0.022);
    jawTop.translate(-L * 0.5 + 0.004, 0.052, pz);
    copperStaticGeos.push(jawTop);
    const jawBot = new THREE.BoxGeometry(0.036, 0.009, 0.022);
    jawBot.translate(-L * 0.5 + 0.004, 0.03, pz);
    copperStaticGeos.push(jawBot);

    // Copper bus lead up to fixed line contact
    const lineLead = new THREE.BoxGeometry(0.011, 0.068, 0.018);
    lineLead.translate(-0.078, 0.062, pz);
    copperStaticGeos.push(lineLead);
    const fixedBridge = new THREE.BoxGeometry(0.036, 0.01, 0.018);
    fixedBridge.translate(fixedContactX - 0.008, contactY - 0.01, pz);
    copperStaticGeos.push(fixedBridge);

    // Fixed silver-cadmium oxide contact button
    const fixedBtn = new THREE.CylinderGeometry(0.007, 0.007, 0.006, 12);
    fixedBtn.translate(fixedContactX + 0.006, contactY - 0.004, pz);
    silverGeos.push(fixedBtn);

    // 2. Moving Copper Contact Arm Pivot (snaps open on OFF/TRIP!)
    const armPivot = new THREE.Group();
    armPivot.name = 'MovingContactArmPivot';
    armPivot.position.set(0.018, contactY + 0.036, pz);
    const armMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.088, 0.01, 0.014)), copperMat);
    armMesh.position.set(-0.04, -0.028, 0);
    armMesh.rotation.z = 0.52;
    armPivot.add(armMesh);
    const movBtn = new THREE.Mesh(track(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 12)), silverMat);
    movBtn.position.set(-0.07, -0.036, 0);
    armPivot.add(movBtn);
    innardsGroup.add(armPivot);
    contactArmPivots.push(armPivot);

    // 3. De-Ion Arc Chute — 7 Stacked Steel U-Splitter Plates right beside the contact gap!
    for (let i = 0; i < 7; i++) {
      const ay = 0.028 + i * 0.011;
      tmpQuat.identity();
      tmpMat.compose(new THREE.Vector3(-0.036, ay, pz), tmpQuat, tmpScale);
      arcChuteMatrices.push(tmpMat.clone());
    }

    // Glowing electric arc mesh stretching from separating contacts into arc chute splitter grid
    const arcMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.048, 0.012)), arcGlowMat);
    arcMesh.position.set(-0.044, 0.068, pz);
    innardsGroup.add(arcMesh);
    arcMeshes.push(arcMesh);

    // 4. Helical Enameled Copper Magnetic Trip Coil (instantaneous short-circuit solenoid!)
    const coilGeo = createHelixTubeGeometry(0.014, 0.056, 7, 0.0032, 54);
    coilGeo.translate(0.038, 0.055, pz);
    coilGeos.push(coilGeo);

    // Moving steel armature plunger inside coil (slams toward trip bar on dead short!)
    const plunger = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0075, 0.0075, 0.046, 12)), steelMat);
    plunger.rotation.z = Math.PI / 2;
    plunger.position.set(0.038, 0.055, pz);
    innardsGroup.add(plunger);
    plungerMeshes.push(plunger);

    // 5. Curved Dual-Layer Brass / Invar Bimetallic Overload Strip (bends visibly under I²t heat!)
    const biPivot = new THREE.Group();
    biPivot.name = 'BimetallicOverloadStrip';
    biPivot.position.set(0.068, 0.072, pz);
    const invarHalf = new THREE.Mesh(track(new THREE.BoxGeometry(0.0045, 0.074, 0.015)), invarMat);
    invarHalf.position.set(-0.0022, 0.036, 0);
    const brassHalf = new THREE.Mesh(track(new THREE.BoxGeometry(0.0045, 0.074, 0.015)), brassMat);
    brassHalf.position.set(0.0022, 0.036, 0);
    biPivot.add(invarHalf, brassHalf);
    innardsGroup.add(biPivot);
    bimetallicPivots.push(biPivot);

    // 6. Flexible Braided Copper Shunt (connects moving arm to heater/coil!)
    const shuntCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.016, contactY + 0.036, pz),
      new THREE.Vector3(0.036, contactY + 0.058, pz),
      new THREE.Vector3(0.068, 0.072, pz),
    ]);
    copperStaticGeos.push(new THREE.TubeGeometry(shuntCurve, 14, 0.0042, 6, false));

    // 7. Helical Steel Over-Center Tension Return Spring under toggle cradle
    const springGeo = createHelixTubeGeometry(0.007, 0.044, 6, 0.0018, 36);
    springGeo.rotateZ(Math.PI / 2 - 0.35);
    springGeo.translate(0.0, handleY - 0.046, pz);
    steelStaticGeos.push(springGeo);

    // 8. Front Brass Box-Lug Load Terminal + Steel Clamp Screw
    const lugBody = new THREE.BoxGeometry(0.034, 0.032, 0.026);
    lugBody.translate(L * 0.5 - 0.016, 0.054, pz);
    brassGeos.push(lugBody);

    const lugScrew = new THREE.CylinderGeometry(0.008, 0.008, 0.024, 12);
    lugScrew.translate(L * 0.5 - 0.016, 0.078, pz);
    steelStaticGeos.push(lugScrew);
  });

  // Merge static metal batches into minimal draw calls
  const addMerged = (geos: THREE.BufferGeometry[], mat: THREE.Material, cast = false) => {
    const m = safeMerge(geos);
    if (!m) return;
    track(m);
    const mesh = new THREE.Mesh(m, mat);
    if (cast) mesh.castShadow = true;
    innardsGroup.add(mesh);
  };
  addMerged(copperStaticGeos, copperMat, true);
  addMerged(coilGeos, enameledCuMat, true);
  addMerged(brassGeos, brassMat, true);
  addMerged(silverGeos, silverMat);
  addMerged(steelStaticGeos, steelMat);

  // Single InstancedMesh for ALL 7 (or 14 on 2P!) De-Ion Arc Chute Steel Splitter Plates
  const plateGeo = track(new THREE.BoxGeometry(0.042, 0.0038, 0.024));
  const arcChuteInst = new THREE.InstancedMesh(plateGeo, steelMat, arcChuteMatrices.length);
  arcChuteMatrices.forEach((mat, i) => arcChuteInst.setMatrixAt(i, mat));
  arcChuteInst.instanceMatrix.needsUpdate = true;
  innardsGroup.add(arcChuteInst);

  // --- OPTIONAL DUAL-FUNCTION AFCI/GFCI ELECTRONICS BAY (PCB, TOROID CT RING, MOV, TEST BTN & PIGTAIL) ---
  if (spec.hasElectronicsPcb) {
    const pcbGroup = new THREE.Group();
    pcbGroup.name = 'AfciGfciSensePcb';
    pcbGroup.position.set(-L * 0.25, H * 0.42, 0);

    // Green FR-4 sense board
    const board = new THREE.Mesh(track(new THREE.BoxGeometry(0.068, 0.095, 0.008)), pcbMat);
    board.position.set(0, 0, -0.012);
    pcbGroup.add(board);

    // Toroidal Ferrite Differential Current Transformer (CT) Ring
    const ctRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.019, 0.007, 10, 20)), ferriteMat);
    ctRing.position.set(-0.006, 0.012, 0.006);
    pcbGroup.add(ctRing);

    // Blue MOV surge suppressor disc
    const movDisc = new THREE.Mesh(track(new THREE.CylinderGeometry(0.012, 0.012, 0.006, 14)), movBlueMat);
    movDisc.rotation.x = Math.PI / 2;
    movDisc.position.set(0.016, -0.024, 0.002);
    pcbGroup.add(movDisc);

    // Coiled white neutral pigtail exiting rear housing
    const pigGeo = track(createHelixTubeGeometry(0.014, 0.09, 3.5, 0.0045, 42));
    pigGeo.translate(-L * 0.34, -H * 0.16, 0);
    pcbGroup.add(new THREE.Mesh(pigGeo, whiteWireMat));

    innardsGroup.add(pcbGroup);

    // Clickable Purple TEST button poking out the top face beside handle!
    const testBtn = new THREE.Mesh(track(new THREE.CylinderGeometry(0.011, 0.011, 0.024, 14)), purpleBtnMat);
    testBtn.position.set(-0.072, H * 0.78, 0);
    testBtn.userData.interactivePartId = 'breaker_gfci_test';
    testBtn.userData.partLabel = 'AFCI/GFCI TEST Button';
    testBtn.userData.partDescription = 'Injects simulated ground-fault imbalance through the ferrite CT ring.';
    root.add(testBtn);
  }

  // --- TOP TOGGLE HANDLE & ORANGE MID-TRIP FLAG ---
  const handlePivot = new THREE.Group();
  handlePivot.name = 'BreakerHandlePivot';
  handlePivot.position.set(0, handleY - 0.012, 0);
  handlePivot.userData.kinematicJoint = {
    jointId: 'breaker_toggle_hinge',
    kind: 'hinge',
    axis: [0, 0, 1],
    minLimit: -0.52,
    maxLimit: 0.52,
  };

  const handleStampTex = createBreakerHandleStampTexture(spec.ratedAmps);
  if (handleStampTex) track(handleStampTex);
  const handleStampMat = track(
    new THREE.MeshStandardMaterial({
      ...(handleStampTex ? { map: handleStampTex } : {}),
      color: '#ffffff',
      roughness: 0.42,
    }),
  );
  const handleGeo = track(new THREE.BoxGeometry(0.026, 0.056, W * 0.78));
  const handleMesh = new THREE.Mesh(handleGeo, shellOuterMat);
  handleMesh.position.set(0, 0.032, 0);
  handleMesh.castShadow = true;
  handleMesh.userData.interactivePartId = 'breaker_handle';
  handleMesh.userData.partLabel = `${spec.shortLabel} Toggle Handle`;
  handleMesh.userData.partDescription = 'Click to flip ON/OFF or reset from TRIPPED.';
  handlePivot.add(handleMesh);

  // Molded amp rating cap on top of toggle lever
  const stampCap = new THREE.Mesh(track(new THREE.PlaneGeometry(0.022, 0.022)), handleStampMat);
  stampCap.rotation.x = -Math.PI / 2;
  stampCap.position.set(0, 0.0605, 0);
  handlePivot.add(stampCap);

  root.add(handlePivot);

  // Orange QO Visi-Trip window flag (pops into view when TRIPPED!)
  const tripFlagMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.026, 0.012, W * 0.42)), tripFlagMat);
  tripFlagMesh.position.set(-0.044, handleY + 0.008, 0);
  tripFlagMesh.visible = false;
  root.add(tripFlagMesh);

  // --- LIVE RUNTIME STATE & INTERACTION ---
  let simState = createInitialBreakerSimState(
    spec.ratedAmps * 0.65,
    (recipe.geometryParams.mechState ?? 1) < 0.5 ? 'off' : 'on',
  );
  let lastEvent = `${spec.shortLabel} live — slice with studio Cutaway (Z axis) or Explode to see innards!`;

  const applySimToMeshes = () => {
    // Handle pivots between ON (+26° toward line -X? +Z CCW moves +Y toward -X), TRIPPED (0°), OFF (-26°)
    handlePivot.rotation.z =
      simState.mechState === 'on' ? 0.44 : simState.mechState === 'off' ? -0.44 : 0.0;
    tripFlagMesh.visible = simState.mechState === 'tripped';

    // Moving contact arms snap open
    for (const pivot of contactArmPivots) {
      pivot.rotation.z = -simState.contactOpen01 * 0.58;
    }

    // Bimetallic strip warps & glows dull orange under I²t overload heating
    const heat = simState.heat01;
    for (const bi of bimetallicPivots) {
      bi.rotation.z = -heat * 0.42;
    }
    invarMat.emissive.set('#ea580c');
    invarMat.emissiveIntensity = Math.pow(heat, 2) * 1.4;

    // Magnetic solenoid plunger slams left toward latch bar on short circuit
    for (const plunger of plungerMeshes) {
      plunger.position.x = 0.038 - simState.plungerStroke01 * 0.024;
    }

    // De-ion arc chute blue-white plasma arc flash
    arcGlowMat.opacity = Math.min(0.95, simState.arcIntensity01);
    for (const arc of arcMeshes) {
      arc.visible = simState.arcIntensity01 > 0.03;
      const pulse = 0.85 + 0.3 * Math.sin(simState.elapsedSec * 58);
      arc.scale.set(pulse, 0.8 + simState.arcIntensity01 * 0.5, 1);
    }
  };

  const getOverlaySnapshot = (): CircuitBreakerOverlaySnapshot => ({
    kind: 'circuit_breaker',
    breakerName: spec.label,
    archetypeId: spec.id,
    shortLabel: spec.shortLabel,
    poles: spec.poles,
    ratedAmps: spec.ratedAmps,
    voltageLabel: spec.voltageLabel,
    hasElectronicsPcb: spec.hasElectronicsPcb,
    mechState: simState.mechState,
    statusLabel: getBreakerStatusLabel(simState, spec),
    loadAmps: Number(simState.loadAmps.toFixed(1)),
    heatPct: Math.round(simState.heat01 * 100),
    bimetallicTempC: estimateBimetallicTempC(simState.heat01),
    arcIntensity01: Number(simState.arcIntensity01.toFixed(2)),
    tripCause: simState.tripCause,
    tripCount: simState.tripCount,
    lastEvent,
  });

  const dispatchAction = (action: string, payload?: string): { toast?: string } | void => {
    if (action === 'cb_toggle_handle') {
      simState = triggerBreakerManualToggle(simState, spec);
      lastEvent = `Handle → ${simState.mechState.toUpperCase()}`;
      applySimToMeshes();
      return { toast: lastEvent };
    }
    if (action === 'cb_set_load' && payload) {
      const val = Number(payload);
      if (Number.isFinite(val)) {
        simState = { ...simState, loadAmps: Math.max(0, val) };
        lastEvent = `Applied test load: ${simState.loadAmps.toFixed(0)}A (${Math.round((simState.loadAmps / spec.ratedAmps) * 100)}%)`;
        return { toast: lastEvent };
      }
    }
    if (action === 'cb_short_circuit') {
      simState = { ...simState, mechState: 'on', loadAmps: spec.ratedAmps * 10 };
      simState = stepBreakerPhysics(simState, spec, 0.016);
      lastEvent = `DEAD SHORT (${spec.ratedAmps * 10}A)! Magnetic solenoid slammed & arc quenched in 7-plate chute!`;
      applySimToMeshes();
      return { toast: lastEvent };
    }
    if (action === 'cb_gfci_test') {
      simState = triggerBreakerGfciTest(simState);
      lastEvent = 'GFCI/AFCI TEST injected 30mA CT imbalance — breaker tripped!';
      applySimToMeshes();
      return { toast: lastEvent };
    }
    if (action === 'cb_reset') {
      simState = createInitialBreakerSimState(spec.ratedAmps * 0.65, 'on');
      lastEvent = `Reset ${spec.shortLabel} to nominal closed load`;
      applySimToMeshes();
      return { toast: lastEvent };
    }
  };

  const interactiveBridge: AssetInteractiveBridge = {
    getState: getOverlaySnapshot,
    dispatchAction,
    handlePointerHit: (hit) => {
      const partId = hit.object?.userData?.interactivePartId as string | undefined;
      if (partId === 'breaker_handle') {
        const res = dispatchAction('cb_toggle_handle');
        return { handled: true, toast: res && typeof res === 'object' ? res.toast : undefined };
      }
      if (partId === 'breaker_gfci_test') {
        const res = dispatchAction('cb_gfci_test');
        return { handled: true, toast: res && typeof res === 'object' ? res.toast : undefined };
      }
      return { handled: false };
    },
  };

  const vrmAnchors: VrmAnchor[] = [
    {
      id: 'breaker_handle_grip',
      role: 'hand_grip_r',
      vrmBone: 'rightHand',
      label: `${spec.shortLabel} Toggle Handle`,
      gripPose: 'pinch',
      position: [0, handleY + 0.04, 0],
      rotationEuler: [0, 0, 0],
    },
    {
      id: 'breaker_body_hold',
      role: 'hand_grip_l',
      vrmBone: 'leftHand',
      label: 'Molded Case Grip',
      gripPose: 'power_grip',
      position: [0, H * 0.38, -halfW],
      rotationEuler: [0, Math.PI, 0],
    },
  ];

  // Apply initial explode / pose
  const initExplode = recipe.constructionTiers.explodeM ?? 0;
  frontShellGroup.position.z = initExplode * 0.55;
  backShellGroup.position.z = -initExplode * 0.25;
  applySimToMeshes();

  return {
    root,
    interactiveBridge,
    vrmAnchors,
    needsContinuousLoop: true,
    update: (dt: number, _elapsed: number, explodeM: number) => {
      frontShellGroup.position.z = explodeM * 0.55;
      backShellGroup.position.z = -explodeM * 0.25;
      const prevMech = simState.mechState;
      simState = stepBreakerPhysics(simState, spec, dt);
      if (prevMech === 'on' && simState.mechState === 'tripped') {
        lastEvent =
          simState.tripCause === 'magnetic_short'
            ? 'MAGNETIC TRIP! Solenoid plunger snapped contacts open!'
            : 'THERMAL OVERLOAD TRIP! Bimetallic strip bent & released latch!';
      }
      applySimToMeshes();
    },
    dispose: () => {
      for (const item of disposables) item.dispose();
    },
  };
}
