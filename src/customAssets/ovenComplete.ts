import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import {
  buildHolidayDishesParts,
  buildRoastTurkeyParts,
} from './ovenFeastDishes';
import { makeCustomRecipe } from './recipeHelper';

function createOvenDisplayTexture(
  tempF: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#080c14';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#2c3a4f';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 88);

  ctx.fillStyle = '#fb923c';
  ctx.font = 'bold 34px monospace';
  ctx.fillText(`${Math.round(tempF)}°F`, 18, 52);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('CONVECT ROAST', 124, 34);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '13px monospace';
  ctx.fillText('TIMER 02:15', 124, 58);

  ctx.fillStyle = '#22c55e';
  ctx.fillRect(18, 70, 220, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(tex);
  return tex;
}

/**
 * Heritage 30" Pro Gas Range & Holiday Roast Feast — True 1:1 real-world meter scale (0.762m W × 1.05m H × 0.68m D).
 * Features brushed stainless steel pro chassis, cobalt speckled enamel cavity, toggleable Side-Wall X-Ray Cutaway,
 * hinged glass-window oven door with sliding lower rack, spinning rear convection fan, glowing bake/broil coils,
 * 4 cast-iron spider grates with brass gas burners & live blue flame rings, 6 knurled champagne knobs + digital display,
 * and complete Holiday Roast Turkey + Pies & Casseroles staging!
 */
export const HERITAGE_OVEN_COMPLETE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'heritage_oven_feast_v2',
  shortLabel: 'Heritage Range & Feast',
  name: 'Heritage 30" Pro Gas Range & Thanksgiving Roast Feast',
  category: 'Appliances & Culinary',
  description:
    'True 1:1 scale 30" stainless pro gas range with cobalt enamel cavity, X-ray side cutaway, animated hinged glass oven door, sliding chrome racks, spinning convection fan, glowing coils, brass gas burners, and full Thanksgiving turkey & pies spread.',
  sliders: [
    { key: 'doorOpenPct', label: 'Oven Door Open', min: 0, max: 100, step: 5, unit: '%' },
    { key: 'cutawayWall', label: 'Side-Wall X-Ray Cutaway', min: 0, max: 1, step: 1, unit: '' },
    { key: 'ovenTempF', label: 'Oven Temperature', min: 200, max: 475, step: 25, unit: '°F' },
    { key: 'feastStage', label: 'Stage (0=Roast 1=Pies 2=Feast on Top)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'burnerFlame', label: 'Cooktop Gas Flames', min: 0, max: 1, step: 1, unit: '' },
    { key: 'bodyFinish', label: 'Finish (0=Stainless 1=Cobalt 2=Matte Black)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'foilTent', label: 'Turkey Foil Tent', min: 0, max: 1, step: 1, unit: '' },
    { key: 'fanSpeed', label: 'Convection Fan Speed', min: 0, max: 3, step: 0.5, unit: 'x' },
  ],
  presets: [
    {
      id: 'oven_roast_turkey',
      label: 'Roast Turkey in Cavity',
      recipe: makeCustomRecipe({
        customAssetId: 'heritage_oven_feast_v2',
        presetId: 'oven_roast_turkey',
        name: 'Heritage Range — Golden Roast Turkey',
        seed: 8701,
        geometryParams: { doorOpenPct: 68, cutawayWall: 0, ovenTempF: 375, feastStage: 0, burnerFlame: 1, bodyFinish: 0, foilTent: 0, fanSpeed: 1.5 },
        materialPreset: 'brushed_metal',
        baseColor: '#cfd5de',
        accentColor: '#d4a442',
        massKg: 138,
        paddingM: 0.01,
      }),
    },
    {
      id: 'oven_cutaway_xray',
      label: 'X-Ray Cutaway & Pies',
      recipe: makeCustomRecipe({
        customAssetId: 'heritage_oven_feast_v2',
        presetId: 'oven_cutaway_xray',
        name: 'Heritage Range — X-Ray Cavity Cutaway',
        seed: 8702,
        geometryParams: { doorOpenPct: 20, cutawayWall: 1, ovenTempF: 425, feastStage: 1, burnerFlame: 1, bodyFinish: 1, foilTent: 0, fanSpeed: 2.0 },
        materialPreset: 'thin_film_chrome',
        baseColor: '#1d3c74',
        accentColor: '#d4a442',
        massKg: 140,
        paddingM: 0.01,
      }),
    },
    {
      id: 'oven_feast_top',
      label: 'Feast Resting on Grates',
      recipe: makeCustomRecipe({
        customAssetId: 'heritage_oven_feast_v2',
        presetId: 'oven_feast_top',
        name: 'Heritage Matte-Black Range — Feast Ready',
        seed: 8703,
        geometryParams: { doorOpenPct: 35, cutawayWall: 0, ovenTempF: 325, feastStage: 2, burnerFlame: 0, bodyFinish: 2, foilTent: 1, fanSpeed: 1.0 },
        materialPreset: 'carbon_kintsugi',
        baseColor: '#22262e',
        accentColor: '#e59a38',
        massKg: 146,
        paddingM: 0.01,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const doorOpenPct = THREE.MathUtils.clamp(gp.doorOpenPct ?? 68, 0, 100);
    const cutawayWall = (gp.cutawayWall ?? 0) >= 0.5;
    const ovenTempF = gp.ovenTempF ?? 375;
    const feastStage = Math.round(gp.feastStage ?? 0);
    const burnerFlame = (gp.burnerFlame ?? 1) >= 0.5;
    const bodyFinish = Math.round(gp.bodyFinish ?? 0);
    const foilTent = (gp.foilTent ?? 0) >= 0.5;
    const fanSpeed = gp.fanSpeed ?? 1.5;

    const disposables: Array<{ dispose: () => void }> = [];
    const dispTex = createOvenDisplayTexture(ovenTempF, disposables);

    // 30" Commercial Pro Range Real-World Dimensions (meters)
    const W = 0.762;
    const H = 0.914;
    const D = 0.680;
    const wallT = 0.056;
    const cavW = W - wallT * 2;
    const cavBot = 0.165;
    const cavTop = 0.715;
    const cavH = cavTop - cavBot;
    const cavBackZ = -D * 0.5 + 0.072;
    const cavFrontZ = D * 0.5 - 0.028;

    const steelParts: THREE.BufferGeometry[] = [];
    const enamelParts: THREE.BufferGeometry[] = [];
    const castIronParts: THREE.BufferGeometry[] = [];
    const brassParts: THREE.BufferGeometry[] = [];
    const coilParts: THREE.BufferGeometry[] = [];
    const flameParts: THREE.BufferGeometry[] = [];
    const chromeParts: THREE.BufferGeometry[] = [];

    // 1. Heavy Commercial Leveling Feet & Lower Kick-Toe Drawer
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.CylinderGeometry(0.026, 0.022, 0.075, 12);
        leg.translate(sx * (W * 0.43), 0.0375, sz * (D * 0.40));
        chromeParts.push(leg);
      }
    }
    const baseDrawer = makeChamferedBoxGeo(W, 0.095, D - 0.03, 0.008, 1);
    baseDrawer.translate(0, 0.115, -0.005);
    steelParts.push(baseDrawer);

    // 2. Hollow Chassis Shell (Left Side, Right Side unless Cutaway, Rear Wall, Top Cooktop Deck)
    const leftWall = makeChamferedBoxGeo(wallT, H - 0.16, D - 0.02, 0.008, 1);
    leftWall.translate(-W * 0.5 + wallT * 0.5, 0.16 + (H - 0.16) * 0.5, -0.005);
    steelParts.push(leftWall);

    if (!cutawayWall) {
      const rightWall = makeChamferedBoxGeo(wallT, H - 0.16, D - 0.02, 0.008, 1);
      rightWall.translate(W * 0.5 - wallT * 0.5, 0.16 + (H - 0.16) * 0.5, -0.005);
      steelParts.push(rightWall);
    }

    const backWall = makeChamferedBoxGeo(W, H - 0.16, 0.068, 0.008, 1);
    backWall.translate(0, 0.16 + (H - 0.16) * 0.5, -D * 0.5 + 0.034);
    steelParts.push(backWall);

    // Tall Pro Backsplash Guard & Warming Shelf
    const backsplash = makeChamferedBoxGeo(W, 0.16, 0.055, 0.008, 1);
    backsplash.translate(0, H + 0.075, -D * 0.5 + 0.032);
    steelParts.push(backsplash);

    // Angled Front Control Fascia & Cooktop Surround
    const fascia = makeChamferedBoxGeo(W, 0.145, 0.095, 0.010, 1);
    fascia.translate(0, H - 0.095, D * 0.5 - 0.045);
    steelParts.push(fascia);

    // Recessed Matte-Black Cooktop Basin
    const basin = makeChamferedBoxGeo(W - 0.04, 0.032, D - 0.14, 0.006, 1);
    basin.translate(0, H - 0.016, -0.02);
    castIronParts.push(basin);

    // 3. Cobalt Speckled Porcelain-Enamel Oven Cavity Interior Liners
    const cavFloor = makeChamferedBoxGeo(cavW, 0.018, cavFrontZ - cavBackZ, 0.003, 1);
    cavFloor.translate(0, cavBot, (cavBackZ + cavFrontZ) * 0.5);
    enamelParts.push(cavFloor);

    const cavCeiling = makeChamferedBoxGeo(cavW, 0.018, cavFrontZ - cavBackZ, 0.003, 1);
    cavCeiling.translate(0, cavTop, (cavBackZ + cavFrontZ) * 0.5);
    enamelParts.push(cavCeiling);

    const cavBack = makeChamferedBoxGeo(cavW, cavH, 0.018, 0.003, 1);
    cavBack.translate(0, cavBot + cavH * 0.5, cavBackZ);
    enamelParts.push(cavBack);

    const cavLeft = makeChamferedBoxGeo(0.016, cavH, cavFrontZ - cavBackZ, 0.003, 1);
    cavLeft.translate(-cavW * 0.5 + 0.008, cavBot + cavH * 0.5, (cavBackZ + cavFrontZ) * 0.5);
    enamelParts.push(cavLeft);

    if (!cutawayWall) {
      const cavRight = makeChamferedBoxGeo(0.016, cavH, cavFrontZ - cavBackZ, 0.003, 1);
      cavRight.translate(cavW * 0.5 - 0.008, cavBot + cavH * 0.5, (cavBackZ + cavFrontZ) * 0.5);
      enamelParts.push(cavRight);
    }

    // 4. Glowing Lower Bake & Upper Broil Heating Coils
    for (const cy of [cavBot + 0.024, cavTop - 0.024]) {
      for (const cx of [-0.18, 0, 0.18]) {
        const tube = new THREE.CylinderGeometry(0.007, 0.007, 0.44, 8);
        tube.rotateX(Math.PI / 2);
        tube.translate(cx, cy, (cavBackZ + cavFrontZ) * 0.5);
        coilParts.push(tube);
      }
      const cross = new THREE.CylinderGeometry(0.007, 0.007, 0.38, 8);
      cross.rotateZ(Math.PI / 2);
      cross.translate(0, cy, cavFrontZ - 0.08);
      coilParts.push(cross);
    }

    // 5. Four Brass-Crown Pro Gas Burners, Cast-Iron Spider Grates & Optional Blue Flame Rings
    const burnerCoords: Array<[number, number]> = [
      [-0.19, -0.15], [0.19, -0.15],
      [-0.19, 0.10], [0.19, 0.10],
    ];
    for (const [bx, bz] of burnerCoords) {
      const baseCrown = new THREE.CylinderGeometry(0.048, 0.056, 0.024, 16);
      baseCrown.translate(bx, H + 0.008, bz);
      brassParts.push(baseCrown);

      const cap = new THREE.CylinderGeometry(0.052, 0.052, 0.008, 16);
      cap.translate(bx, H + 0.022, bz);
      castIronParts.push(cap);

      // Cast-Iron Spider Grate Frame & Diagonal Fingers
      const gRim = makeChamferedBoxGeo(0.32, 0.016, 0.23, 0.004, 1);
      gRim.translate(bx, H + 0.032, bz);
      // Use spider bars instead of solid block so brass burners shine through!
      for (const fz of [-0.105, 0.105]) {
        const barX = makeChamferedBoxGeo(0.31, 0.014, 0.016, 0.003, 1);
        barX.translate(bx, H + 0.034, bz + fz);
        castIronParts.push(barX);
      }
      for (const fx of [-0.145, 0.145]) {
        const barZ = makeChamferedBoxGeo(0.016, 0.014, 0.22, 0.003, 1);
        barZ.translate(bx + fx, H + 0.034, bz);
        castIronParts.push(barZ);
      }
      for (let d = 0; d < 4; d++) {
        const da = d * (Math.PI * 0.5) + Math.PI * 0.25;
        const finger = makeChamferedBoxGeo(0.014, 0.012, 0.13, 0.003, 1);
        finger.rotateY(da);
        finger.translate(bx + Math.sin(da) * 0.07, H + 0.034, bz + Math.cos(da) * 0.07);
        castIronParts.push(finger);
      }
      gRim.dispose();

      if (burnerFlame) {
        const flameRing = new THREE.TorusGeometry(0.054, 0.008, 6, 18);
        flameRing.rotateX(Math.PI / 2);
        flameRing.translate(bx, H + 0.018, bz);
        flameParts.push(flameRing);
      }
    }

    // 6. Six Knurled Control Knobs with Champagne Brass Bezels + Digital Oven Clock Display
    const knobXs = [-0.30, -0.21, -0.12, 0.12, 0.21, 0.30];
    for (const kx of knobXs) {
      const bezel = new THREE.CylinderGeometry(0.026, 0.029, 0.012, 16);
      bezel.rotateX(Math.PI / 2);
      bezel.translate(kx, H - 0.095, D * 0.5 + 0.006);
      brassParts.push(bezel);

      const knob = new THREE.CylinderGeometry(0.022, 0.024, 0.032, 16);
      knob.rotateX(Math.PI / 2);
      knob.translate(kx, H - 0.095, D * 0.5 + 0.024);
      chromeParts.push(knob);
    }
    const dispBezel = makeChamferedBoxGeo(0.155, 0.064, 0.016, 0.004, 1);
    dispBezel.translate(0, H - 0.095, D * 0.5 + 0.005);
    castIronParts.push(dispBezel);
    const dispScreenGeo = new THREE.PlaneGeometry(0.140, 0.052);
    dispScreenGeo.translate(0, H - 0.095, D * 0.5 + 0.014);

    // 7. Rear Convection Fan Blades (rotating mesh!)
    const fanBladeParts: THREE.BufferGeometry[] = [];
    const fanHub = new THREE.CylinderGeometry(0.028, 0.028, 0.018, 12);
    fanHub.rotateX(Math.PI / 2);
    fanBladeParts.push(fanHub);
    for (let b = 0; b < 6; b++) {
      const ba = (b / 6) * Math.PI * 2;
      const blade = makeChamferedBoxGeo(0.026, 0.085, 0.005, 0.001, 1);
      blade.rotateY(0.38);
      blade.rotateZ(ba);
      blade.translate(Math.sin(-ba) * 0.05, Math.cos(ba) * 0.05, 0);
      fanBladeParts.push(blade);
    }
    const fanGeo = mergeStaticGeometries(fanBladeParts);

    // 8. Dual Chrome Wire Racks (Upper Static + Lower Sliding Rack!)
    const makeWireRack = (): THREE.BufferGeometry => {
      const rParts: THREE.BufferGeometry[] = [];
      const rw = cavW - 0.036;
      const rd = 0.44;
      for (const rz of [-rd * 0.5, rd * 0.5]) {
        const bar = new THREE.CylinderGeometry(0.0045, 0.0045, rw, 6);
        bar.rotateZ(Math.PI / 2);
        bar.translate(0, 0, rz);
        rParts.push(bar);
      }
      for (let i = 0; i < 9; i++) {
        const rx = -rw * 0.5 + (i / 8) * rw;
        const wire = new THREE.CylinderGeometry(0.0032, 0.0032, rd, 6);
        wire.rotateX(Math.PI / 2);
        wire.translate(rx, 0, 0);
        rParts.push(wire);
      }
      return mergeStaticGeometries(rParts);
    };
    const lowerRackGeo = makeWireRack();
    const upperRackGeo = makeWireRack();

    // 9. Hinged Oven Door with True Glass Window Frame & Pro Stainless Handle
    // Door pivots around bottom hinge at (0, cavBot - 0.015, D * 0.5)
    const doorH = cavH + 0.055;
    const doorW = W - 0.016;
    const doorParts: THREE.BufferGeometry[] = [];
    const doorBrassParts: THREE.BufferGeometry[] = [];
    const frameW = 0.095;
    // Left & Right Door Stiles
    for (const sgn of [-1, 1]) {
      const stile = makeChamferedBoxGeo(frameW, doorH, 0.044, 0.007, 1);
      stile.translate(sgn * (doorW * 0.5 - frameW * 0.5), doorH * 0.5, 0.022);
      doorParts.push(stile);
    }
    // Top & Bottom Door Rails
    const topRail = makeChamferedBoxGeo(doorW - frameW * 2 + 0.01, 0.11, 0.044, 0.007, 1);
    topRail.translate(0, doorH - 0.055, 0.022);
    doorParts.push(topRail);

    const botRail = makeChamferedBoxGeo(doorW - frameW * 2 + 0.01, 0.095, 0.044, 0.007, 1);
    botRail.translate(0, 0.0475, 0.022);
    doorParts.push(botRail);

    // Wide Tubular Pro Handle + Brass End Stand-offs
    const handleBar = new THREE.CylinderGeometry(0.014, 0.014, doorW - 0.12, 14);
    handleBar.rotateZ(Math.PI / 2);
    handleBar.translate(0, doorH - 0.055, 0.095);
    doorParts.push(handleBar);
    for (const sgn of [-1, 1]) {
      const standOff = new THREE.CylinderGeometry(0.016, 0.018, 0.056, 12);
      standOff.rotateX(Math.PI / 2);
      standOff.translate(sgn * (doorW * 0.5 - 0.09), doorH - 0.055, 0.068);
      doorBrassParts.push(standOff);
    }
    const doorSteelGeo = mergeStaticGeometries(doorParts);
    const doorBrassGeo = mergeStaticGeometries(doorBrassParts);
    const doorGlassGeo = new THREE.BoxGeometry(doorW - frameW * 2 + 0.01, doorH - 0.20, 0.014);
    doorGlassGeo.translate(0, doorH * 0.5 - 0.005, 0.022);

    // 10. Holiday Feast Payloads: Roast Turkey Roaster + Pies & Sides
    const turkey = buildRoastTurkeyParts(0.92, foilTent);
    const pieSpread = buildHolidayDishesParts(1, 0.86);

    const steelGeo = mergeStaticGeometries(steelParts);
    const enamelGeo = mergeStaticGeometries(enamelParts);
    const castIronGeo = mergeStaticGeometries(castIronParts);
    const brassGeo = mergeStaticGeometries(brassParts);
    const coilGeo = mergeStaticGeometries(coilParts);
    const chromeGeo = mergeStaticGeometries(chromeParts);
    const flameGeo = flameParts.length > 0 ? mergeStaticGeometries(flameParts) : new THREE.BoxGeometry(0.003, 0.003, 0.003);

    // Materials
    const bodyColors = [0xd2d8e0, 0x1b3a72, 0x22262e];
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: bodyColors[bodyFinish] ?? 0xd2d8e0,
      metalness: bodyFinish === 0 ? 0.86 : bodyFinish === 1 ? 0.35 : 0.62,
      roughness: bodyFinish === 0 ? 0.24 : bodyFinish === 1 ? 0.16 : 0.36,
      clearcoat: bodyFinish === 1 ? 0.9 : 0.35,
    });
    const enamelMat = new THREE.MeshPhysicalMaterial({ color: 0x173264, roughness: 0.22, metalness: 0.16, clearcoat: 0.8 });
    const castIronMat = new THREE.MeshStandardMaterial({ color: 0x1b1f26, metalness: 0.72, roughness: 0.48 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd8a848, metalness: 0.88, roughness: 0.22 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.16 });
    const heatFactor = THREE.MathUtils.clamp((ovenTempF - 200) / 275, 0, 1);
    const coilMat = new THREE.MeshStandardMaterial({
      color: 0x44221a,
      emissive: new THREE.Color(0xff4210),
      emissiveIntensity: 0.45 + heatFactor * 2.4,
      roughness: 0.35,
    });
    const flameMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: burnerFlame ? 2.6 : 0,
      transparent: true,
      opacity: burnerFlame ? 0.85 : 0,
    });
    const doorGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e2530,
      transparent: true,
      opacity: 0.34,
      roughness: 0.08,
      metalness: 0.1,
    });
    const dispMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: dispTex ?? null,
      emissive: 0xffaa55,
      emissiveMap: dispTex ?? null,
      emissiveIntensity: 0.7,
      roughness: 0.15,
    });

    // Feast food materials
    const roasterMat = new THREE.MeshPhysicalMaterial({ color: 0x1b2028, roughness: 0.24, clearcoat: 0.8 });
    const skinMat = new THREE.MeshPhysicalMaterial({ color: 0xa65319, roughness: 0.22, clearcoat: 0.75 });
    const frillMat = new THREE.MeshStandardMaterial({ color: 0xf8f6f0, roughness: 0.72 });
    const garnishWarmMat = new THREE.MeshStandardMaterial({ color: 0xf0ae24, roughness: 0.4 });
    const herbMat = new THREE.MeshStandardMaterial({ color: 0x3b6e32, roughness: 0.62 });
    const foilMat = new THREE.MeshStandardMaterial({ color: 0xd8dee6, metalness: 0.92, roughness: 0.24, side: THREE.DoubleSide, transparent: true, opacity: 0.72 });
    const ceramicMat = new THREE.MeshPhysicalMaterial({ color: 0xeee6d8, roughness: 0.18, clearcoat: 0.85 });
    const crustMat = new THREE.MeshStandardMaterial({ color: 0xc98a3c, roughness: 0.52 });
    const pumpkinMat = new THREE.MeshPhysicalMaterial({ color: 0xc95e1a, roughness: 0.26, clearcoat: 0.55 });
    const savoryMat = new THREE.MeshStandardMaterial({ color: 0x9b5a24, roughness: 0.54 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfbf4dc, roughness: 0.38 });
    const boardMat = new THREE.MeshStandardMaterial({ color: 0x633c22, roughness: 0.56 });

    disposables.push(
      steelGeo, enamelGeo, castIronGeo, brassGeo, coilGeo, chromeGeo, flameGeo, dispScreenGeo,
      fanGeo, lowerRackGeo, upperRackGeo, doorSteelGeo, doorBrassGeo, doorGlassGeo,
      turkey.panGeo, turkey.brassGeo, turkey.turkeySkinGeo, turkey.frillGeo, turkey.garnishWarmGeo, turkey.garnishHerbGeo,
      pieSpread.ceramicGeo, pieSpread.castIronGeo, pieSpread.crustGeo, pieSpread.fillingPumpkinGeo, pieSpread.fillingSavoryGeo, pieSpread.creamButterGeo, pieSpread.boardGeo,
      bodyMat, enamelMat, castIronMat, brassMat, chromeMat, coilMat, flameMat, doorGlassMat, dispMat,
      roasterMat, skinMat, frillMat, garnishWarmMat, herbMat, foilMat, ceramicMat, crustMat, pumpkinMat, savoryMat, creamMat, boardMat,
    );
    if (turkey.foilTentGeo) disposables.push(turkey.foilTentGeo);

    const root = new THREE.Group();
    root.name = 'heritage_oven_feast_v2_root';

    const chassisTier = new THREE.Group();
    chassisTier.name = 'oven_chassis_cooktop';
    const sm = new THREE.Mesh(steelGeo, bodyMat);
    const em = new THREE.Mesh(enamelGeo, enamelMat);
    const cm = new THREE.Mesh(castIronGeo, castIronMat);
    sm.castShadow = true;
    sm.receiveShadow = true;
    em.receiveShadow = true;
    cm.castShadow = true;
    chassisTier.add(
      sm, em, cm,
      new THREE.Mesh(brassGeo, brassMat),
      new THREE.Mesh(coilGeo, coilMat),
      new THREE.Mesh(chromeGeo, chromeMat),
      new THREE.Mesh(flameGeo, flameMat),
      new THREE.Mesh(dispScreenGeo, dispMat),
    );

    const fanSpin = new THREE.Group();
    fanSpin.name = 'oven_convection_fan_spin';
    fanSpin.position.set(0, cavBot + cavH * 0.52, cavBackZ + 0.026);
    fanSpin.add(new THREE.Mesh(fanGeo, chromeMat));
    chassisTier.add(fanSpin);

    // Build Turkey Group & Pie Trio Group
    const turkeyGroup = new THREE.Group();
    turkeyGroup.name = 'oven_roast_turkey_payload';
    const tm = new THREE.Mesh(turkey.turkeySkinGeo, skinMat);
    tm.castShadow = true;
    turkeyGroup.add(
      new THREE.Mesh(turkey.panGeo, roasterMat),
      new THREE.Mesh(turkey.brassGeo, brassMat),
      tm,
      new THREE.Mesh(turkey.frillGeo, frillMat),
      new THREE.Mesh(turkey.garnishWarmGeo, garnishWarmMat),
      new THREE.Mesh(turkey.garnishHerbGeo, herbMat),
    );
    if (turkey.foilTentGeo) {
      turkeyGroup.add(new THREE.Mesh(turkey.foilTentGeo, foilMat));
    }

    const piesGroup = new THREE.Group();
    piesGroup.name = 'oven_pies_payload';
    piesGroup.add(
      new THREE.Mesh(pieSpread.boardGeo, boardMat),
      new THREE.Mesh(pieSpread.ceramicGeo, ceramicMat),
      new THREE.Mesh(pieSpread.castIronGeo, castIronMat),
      new THREE.Mesh(pieSpread.crustGeo, crustMat),
      new THREE.Mesh(pieSpread.fillingPumpkinGeo, pumpkinMat),
      new THREE.Mesh(pieSpread.fillingSavoryGeo, savoryMat),
      new THREE.Mesh(pieSpread.creamButterGeo, creamMat),
    );

    // Lower Sliding Rack + Upper Rack
    const doorFrac = doorOpenPct / 100;
    const rackSlideZ = doorFrac > 0.35 ? (doorFrac - 0.35) * 0.34 : 0;

    const lowerRackGroup = new THREE.Group();
    lowerRackGroup.name = 'oven_lower_rack';
    lowerRackGroup.position.set(0, cavBot + 0.085, (cavBackZ + cavFrontZ) * 0.5 + rackSlideZ);
    lowerRackGroup.add(new THREE.Mesh(lowerRackGeo, chromeMat));

    const upperRackGroup = new THREE.Group();
    upperRackGroup.name = 'oven_upper_rack';
    upperRackGroup.position.set(0, cavBot + 0.35, (cavBackZ + cavFrontZ) * 0.5);
    upperRackGroup.add(new THREE.Mesh(upperRackGeo, chromeMat));

    // Place feast payloads according to stage
    if (feastStage === 0) {
      // Roast Turkey inside lower sliding rack, Pies cooling atop rear grates
      turkeyGroup.position.set(0, 0.005, 0);
      lowerRackGroup.add(turkeyGroup);
      piesGroup.position.set(0, H + 0.042, -0.06);
      chassisTier.add(piesGroup);
    } else if (feastStage === 1) {
      // Pies baking inside cavity, Roast Turkey resting on cooktop grates
      piesGroup.position.set(0, 0.005, 0);
      piesGroup.scale.setScalar(0.92);
      lowerRackGroup.add(piesGroup);
      turkeyGroup.position.set(0, H + 0.042, -0.04);
      chassisTier.add(turkeyGroup);
    } else {
      // Full Feast resting on cooktop grates!
      turkeyGroup.position.set(-0.14, H + 0.042, -0.02);
      turkeyGroup.scale.setScalar(0.82);
      piesGroup.position.set(0.20, H + 0.042, -0.04);
      piesGroup.scale.setScalar(0.58);
      piesGroup.rotation.y = Math.PI / 2;
      chassisTier.add(turkeyGroup, piesGroup);
    }

    // Hinged Oven Door Pivot
    const doorPivot = new THREE.Group();
    doorPivot.name = 'oven_hinged_door_pivot';
    doorPivot.position.set(0, cavBot - 0.015, D * 0.5);
    doorPivot.rotation.x = THREE.MathUtils.degToRad(doorOpenPct * 0.84);
    const dMesh = new THREE.Mesh(doorSteelGeo, bodyMat);
    dMesh.castShadow = true;
    doorPivot.add(
      dMesh,
      new THREE.Mesh(doorBrassGeo, brassMat),
      new THREE.Mesh(doorGlassGeo, doorGlassMat),
    );

    root.add(chassisTier, lowerRackGroup, upperRackGroup, doorPivot);

    const baseLowerZ = lowerRackGroup.position.z;
    const baseDoorZ = doorPivot.position.z;

    return {
      root,
      needsContinuousLoop: fanSpeed > 0 || burnerFlame,
      update(_dt, elapsed, explodeM) {
        lowerRackGroup.position.z = baseLowerZ + explodeM * 0.85;
        upperRackGroup.position.y = cavBot + 0.35 + explodeM * 0.45;
        doorPivot.position.z = baseDoorZ + explodeM * 1.15;
        if (fanSpeed > 0) {
          fanSpin.rotation.z = -elapsed * 5.2 * fanSpeed;
        }
        if (burnerFlame) {
          flameMat.emissiveIntensity = 2.2 + Math.sin(elapsed * 18.0) * 0.45;
        }
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const openDeg = (recipe.geometryParams.doorOpenPct ?? 68) * 0.84;
    return `
  const rangeBody = new THREE.Mesh(new THREE.BoxGeometry(0.762, 0.914, 0.68), primaryMat);
  rangeBody.position.y = 0.457;
  root.add(rangeBody);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.58, 0.044), secondaryMat);
  door.position.set(0, 0.44, 0.36);
  door.rotation.x = ${THREE.MathUtils.degToRad(openDeg).toFixed(3)};
  root.add(door);
  const roaster = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.09, 18), accentMat);
  roaster.position.set(0, 0.96, 0);
  root.add(roaster);`;
  },
};
