import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import {
  buildGuardiansAndLanternParts,
  buildShimenawaAndSuzuParts,
  buildToriiLintelSweepGeo,
} from './toriiSacredGuardians';
import { hash01 } from '../utils/hash';
import { makeCustomRecipe } from './recipeHelper';
import { VrmAnchor } from '../types/recipe';

const SHINGAKU_KANJI = ['稲荷', '大明神', '八幡', '厳島', '天神'];

function createShingakuCalligraphyTexture(
  styleIdx: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Deep lacquer background + gilded border fillet
  ctx.fillStyle = '#0c0d12';
  ctx.fillRect(0, 0, 256, 384);
  ctx.strokeStyle = '#e0b34c';
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, 228, 356);
  ctx.strokeStyle = '#8b691c';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, 200, 328);

  // Vertical gilded kanji calligraphy
  const chars = (SHINGAKU_KANJI[styleIdx % SHINGAKU_KANJI.length] || '稲荷').split('');
  ctx.fillStyle = '#f6d275';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = chars.length >= 3 ? 76 : 98;
  ctx.font = `900 ${fontSize}px serif`;
  const stepY = 270 / Math.max(1, chars.length);
  chars.forEach((ch, idx) => {
    const cy = 72 + (idx + 0.5) * stepY;
    ctx.fillText(ch, 128, cy);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

/**
 * MAIN OBJECT: Parametric Shinto Torii & Senbon-Torii Shrine Precinct
 * Upgraded from TORIICAD v6.5 to Meraki Genesis Forge three@0.187.0 CAD specification.
 * Supports 5 authentic lineages (Myōjin, Shinmei, Inari Daiwa, Ryōbu 4-Leg Water Gate, Miwa Triple-Arch),
 * Uchikorobi inward-tilted Hashira pillars, Sorimashi upward-swept Kasagi/Shimaki lintels,
 * Kusabi mortise wedges, gilded Shingaku plaque, curved Senbon-Torii mountain colonnade (1..6 gates, <= 5.4m),
 * Twist-Free Bishop-frame Shimenawa + Brass Suzu bell, Inari Kitsune / Komainu guardians,
 * hollowed Ishi-Dōrō lanterns, seasonal snow/moss caps, and .VRM pilgrim walkthrough + bell-rope anchors!
 */
export const TORII_SHRINE_COMPLETE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'torii_shrine_v2',
  shortLabel: 'Shinto Torii Shrine',
  name: 'Parametric Shinto Torii, Senbon Colonnade, Kitsune & Suzu Bell',
  category: 'Architecture & Shrines',
  description:
    'Complete Shinto Torii & Senbon-Torii shrine precinct across 5 architectural lineages (Myōjin, Shinmei, Inari Daiwa, Ryōbu 4-Leg Water Gate, Miwa Triple), with Sorimashi curved lintels, Bishop-frame Shimenawa & swinging brass Suzu bell, Inari Kitsune / Komainu guardians, hollowed Ishi-Dōrō lanterns, and seasonal snow/moss.',
  sliders: [
    { key: 'toriiStyle', label: 'Lineage (0=Myōjin 1=Shinmei 2=Inari 3=Ryōbu 4=Miwa)', min: 0, max: 4, step: 1, unit: '' },
    { key: 'spanWidthM', label: 'Pillar Span (Hashira)', min: 1.5, max: 2.5, step: 0.05, unit: 'm' },
    { key: 'pillarHeightM', label: 'Pillar Height', min: 1.9, max: 2.8, step: 0.05, unit: 'm' },
    { key: 'soriCurveM', label: 'Sorimashi Roof Curve', min: 0.0, max: 0.28, step: 0.01, unit: 'm' },
    { key: 'gateCount', label: 'Senbon-Torii Gates', min: 1, max: 6, step: 1, unit: '' },
    { key: 'guardianType', label: 'Guardians (0=Kitsune 1=Komainu 2=None)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'groundStyle', label: 'Ground (0=Flagstone 1=Water Lagoon)', min: 0, max: 1, step: 1, unit: '' },
    { key: 'seasonMode', label: 'Season (0=Clear 1=Winter Snow 2=Moss)', min: 0, max: 2, step: 1, unit: '' },
  ],
  presets: [
    {
      id: 'torii_myojin_shrine',
      label: 'Myōjin Vermilion Shrine',
      recipe: makeCustomRecipe({
        customAssetId: 'torii_shrine_v2',
        presetId: 'torii_myojin_shrine',
        name: 'Myōjin Vermilion Torii, Kitsune & Suzu Sanctuary',
        seed: 9121,
        geometryParams: {
          toriiStyle: 2,
          spanWidthM: 2.05,
          pillarHeightM: 2.45,
          soriCurveM: 0.19,
          gateCount: 1,
          guardianType: 0,
          groundStyle: 0,
          seasonMode: 0,
        },
        baseColor: '#d12c1f',
        accentColor: '#17181d',
        roughness: 0.34,
        metalness: 0.08,
        clearcoat: 0.65,
        colliderStrategy: 'convex_hull',
        massKg: 2800,
        foleyProfile: 'hollow_wood',
      }),
    },
    {
      id: 'torii_senbon_colonnade',
      label: 'Senbon-Torii Colonnade',
      recipe: makeCustomRecipe({
        customAssetId: 'torii_shrine_v2',
        presetId: 'torii_senbon_colonnade',
        name: 'Fushimi Senbon-Torii Curved Mountain Tunnel',
        seed: 9122,
        geometryParams: {
          toriiStyle: 2,
          spanWidthM: 1.75,
          pillarHeightM: 2.25,
          soriCurveM: 0.16,
          gateCount: 5,
          guardianType: 0,
          groundStyle: 0,
          seasonMode: 2,
        },
        baseColor: '#da3322',
        accentColor: '#18191e',
        roughness: 0.36,
        metalness: 0.08,
        clearcoat: 0.6,
        colliderStrategy: 'convex_hull',
        massKg: 6200,
        foleyProfile: 'hollow_wood',
      }),
    },
    {
      id: 'torii_ryobu_lagoon',
      label: 'Ryōbu Tidal Water Gate',
      recipe: makeCustomRecipe({
        customAssetId: 'torii_shrine_v2',
        presetId: 'torii_ryobu_lagoon',
        name: 'Itsukushima 4-Leg Ryōbu Floating Water Torii',
        seed: 9123,
        geometryParams: {
          toriiStyle: 3,
          spanWidthM: 2.15,
          pillarHeightM: 2.55,
          soriCurveM: 0.22,
          gateCount: 1,
          guardianType: 1,
          groundStyle: 1,
          seasonMode: 1,
        },
        baseColor: '#c7261b',
        accentColor: '#16181f',
        roughness: 0.32,
        metalness: 0.1,
        clearcoat: 0.72,
        colliderStrategy: 'convex_hull',
        massKg: 4400,
        foleyProfile: 'hollow_wood',
      }),
    },
    {
      id: 'torii_miwa_astral',
      label: 'Miwa Astral Obsidian',
      recipe: makeCustomRecipe({
        customAssetId: 'torii_shrine_v2',
        presetId: 'torii_miwa_astral',
        name: 'Miwa Triple-Arch Obsidian & Gold Shrine Gate',
        seed: 9124,
        geometryParams: {
          toriiStyle: 4,
          spanWidthM: 1.65,
          pillarHeightM: 2.35,
          soriCurveM: 0.18,
          gateCount: 1,
          guardianType: 0,
          groundStyle: 0,
          seasonMode: 0,
        },
        baseColor: '#1d2028',
        accentColor: '#d8a63c',
        roughness: 0.26,
        metalness: 0.42,
        clearcoat: 0.85,
        colliderStrategy: 'convex_hull',
        massKg: 3900,
        foleyProfile: 'stone_crunch',
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const style = THREE.MathUtils.clamp(Math.round(gp.toriiStyle ?? 2), 0, 4);
    const spanW = THREE.MathUtils.clamp(gp.spanWidthM ?? 2.05, 1.45, 2.55);
    const pillarH = THREE.MathUtils.clamp(gp.pillarHeightM ?? 2.45, 1.85, 2.85);
    const soriM = style === 1 ? 0 : THREE.MathUtils.clamp(gp.soriCurveM ?? 0.19, 0, 0.28);
    const gateCount = style === 4 ? 1 : THREE.MathUtils.clamp(Math.round(gp.gateCount ?? 1), 1, 6);
    const guardianType = THREE.MathUtils.clamp(Math.round(gp.guardianType ?? 0), 0, 2);
    const groundStyle = Math.round(gp.groundStyle ?? 0);
    const seasonMode = Math.round(gp.seasonMode ?? 0);

    const disposables: Array<{ dispose: () => void }> = [];
    const shingakuTex = createShingakuCalligraphyTexture(style, disposables);

    const vermilionParts: THREE.BufferGeometry[] = [];
    const darkCapParts: THREE.BufferGeometry[] = [];
    const stoneParts: THREE.BufferGeometry[] = [];
    const brassParts: THREE.BufferGeometry[] = [];
    const seasonalCapParts: THREE.BufferGeometry[] = [];
    const waterParts: THREE.BufferGeometry[] = [];

    const pillarR = THREE.MathUtils.clamp(spanW * 0.068, 0.10, 0.165);
    const tiltRad = style === 1 ? 0 : THREE.MathUtils.degToRad(1.9); // Traditional Uchikorobi inward batter
    const overhangM = style === 4 ? 0.36 : 0.48;
    const nukiY = pillarH * 0.77;
    const gateSpacingZ = 0.62;
    const totalDepthZ = (gateCount - 1) * gateSpacingZ;
    const frontGateZ = totalDepthZ * 0.38;

    // 1. Precinct Ground Foundation: Stepped Sando Flagstone Path OR Reflective Tidal Lagoon Basin
    const sandoWidth = style === 4 ? spanW * 2.25 : spanW + 1.45;
    const precinctDepth = Math.max(2.3, totalDepthZ + 1.95);
    if (groundStyle === 1) {
      // Rim-curbed tidal lagoon basin
      const basinFloor = makeChamferedBoxGeo(sandoWidth + 0.3, 0.05, precinctDepth, 0.012, 1);
      basinFloor.translate(0, 0.025, 0);
      stoneParts.push(basinFloor);

      for (const sx of [-1, 1]) {
        const curbX = makeChamferedBoxGeo(0.11, 0.11, precinctDepth, 0.015, 1);
        curbX.translate(sx * ((sandoWidth + 0.19) * 0.5), 0.055, 0);
        stoneParts.push(curbX);
      }
      for (const sz of [-1, 1]) {
        const curbZ = makeChamferedBoxGeo(sandoWidth + 0.3, 0.11, 0.11, 0.015, 1);
        curbZ.translate(0, 0.055, sz * ((precinctDepth - 0.11) * 0.5));
        stoneParts.push(curbZ);
      }

      const waterSheet = new THREE.BoxGeometry(sandoWidth + 0.08, 0.036, precinctDepth - 0.18);
      waterSheet.translate(0, 0.068, 0);
      waterParts.push(waterSheet);

      // Stepping stones across tidal basin
      const stonesCount = Math.max(3, gateCount + 2);
      for (let s = 0; s < stonesCount; s++) {
        const sz = frontGateZ + 0.55 - s * 0.48;
        if (Math.abs(sz) < precinctDepth * 0.44) {
          const pad = new THREE.CylinderGeometry(0.24, 0.27, 0.095, 8);
          pad.translate(Math.sin(s * 0.7) * 0.08, 0.048, sz);
          stoneParts.push(pad);
        }
      }
    } else {
      // Sando ashlar flagstone walkway + gravel apron
      const apron = makeChamferedBoxGeo(sandoWidth + 0.24, 0.05, precinctDepth, 0.014, 1);
      apron.translate(0, 0.025, 0);
      stoneParts.push(apron);

      const tileRows = Math.max(4, Math.round(precinctDepth / 0.44));
      for (let r = 0; r < tileRows; r++) {
        const frac = r / Math.max(1, tileRows - 1);
        const tz = (0.5 - frac) * (precinctDepth - 0.42);
        const curveX = gateCount > 1 ? Math.sin(frac * 0.85) * 0.22 : 0;
        const stepLift = gateCount > 1 ? frac * (gateCount - 1) * 0.045 : 0;
        const flag = makeChamferedBoxGeo(spanW * 0.76, 0.045 + stepLift, 0.38, 0.008, 1);
        flag.translate(curveX, 0.05 + (0.045 + stepLift) * 0.5, tz);
        stoneParts.push(flag);
      }
    }

    // 2. Pre-build shared lintel geometries for crisp performance across Senbon-Torii colonnade
    const kasagiLen = spanW + overhangM * 2;
    const kasagiH = pillarR * 1.18;
    const kasagiD = pillarR * 1.48;
    const kasagiTemplate = buildToriiLintelSweepGeo(
      kasagiLen,
      kasagiH,
      kasagiD,
      soriM,
      style === 1 ? 'round' : 'pentagon',
      style === 1 ? 0 : 0.26,
    );

    const hasShimaki = style !== 1;
    const shimakiLen = spanW + overhangM * 1.72;
    const shimakiH = pillarR * 0.78;
    const shimakiTemplate = hasShimaki
      ? buildToriiLintelSweepGeo(shimakiLen, shimakiH, pillarR * 1.18, soriM * 0.9, 'rect', 0.16)
      : null;

    // 3. Build Gate(s) along curved stepped Senbon path
    const addSingleGate = (gateIdx: number, gx: number, gy: number, gz: number, yaw: number) => {
      const xform = (geo: THREE.BufferGeometry) => {
        if (Math.abs(yaw) > 1e-5) geo.rotateY(yaw);
        geo.translate(gx, gy, gz);
        return geo;
      };

      const topSpanHalf = spanW * 0.5 - Math.sin(tiltRad) * pillarH;
      const baseHalf = spanW * 0.5;

      // Two primary Hashira columns + Kamebara base stones + Nemaki sleeves + Brass Kanagu rings
      for (const sgn of [-1, 1]) {
        const bx = sgn * baseHalf;

        // Kamebara tortoise-belly stone pedestal
        const kamebara = new THREE.CylinderGeometry(pillarR * 1.34, pillarR * 1.54, 0.14, 14);
        kamebara.translate(bx, 0.07, 0);
        stoneParts.push(xform(kamebara));

        // Nemaki dark protective lower sleeve (Inari / Myōjin / Ryōbu / Miwa)
        if (style !== 1) {
          const nemakiH = pillarH * 0.24;
          const nemaki = new THREE.CylinderGeometry(pillarR * 1.07, pillarR * 1.10, nemakiH, 16);
          nemaki.rotateZ(sgn * tiltRad);
          nemaki.translate(bx - sgn * Math.sin(tiltRad) * (nemakiH * 0.5), 0.13 + nemakiH * 0.5, 0);
          darkCapParts.push(xform(nemaki));

          const collar = new THREE.CylinderGeometry(pillarR * 1.11, pillarR * 1.11, 0.032, 16);
          collar.rotateZ(sgn * tiltRad);
          collar.translate(bx - sgn * Math.sin(tiltRad) * nemakiH, 0.13 + nemakiH, 0);
          brassParts.push(xform(collar));
        }

        // Hashira main column
        const col = new THREE.CylinderGeometry(pillarR * 0.93, pillarR, pillarH, 18);
        col.rotateZ(sgn * tiltRad);
        col.translate(bx - sgn * Math.sin(tiltRad) * (pillarH * 0.5), 0.12 + pillarH * 0.5, 0);
        vermilionParts.push(xform(col));

        // Daiwa upper capital ring (Inari / Ryōbu / Miwa)
        if (style >= 2) {
          const daiwa = new THREE.CylinderGeometry(pillarR * 1.18, pillarR * 1.18, 0.075, 16);
          daiwa.translate(sgn * topSpanHalf, 0.11 + pillarH - 0.03, 0);
          darkCapParts.push(xform(daiwa));
        }

        // Ryōbu 4-Legged Chigo-bashira outrigger outrigger posts & Nuki cross-ties (Itsukushima water gate!)
        if (style === 3) {
          const chigoH = pillarH * 0.44;
          const chigoZ = 0.36;
          for (const zs of [-1, 1]) {
            const subBase = new THREE.CylinderGeometry(pillarR * 0.85, pillarR * 0.98, 0.11, 10);
            subBase.translate(bx, 0.055, zs * chigoZ);
            stoneParts.push(xform(subBase));

            const chigo = new THREE.CylinderGeometry(pillarR * 0.58, pillarR * 0.64, chigoH, 12);
            chigo.translate(bx, 0.10 + chigoH * 0.5, zs * chigoZ);
            vermilionParts.push(xform(chigo));

            const cap = new THREE.ConeGeometry(pillarR * 0.72, 0.08, 8);
            cap.translate(bx, 0.10 + chigoH + 0.04, zs * chigoZ);
            darkCapParts.push(xform(cap));
          }
          // Outrigger longitudinal tie-beams piercing main Hashira
          for (const ty of [0.36, 0.10 + chigoH * 0.76]) {
            const tie = makeChamferedBoxGeo(pillarR * 0.7, 0.075, chigoZ * 2 + 0.24, 0.01, 1);
            tie.translate(bx, ty, 0);
            vermilionParts.push(xform(tie));
          }
        }
      }

      // Penetrating Nuki tie-beam + 4 Kusabi mortise wedges
      const nukiTotalW = style === 1 ? spanW + pillarR * 1.4 : spanW + overhangM * 1.25;
      const nukiH = pillarR * 0.92;
      const nukiD = pillarR * 0.62;
      const nuki = makeChamferedBoxGeo(nukiTotalW, nukiH, nukiD, 0.012, 1);
      nuki.translate(0, 0.12 + nukiY, 0);
      vermilionParts.push(xform(nuki));

      if (style !== 1) {
        for (const sgn of [-1, 1]) {
          const px = sgn * (baseHalf - Math.sin(tiltRad) * nukiY);
          for (const innerOut of [-1, 1]) {
            const wedge = makeChamferedBoxGeo(0.036, nukiH * 1.32, nukiD * 1.22, 0.005, 1);
            wedge.rotateZ(sgn * innerOut * 0.12);
            wedge.translate(px + innerOut * (pillarR * 0.98), 0.12 + nukiY + 0.01, 0);
            darkCapParts.push(xform(wedge));
          }
        }
      }

      // Shimaki sub-lintel + Kasagi top curved watershed lintel
      const shimakiBaseY = 0.12 + pillarH + shimakiH * 0.35;
      if (shimakiTemplate) {
        const shGeo = shimakiTemplate.clone();
        shGeo.translate(0, shimakiBaseY, 0);
        vermilionParts.push(xform(shGeo));
      }

      const kasagiY = shimakiTemplate
        ? shimakiBaseY + shimakiH * 0.5 + kasagiH * 0.46
        : 0.12 + pillarH + kasagiH * 0.45;
      const kaGeo = kasagiTemplate.clone();
      kaGeo.translate(0, kasagiY, 0);
      if (style === 1) {
        vermilionParts.push(xform(kaGeo));
      } else {
        darkCapParts.push(xform(kaGeo));
      }

      // Brass Hana-kakushi end-plate caps on Kasagi tips
      for (const sgn of [-1, 1]) {
        const tipX = sgn * (kasagiLen * 0.5 + kasagiH * 0.2);
        const tipY = kasagiY + soriM;
        const brassTip = makeChamferedBoxGeo(0.026, kasagiH * 0.94, kasagiD * 0.96, 0.004, 1);
        brassTip.rotateZ(sgn * 0.16);
        brassTip.translate(tipX, tipY, 0);
        brassParts.push(xform(brassTip));
      }

      // Gakuzuka central king-post strut between Nuki and Shimaki/Kasagi
      if (style !== 1) {
        const strutBottom = 0.12 + nukiY + nukiH * 0.5;
        const strutTop = shimakiBaseY;
        const strutH = Math.max(0.12, strutTop - strutBottom);
        const strut = makeChamferedBoxGeo(pillarR * 0.86, strutH, pillarR * 0.72, 0.01, 1);
        strut.translate(0, strutBottom + strutH * 0.5, 0);
        vermilionParts.push(xform(strut));
      }

      // Seasonal Winter Snow Crest OR Ancient Shrine Moss Cushions along Kasagi top ridge
      if (seasonMode === 1 || seasonMode === 2) {
        const capGeo = buildToriiLintelSweepGeo(
          kasagiLen * 0.98,
          kasagiH * 0.34,
          kasagiD * 0.88,
          soriM,
          'round',
          0.22,
        );
        capGeo.translate(0, kasagiY + kasagiH * 0.52, 0);
        seasonalCapParts.push(xform(capGeo));
      }

      // Miwa Torii (style === 4): Twin flanking subordinate Torii wings + wooden lattice脇扉 screen doors!
      if (style === 4 && gateIdx === 0) {
        const subScale = 0.68;
        const subSpan = spanW * 0.62;
        const wingCenterOffset = baseHalf + subSpan * 0.5;
        for (const ws of [-1, 1]) {
          const outerColX = ws * (baseHalf + subSpan);
          const subH = pillarH * subScale;

          const subStone = new THREE.CylinderGeometry(pillarR * 0.95, pillarR * 1.1, 0.12, 12);
          subStone.translate(outerColX, 0.06, 0);
          stoneParts.push(xform(subStone));

          const subCol = new THREE.CylinderGeometry(pillarR * 0.72, pillarR * 0.78, subH, 14);
          subCol.translate(outerColX, 0.11 + subH * 0.5, 0);
          vermilionParts.push(xform(subCol));

          const subNuki = makeChamferedBoxGeo(subSpan + 0.32, nukiH * 0.76, nukiD * 0.84, 0.008, 1);
          subNuki.translate(ws * wingCenterOffset, 0.11 + subH * 0.76, 0);
          vermilionParts.push(xform(subNuki));

          const subKasagi = buildToriiLintelSweepGeo(
            subSpan + 0.48,
            kasagiH * 0.76,
            kasagiD * 0.82,
            soriM * 0.6,
            'pentagon',
            0.2,
          );
          subKasagi.translate(ws * wingCenterOffset, 0.11 + subH + kasagiH * 0.38, 0);
          darkCapParts.push(xform(subKasagi));

          // Sacred lattice door grilles in side portals
          for (let bar = -2; bar <= 2; bar++) {
            const picket = new THREE.BoxGeometry(0.022, subH * 0.58, 0.022);
            picket.translate(ws * wingCenterOffset + bar * (subSpan * 0.14), 0.14 + subH * 0.32, 0);
            vermilionParts.push(xform(picket));
          }
        }
      }
    };

    for (let g = 0; g < gateCount; g++) {
      const frac = gateCount > 1 ? g / (gateCount - 1) : 0;
      const gz = frontGateZ - g * gateSpacingZ;
      const gx = gateCount > 1 ? Math.sin(frac * 0.85) * 0.22 : 0;
      const gy = gateCount > 1 ? g * 0.045 : 0;
      const yaw = gateCount > 1 ? -Math.cos(frac * 0.85) * 0.14 : 0;
      addSingleGate(g, gx, gy, gz, yaw);
    }

    kasagiTemplate.dispose();
    shimakiTemplate?.dispose();

    // 4. Gilded Framed Shingaku Calligraphy Plaque on Front Hero Gate
    let plaqueMesh: THREE.Mesh | null = null;
    if (style !== 1) {
      const pY = 0.12 + (nukiY + pillarH) * 0.5 + 0.04;
      const frame = makeChamferedBoxGeo(0.38, 0.52, 0.055, 0.012, 1);
      frame.rotateX(0.08);
      frame.translate(0, pY, frontGateZ + pillarR * 0.62);
      darkCapParts.push(frame);

      const goldRim = makeChamferedBoxGeo(0.33, 0.47, 0.06, 0.008, 1);
      goldRim.rotateX(0.08);
      goldRim.translate(0, pY, frontGateZ + pillarR * 0.63);
      brassParts.push(goldRim);

      const plaqueFaceGeo = new THREE.PlaneGeometry(0.28, 0.42);
      plaqueFaceGeo.rotateX(0.08);
      const plaqueFaceMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: shingakuTex ?? null,
        roughness: 0.28,
        metalness: 0.35,
      });
      disposables.push(plaqueFaceGeo, plaqueFaceMat);
      plaqueMesh = new THREE.Mesh(plaqueFaceGeo, plaqueFaceMat);
      plaqueMesh.position.set(0, pY, frontGateZ + pillarR * 0.665);
    }

    // 5. Materials
    const isAstral = recipe.presetId === 'torii_miwa_astral';
    const vermilionMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#d12c1f'),
      roughness: recipe.materialParams.roughness ?? 0.34,
      metalness: recipe.materialParams.metalness ?? 0.08,
      clearcoat: recipe.materialParams.clearcoat ?? 0.65,
      clearcoatRoughness: 0.18,
    });
    const darkCapMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#17181d'),
      roughness: 0.42,
      metalness: isAstral ? 0.82 : 0.18,
    });
    const stoneMat = new THREE.MeshStandardMaterial({
      color: isAstral ? 0x2c303c : 0x8b8f96,
      roughness: 0.84,
      metalness: 0.06,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xdca83e,
      metalness: 0.9,
      roughness: 0.22,
    });
    const strawMat = new THREE.MeshStandardMaterial({
      color: 0xcbb279,
      roughness: 0.88,
      metalness: 0.04,
    });
    const washiMat = new THREE.MeshStandardMaterial({
      color: 0xf9f7f0,
      roughness: 0.56,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const redCordMat = new THREE.MeshStandardMaterial({
      color: 0xc82b22,
      roughness: 0.66,
      metalness: 0.06,
    });
    const whiteCordMat = new THREE.MeshStandardMaterial({
      color: 0xf2efe6,
      roughness: 0.72,
      metalness: 0.04,
    });
    const seasonalMat = new THREE.MeshStandardMaterial({
      color: seasonMode === 1 ? 0xf5f8fc : 0x4d733e,
      roughness: seasonMode === 1 ? 0.65 : 0.92,
      metalness: 0.02,
    });
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x164e63,
      roughness: 0.08,
      metalness: 0.12,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.82,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xfff3d1,
      emissive: isAstral ? 0x38bdf8 : 0xffa733,
      emissiveIntensity: 2.0,
      roughness: 0.14,
    });

    // 6. Integrated Shimenawa Sacred Rope + Swinging Brass Suzu Bell on Front Gate Nuki
    const shimenawaSpan = spanW - pillarR * 1.2;
    const ropeMountY = 0.12 + nukiY - 0.06;
    const shimenawa = buildShimenawaAndSuzuParts({
      spanM: shimenawaSpan,
      ropeSagM: 0.13,
      ropeThickM: 0.082,
      shideCount: 4,
      includeSuzu: gateCount === 1,
      bellRadiusM: 0.105,
      pullRopeLenM: Math.max(0.55, ropeMountY - 1.15),
      seed: recipe.seed,
      washiMat,
      strawMat,
      brassMat,
      redCordMat,
      whiteCordMat,
    });

    // 7. Flanking Guardians (Kitsune / Komainu) & Hollowed Ishi-Dōrō Stone Lanterns
    const guardians =
      guardianType < 2
        ? buildGuardiansAndLanternParts({
            guardianMode: guardianType,
            lanternMode: isAstral ? 1 : 0,
            spacingX: spanW * 0.44 + 0.24,
            guardianZ: frontGateZ + 0.54,
            lanternZ: frontGateZ + 0.16,
            statueScale: 0.82,
          })
        : null;

    const ensure = (arr: THREE.BufferGeometry[]) =>
      arr.length > 0 ? mergeStaticGeometries(arr) : new THREE.BoxGeometry(0.004, 0.004, 0.004);

    const vermilionGeo = ensure(vermilionParts);
    const darkCapGeo = ensure(darkCapParts);
    const stoneGeo = ensure(stoneParts);
    const brassGeo = ensure(brassParts);
    const seasonalGeo = seasonalCapParts.length > 0 ? mergeStaticGeometries(seasonalCapParts) : null;
    const waterGeo = waterParts.length > 0 ? mergeStaticGeometries(waterParts) : null;

    disposables.push(
      vermilionGeo,
      darkCapGeo,
      stoneGeo,
      brassGeo,
      shimenawa.strawRopeGeo,
      shimenawa.brassCollarGeo,
      shimenawa.shideGeo,
      shimenawa.tasselGeo,
      shimenawa.suzuBrassGeo,
      shimenawa.suzuCordGeo,
      shimenawa.suzuWhiteCordGeo,
      vermilionMat,
      darkCapMat,
      stoneMat,
      brassMat,
      strawMat,
      washiMat,
      redCordMat,
      whiteCordMat,
      seasonalMat,
      waterMat,
      glowMat,
    );
    if (seasonalGeo) disposables.push(seasonalGeo);
    if (waterGeo) disposables.push(waterGeo);
    if (guardians) {
      disposables.push(
        guardians.pedestalStoneGeo,
        guardians.statueStoneGeo,
        guardians.bibRedGeo,
        guardians.brassAccentGeo,
        guardians.glowCoreGeo,
        guardians.lanternStoneGeo,
      );
    }

    const root = new THREE.Group();
    root.name = 'torii_shrine_v2_root';

    const baseTier = new THREE.Group();
    baseTier.name = 'torii_precinct_base';
    const mStone = new THREE.Mesh(stoneGeo, stoneMat);
    mStone.castShadow = true;
    mStone.receiveShadow = true;
    baseTier.add(mStone);
    if (waterGeo) {
      const mWater = new THREE.Mesh(waterGeo, waterMat);
      mWater.receiveShadow = true;
      baseTier.add(mWater);
    }

    const archTier = new THREE.Group();
    archTier.name = 'torii_arch_colonnade';
    const mVerm = new THREE.Mesh(vermilionGeo, vermilionMat);
    const mDark = new THREE.Mesh(darkCapGeo, darkCapMat);
    const mBrass = new THREE.Mesh(brassGeo, brassMat);
    mVerm.castShadow = true;
    mVerm.receiveShadow = true;
    mDark.castShadow = true;
    archTier.add(mVerm, mDark, mBrass);
    if (plaqueMesh) archTier.add(plaqueMesh);
    if (seasonalGeo) {
      const mSeason = new THREE.Mesh(seasonalGeo, seasonalMat);
      mSeason.castShadow = true;
      archTier.add(mSeason);
    }

    const shimenawaTier = new THREE.Group();
    shimenawaTier.name = 'torii_shimenawa_suzu_tier';
    shimenawaTier.position.set(0, ropeMountY, frontGateZ + pillarR * 0.45);
    const mRope = new THREE.Mesh(shimenawa.strawRopeGeo, strawMat);
    mRope.castShadow = true;
    shimenawaTier.add(mRope, new THREE.Mesh(shimenawa.brassCollarGeo, brassMat));
    shimenawa.shideGroups.forEach((sg) => shimenawaTier.add(sg));
    shimenawaTier.add(shimenawa.suzuBellPivot);

    const guardianTier = new THREE.Group();
    guardianTier.name = 'torii_guardians_lanterns_tier';
    if (guardians) {
      const gPed = new THREE.Mesh(guardians.pedestalStoneGeo, stoneMat);
      const gStat = new THREE.Mesh(guardians.statueStoneGeo, stoneMat);
      const gLant = new THREE.Mesh(guardians.lanternStoneGeo, stoneMat);
      gPed.castShadow = true;
      gStat.castShadow = true;
      gLant.castShadow = true;
      guardianTier.add(
        gPed,
        gStat,
        new THREE.Mesh(guardians.bibRedGeo, redCordMat),
        new THREE.Mesh(guardians.brassAccentGeo, brassMat),
        gLant,
        new THREE.Mesh(guardians.glowCoreGeo, glowMat),
      );
    }

    root.add(baseTier, archTier, shimenawaTier, guardianTier);

    const baseShimenawaY = shimenawaTier.position.y;
    const baseShimenawaZ = shimenawaTier.position.z;
    const breezePhase = hash01('torii_wind', recipe.seed) * Math.PI * 2;

    const vrmAnchors: VrmAnchor[] = [
      {
        id: 'pilgrim_bell_grip_r',
        role: 'hand_grip_r',
        position: [0.08, 1.18, frontGateZ + 0.16],
        rotationEuler: [0, 0, 0],
      },
      {
        id: 'shingaku_gaze_target',
        role: 'look_target',
        position: [0, 0.12 + nukiY + 0.22, frontGateZ],
        rotationEuler: [0, 0, 0],
      },
    ];

    return {
      root,
      vrmAnchors,
      needsContinuousLoop: true,
      update(_dt, elapsed, explodeM) {
        archTier.position.y = explodeM * 0.55;
        shimenawaTier.position.y = baseShimenawaY + explodeM * 0.65;
        shimenawaTier.position.z = baseShimenawaZ + explodeM * 0.75;
        guardianTier.position.z = explodeM * 0.95;

        for (const sg of shimenawa.shideGroups) {
          const ph = ((sg.userData.phase as number) ?? 0) + breezePhase;
          sg.rotation.z = Math.sin(elapsed * 2.0 + ph) * 0.09;
          sg.rotation.x = Math.cos(elapsed * 1.5 + ph * 0.6) * 0.05;
        }
        shimenawa.suzuBellPivot.rotation.z = Math.sin(elapsed * 1.35 + breezePhase) * 0.045;
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const span = THREE.MathUtils.clamp(recipe.geometryParams.spanWidthM ?? 2.05, 1.45, 2.55);
    const h = THREE.MathUtils.clamp(recipe.geometryParams.pillarHeightM ?? 2.45, 1.85, 2.85);
    return `
  for (const sgn of [-1, 1]) {
    const hashira = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, ${h.toFixed(2)}, 18), primaryMat);
    hashira.position.set(sgn * ${(span * 0.5).toFixed(2)}, ${(h * 0.5).toFixed(2)}, 0);
    root.add(hashira);
  }
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(${(span + 0.9).toFixed(2)}, 0.13, 0.09), primaryMat);
  nuki.position.set(0, ${(h * 0.78).toFixed(2)}, 0);
  root.add(nuki);
  const kasagi = new THREE.Mesh(new THREE.BoxGeometry(${(span + 1.1).toFixed(2)}, 0.18, 0.22), secondaryMat);
  kasagi.position.set(0, ${(h + 0.09).toFixed(2)}, 0);
  root.add(kasagi);`;
  },
};
