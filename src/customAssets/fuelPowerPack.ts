import * as THREE from 'three';
import { buildBishopTubeGeometry } from '../utils/geometryMath';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { DEFAULT_VEHICLE_HARDPOINTS } from './vehicleHardpoints';

export const FUEL_POWER_PACK_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'fuel_power_pack',
  shortLabel: 'Fuel Cell & HV Pack',
  name: 'FIA Fuel Cell, Surge Tank & 800V HV Battery Pack',
  category: 'Powertrain & Cooling',
  description:
    'TIG-welded FIA aluminum fuel cell with recessed 12-bolt billet filler cap, baffled surge pot, twin inline motorsport pumps, and braided AN fuel lines — switchable to an 800V skateboard EV battery pack with HV contactor box and engine-bay dry-sump tank, catch can, and FIA kill-switch battery box.',
  sliders: [
    {
      key: 'energyType',
      label: 'Energy Module',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'FIA Fuel Cell' },
        { value: 1, label: '800V HV Pack' },
      ],
    },
    {
      key: 'auxKit',
      label: 'Engine Bay Aux',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Full Aux Bay' },
        { value: 1, label: 'Core Only' },
      ],
    },
    {
      key: 'lineFinish',
      label: 'Plumbing Finish',
      min: 0,
      max: 1,
      step: 1,
      options: [
        { value: 0, label: 'Braided SS' },
        { value: 1, label: 'Black AN' },
      ],
    },
    { key: 'cellWidth', label: 'Pack Width', min: 0.44, max: 0.96, step: 0.04, unit: 'm' },
    { key: 'cellLength', label: 'Pack Length', min: 0.38, max: 1.05, step: 0.04, unit: 'm' },
    { key: 'cellHeight', label: 'Pack Height', min: 0.14, max: 0.34, step: 0.02, unit: 'm' },
  ],
  presets: [
    {
      id: 'fuel_fia_endurance',
      label: 'FIA Fuel Cell + Aux Bay',
      recipe: {
        version: '1.0.0',
        name: 'FIA Aluminum Fuel Cell, Surge Tank & Dry-Sump Aux Kit',
        seed: 7204,
        family: 'custom_asset',
        customAssetId: 'fuel_power_pack',
        presetId: 'fuel_fia_endurance',
        geometryParams: {
          energyType: 0,
          auxKit: 0,
          lineFinish: 0,
          cellWidth: 0.64,
          cellLength: 0.48,
          cellHeight: 0.24,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.004, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#bac4d2',
          accentColor: '#d42228',
          roughness: 0.24,
          metalness: 0.92,
          clearcoat: 0.36,
          normalStrength: 0.48,
          wear: 0.12,
          emissiveIntensity: 0.04,
          patternScale: 3.1,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 34, friction: 0.6, restitution: 0.14, windStrength: 0, damping: 0.28 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 320, resonance: 0.78, decaySec: 0.5 },
        vrmAnchors: [
          { id: 'fuel_filler_cap', role: 'hand_grip_r', position: [0, 0.28, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'fuel_baja_stealth',
      label: 'Baja Black-AN Fuel Cell',
      recipe: {
        version: '1.0.0',
        name: 'Baja Long-Range Fuel Cell & Black-AN Surge System',
        seed: 7248,
        family: 'custom_asset',
        customAssetId: 'fuel_power_pack',
        presetId: 'fuel_baja_stealth',
        geometryParams: {
          energyType: 0,
          auxKit: 1,
          lineFinish: 1,
          cellWidth: 0.82,
          cellLength: 0.56,
          cellHeight: 0.28,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.005, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'carbon_kintsugi',
          baseColor: '#282d36',
          accentColor: '#e59a38',
          roughness: 0.42,
          metalness: 0.82,
          clearcoat: 0.24,
          normalStrength: 0.56,
          wear: 0.2,
          emissiveIntensity: 0.04,
          patternScale: 3.4,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 42, friction: 0.64, restitution: 0.12, windStrength: 0, damping: 0.3 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 260, resonance: 0.72, decaySec: 0.48 },
        vrmAnchors: [
          { id: 'fuel_filler_cap', role: 'hand_grip_r', position: [0, 0.3, 0], rotationEuler: [0, 0, 0] },
        ],
      },
    },
    {
      id: 'hv_800v_skateboard',
      label: '800V EV Floor Battery Pack',
      recipe: {
        version: '1.0.0',
        name: '800V Liquid-Cooled Skateboard HV Battery Pack & Contactor Box',
        seed: 7280,
        family: 'custom_asset',
        customAssetId: 'fuel_power_pack',
        presetId: 'hv_800v_skateboard',
        geometryParams: {
          energyType: 1,
          auxKit: 0,
          lineFinish: 0,
          cellWidth: 0.88,
          cellLength: 0.96,
          cellHeight: 0.16,
        },
        constructionTiers: { explodeM: 0.0, wallThicknessM: 0.006, showInternalFrame: true, hallmarkDeboss: true },
        materialParams: {
          preset: 'brushed_metal',
          baseColor: '#363d49',
          accentColor: '#ff6210',
          roughness: 0.32,
          metalness: 0.86,
          clearcoat: 0.38,
          normalStrength: 0.52,
          wear: 0.1,
          emissiveIntensity: 0.12,
          patternScale: 3.2,
        },
        colliderParams: { strategy: 'convex_hull', paddingM: 0.012, autoGround: true },
        physicsParams: { massKg: 240, friction: 0.68, restitution: 0.1, windStrength: 0, damping: 0.36 },
        audioParams: { profile: 'metal_clang', baseFreqHz: 220, resonance: 0.68, decaySec: 0.44 },
        vrmAnchors: [
          { id: 'hv_service_plug', role: 'hand_grip_r', position: [0, 0.22, 0.36], rotationEuler: [0, 0, 0] },
        ],
      },
    },
  ],

  generate: (recipe, materials) => {
    const root = new THREE.Group();
    root.name = 'Custom_FuelPowerPack_Asset';
    root.userData.vehicleHardpoints = DEFAULT_VEHICLE_HARDPOINTS;

    const g = recipe.geometryParams;
    const isEvPack = Math.round(g.energyType ?? 0) >= 1;
    const includeAux = Math.round(g.auxKit ?? 0) === 0;
    const isBlackLines = Math.round(g.lineFinish ?? 0) >= 1;
    const w = THREE.MathUtils.clamp(g.cellWidth ?? 0.64, 0.4, 1.05);
    const len = THREE.MathUtils.clamp(g.cellLength ?? 0.48, 0.34, 1.15);
    const h = THREE.MathUtils.clamp(g.cellHeight ?? 0.24, 0.12, 0.38);

    const disposables: Array<{ dispose: () => void }> = [];

    const darkMat = new THREE.MeshStandardMaterial({ color: 0x222730, roughness: 0.46, metalness: 0.78 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdde4ee, roughness: 0.16, metalness: 0.94 });
    const hvOrangeMat = new THREE.MeshStandardMaterial({ color: 0xff6210, roughness: 0.34, metalness: 0.22 });
    const anBlueMat = new THREE.MeshStandardMaterial({ color: 0x1a70d6, roughness: 0.22, metalness: 0.88 });
    const anRedMat = new THREE.MeshStandardMaterial({ color: 0xd62228, roughness: 0.22, metalness: 0.88 });
    const lineMat = new THREE.MeshStandardMaterial({
      color: isBlackLines ? 0x1a1d23 : 0xaab4c2,
      roughness: isBlackLines ? 0.65 : 0.32,
      metalness: isBlackLines ? 0.25 : 0.88,
    });
    const ghostLidMat = new THREE.MeshPhysicalMaterial({
      color: 0x6b829e,
      metalness: 0.25,
      roughness: 0.16,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    disposables.push(darkMat, chromeMat, hvOrangeMat, anBlueMat, anRedMat, lineMat, ghostLidMat);

    const mainTier = new THREE.Group();
    mainTier.name = 'fuel_cell_body';
    const surgeTier = new THREE.Group();
    surgeTier.name = 'surge_pump_tier';
    const linesTier = new THREE.Group();
    linesTier.name = 'plumbing_lines_tier';

    if (isEvPack) {
      // =========================================================================
      // 800V SKATEBOARD EV FLOOR BATTERY PACK + CELL MODULES + HV CONTACTOR BOX
      // =========================================================================
      const trayParts: THREE.BufferGeometry[] = [];
      const baseTray = new THREE.BoxGeometry(w, h * 0.35, len);
      baseTray.translate(0, h * 0.175, 0);
      trayParts.push(baseTray);
      // Perimeter crash-rail mounting flanges
      for (const side of [-1, 1]) {
        const rail = new THREE.BoxGeometry(0.055, h * 0.72, len * 0.96);
        rail.translate(side * (w * 0.5 + 0.02), h * 0.36, 0);
        trayParts.push(rail);
      }
      const trayGeo = mergeStaticGeometries(trayParts);
      disposables.push(trayGeo);
      const trayMesh = new THREE.Mesh(trayGeo, darkMat);
      trayMesh.castShadow = true;
      mainTier.add(trayMesh);

      // 8 Prismatic Li-Ion Cell Modules visible under smoked polycarbonate inspection lid!
      const cellParts: THREE.BufferGeometry[] = [];
      const cols = 2;
      const rows = 4;
      const cw = (w * 0.82) / cols;
      const cl = (len * 0.82) / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = (c === 0 ? -0.5 : 0.5) * (cw + 0.025);
          const cz = ((r / (rows - 1)) - 0.5) * (len * 0.72);
          const cellG = new THREE.BoxGeometry(cw - 0.015, h * 0.54, cl - 0.016);
          cellG.translate(cx, h * 0.55, cz);
          cellParts.push(cellG);
        }
      }
      const cellsGeo = mergeStaticGeometries(cellParts);
      const lidGeo = new THREE.BoxGeometry(w * 0.98, 0.012, len * 0.96);
      lidGeo.translate(0, h * 0.9, 0);
      disposables.push(cellsGeo, lidGeo);
      mainTier.add(new THREE.Mesh(cellsGeo, materials.primary), new THREE.Mesh(lidGeo, ghostLidMat));

      // Orange 800V HV Contactor Junction Box & Shielded Twin HV Umbilicals
      const jbGeo = new THREE.BoxGeometry(0.22, 0.085, 0.18);
      jbGeo.translate(0, h + 0.045, len * 0.32);
      const hvCableParts: THREE.BufferGeometry[] = [jbGeo];
      for (const side of [-1, 1]) {
        const hvCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.06, h + 0.045, len * 0.4),
          new THREE.Vector3(side * 0.1, h + 0.06, len * 0.54),
          new THREE.Vector3(side * 0.12, h * 0.65, len * 0.62),
        ]);
        hvCableParts.push(buildBishopTubeGeometry(hvCurve, 14, 10, () => 0.016));
      }
      const hvGeo = mergeStaticGeometries(hvCableParts);
      disposables.push(hvGeo);
      linesTier.add(new THREE.Mesh(hvGeo, hvOrangeMat));
    } else {
      // =========================================================================
      // FIA TIG-WELDED ALUMINUM FUEL CELL, BILLET FILLER CAP, SURGE TANK & PUMPS
      // =========================================================================
      const cellGeo = new THREE.BoxGeometry(w, h, len);
      cellGeo.translate(0, h * 0.5 + 0.012, 0);
      disposables.push(cellGeo);
      const cellMesh = new THREE.Mesh(cellGeo, materials.primary);
      cellMesh.castShadow = true;
      cellMesh.receiveShadow = true;
      mainTier.add(cellMesh);

      // Hold-down steel mounting straps + bottom sump tray
      const strapParts: THREE.BufferGeometry[] = [];
      for (const sx of [-w * 0.28, w * 0.28]) {
        const topS = new THREE.BoxGeometry(0.036, 0.012, len + 0.03);
        topS.translate(sx, h + 0.016, 0);
        const fS = new THREE.BoxGeometry(0.036, h + 0.02, 0.012);
        fS.translate(sx, h * 0.5 + 0.012, len * 0.5 + 0.01);
        const rS = new THREE.BoxGeometry(0.036, h + 0.02, 0.012);
        rS.translate(sx, h * 0.5 + 0.012, -len * 0.5 - 0.01);
        strapParts.push(topS, fS, rS);
      }
      const strapGeo = mergeStaticGeometries(strapParts);
      disposables.push(strapGeo);
      mainTier.add(new THREE.Mesh(strapGeo, darkMat));

      // Recessed Billet 12-Bolt Flush Aero Filler Neck Cap
      const capRing = new THREE.CylinderGeometry(0.072, 0.076, 0.022, 22);
      capRing.translate(0, h + 0.022, 0);
      const capHandle = new THREE.BoxGeometry(0.092, 0.018, 0.022);
      capHandle.translate(0, h + 0.038, 0);
      const capGeo = mergeStaticGeometries([capRing, capHandle]);
      disposables.push(capGeo);
      mainTier.add(new THREE.Mesh(capGeo, materials.accent));

      // External Baffled Surge Tank + Twin Bosch-Style Motorsport Inline Fuel Pumps
      const surgeX = w * 0.5 + 0.11;
      const surgeBody = new THREE.CylinderGeometry(0.068, 0.068, h * 0.92, 20);
      surgeBody.translate(surgeX, h * 0.46 + 0.012, -len * 0.14);
      const pumpA = new THREE.CylinderGeometry(0.028, 0.028, 0.16, 16);
      pumpA.rotateX(Math.PI / 2);
      pumpA.translate(surgeX, 0.055, len * 0.22);
      const pumpB = new THREE.CylinderGeometry(0.028, 0.028, 0.16, 16);
      pumpB.rotateX(Math.PI / 2);
      pumpB.translate(surgeX + 0.068, 0.055, len * 0.22);
      const surgeGeo = mergeStaticGeometries([surgeBody, pumpA, pumpB]);
      disposables.push(surgeGeo);
      const surgeMesh = new THREE.Mesh(surgeGeo, chromeMat);
      surgeMesh.castShadow = true;
      surgeTier.add(surgeMesh);

      // Red & Blue AN-8 Bulkhead Fittings + Braided Fuel Feed/Return Lines
      const anRedParts: THREE.BufferGeometry[] = [];
      const anBlueParts: THREE.BufferGeometry[] = [];
      for (const [fx, fz] of [
        [w * 0.34, -len * 0.2],
        [surgeX, -len * 0.14],
        [surgeX, len * 0.32],
      ]) {
        const fit = new THREE.CylinderGeometry(0.014, 0.014, 0.024, 6);
        fit.translate(fx, h + 0.022, fz);
        anRedParts.push(fit);
      }
      for (const [fx, fz] of [
        [w * 0.34, len * 0.18],
        [surgeX + 0.068, len * 0.32],
      ]) {
        const fit = new THREE.CylinderGeometry(0.014, 0.014, 0.024, 6);
        fit.translate(fx, h + 0.022, fz);
        anBlueParts.push(fit);
      }
      const anRedGeo = mergeStaticGeometries(anRedParts);
      const anBlueGeo = mergeStaticGeometries(anBlueParts);
      disposables.push(anRedGeo, anBlueGeo);
      linesTier.add(new THREE.Mesh(anRedGeo, anRedMat), new THREE.Mesh(anBlueGeo, anBlueMat));

      const hoseParts: THREE.BufferGeometry[] = [];
      const feedCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(w * 0.34, h + 0.025, -len * 0.2),
        new THREE.Vector3(w * 0.45, h + 0.06, -len * 0.18),
        new THREE.Vector3(surgeX, h + 0.02, -len * 0.14),
      ]);
      const pumpCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(surgeX, 0.055, -len * 0.06),
        new THREE.Vector3(surgeX, 0.055, len * 0.14),
        new THREE.Vector3(surgeX, 0.055, len * 0.34),
      ]);
      const retCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(surgeX + 0.068, 0.055, len * 0.32),
        new THREE.Vector3(surgeX + 0.068, h * 0.72, len * 0.26),
        new THREE.Vector3(w * 0.34, h + 0.025, len * 0.18),
      ]);
      hoseParts.push(
        buildBishopTubeGeometry(feedCurve, 14, 8, () => 0.009),
        buildBishopTubeGeometry(pumpCurve, 12, 8, () => 0.009),
        buildBishopTubeGeometry(retCurve, 16, 8, () => 0.009),
      );
      const hosesGeo = mergeStaticGeometries(hoseParts);
      disposables.push(hosesGeo);
      linesTier.add(new THREE.Mesh(hosesGeo, lineMat));
    }

    // =========================================================================
    // ENGINE BAY AUXILIARIES: DRY-SUMP OIL TANK, CATCH CAN & BATTERY KILL-SWITCH
    // =========================================================================
    if (includeAux) {
      const auxX = -(w * 0.5 + 0.14);
      const auxChromeParts: THREE.BufferGeometry[] = [];
      // Tall baffled Dry-Sump Oil Tank
      const drySump = new THREE.CylinderGeometry(0.068, 0.068, 0.3, 18);
      drySump.translate(auxX, 0.16, -0.06);
      auxChromeParts.push(drySump);
      // Breather Oil Catch Can with mesh filter top
      const catchCan = new THREE.CylinderGeometry(0.042, 0.042, 0.14, 16);
      catchCan.translate(auxX, 0.08, 0.12);
      auxChromeParts.push(catchCan);
      const auxChromeGeo = mergeStaticGeometries(auxChromeParts);
      disposables.push(auxChromeGeo);
      surgeTier.add(new THREE.Mesh(auxChromeGeo, chromeMat));

      // AGM Race Battery Box + Red FIA Master Kill Switch Key
      const battBox = new THREE.BoxGeometry(0.18, 0.15, 0.14);
      battBox.translate(auxX - 0.16, 0.085, 0.02);
      const killKey = new THREE.BoxGeometry(0.05, 0.024, 0.014);
      killKey.translate(auxX - 0.16, 0.18, 0.02);
      disposables.push(battBox, killKey);
      surgeTier.add(new THREE.Mesh(battBox, darkMat), new THREE.Mesh(killKey, anRedMat));
    }

    root.add(mainTier, surgeTier, linesTier);

    const applyExplode = (explodeM: number) => {
      surgeTier.position.x = explodeM * 0.6;
      linesTier.position.y = explodeM * 0.65;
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

  generateThreeModuleBody: () => `  // Custom Parametric Asset: FIA Fuel Cell, Surge Tank & 800V HV Pack
  const isEv = Math.round(params.energyType ?? 0) >= 1;
  const w = params.cellWidth ?? 0.64;
  const len = params.cellLength ?? 0.48;
  const h = params.cellHeight ?? 0.24;

  const bodyGeo = new THREE.BoxGeometry(w, h, len);
  const capGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.026, 18);
  disposables.push(bodyGeo, capGeo);

  const cell = new THREE.Group();
  cell.name = 'fuel_cell_body';
  const box = new THREE.Mesh(bodyGeo, isEv ? secondaryMat : primaryMat);
  box.position.y = h * 0.5 + 0.01;
  const cap = new THREE.Mesh(capGeo, accentMat);
  cap.position.y = h + 0.025 + recipe.constructionTiers.explodeM * 0.5;
  cell.add(box, cap);
  root.add(cell);

  const update = (_dt: number, _elapsed: number) => {};`,
};
