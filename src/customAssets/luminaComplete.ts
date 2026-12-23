import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import { buildBishopTubeGeometry } from '../utils/geometryMath';
import {
  buildLuminaireHeadParts,
  buildRecessedPuckParts,
  buildWallDimmerStationParts,
  resolveLuminaireColor,
} from './luminaOpticsSwitch';
import { makeCustomRecipe } from './recipeHelper';
import { VrmAnchor } from '../types/recipe';

/**
 * MAIN OBJECT: Parametric Architectural & 100F Dungeon Luminaires, Street Lamp Posts & Recessed Pucks
 * Upgraded from LUMINACAD v6.0 to Meraki Genesis Forge three@0.187.0 specification.
 * Supports 6 distinct luminaire architectures:
 *   0 = Multi-Arm Fluted Victorian Street Lamp Post (fluted cast-iron base, Bishop-frame scrolled arms, ladder rest, dimmer box)
 *   1 = Architectural CNC Finned Recessed Puck Array Frame (display ceiling beam with 1..4 tilting gimbal pucks & dimmer)
 *   2 = Architectural / Dungeon Wall Sconce Bracket (masonry wall pier + scrolled iron bracket + 3D wall dimmer switch)
 *   3 = Suspended Chasm Ring Chandelier (forged iron band, radial suspension chains, multi-head perimeter emitters)
 *   4 = 100F Runic Standing Fire Brazier Tripod (clawed tripod legs, rune ring, open-flame or arcane crystal bowl)
 *   5 = Louvered Cyber / Architectural Path Bollard (extruded finned column, internal stacked cone louvers, 360° glass diffuser)
 * Volumetric god-ray cones are tagged `userData.ignoreCollider = true` so solid meter-scale colliders pass 5-point Sanity Gate 100%.
 */
export const LUMINAIRE_COMPLETE_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'luminaire_fixture_v2',
  shortLabel: 'Parametric Luminaire & Post',
  name: 'Parametric Street Lamp Post, Recessed Pucks, Sconce, Chandelier & Brazier',
  category: 'Lighting & Dungeon Props',
  description:
    'Complete architectural & 100F dungeon luminaire generator across 6 fixture classes (Victorian Multi-Arm Lamp Post, Recessed Finned Puck Array, Wall Sconce + Dimmer, Chasm Ring Chandelier, Standing Runic Brazier, and Louvered Path Bollard) with Planckian Kelvin + arcane color spectra and live flicker dynamics.',
  sliders: [
    { key: 'fixtureClass', label: 'Class (0=Post 1=Puck 2=Sconce 3=Ring 4=Brazier 5=Bollard)', min: 0, max: 5, step: 1, unit: '' },
    { key: 'fixtureHeightM', label: 'Fixture Height', min: 0.75, max: 3.4, step: 0.05, unit: 'm' },
    { key: 'armCount', label: 'Emitter Arms / Heads', min: 1, max: 6, step: 1, unit: '' },
    { key: 'headStyle', label: 'Head (0=Hex 1=Puck 2=Globe 3=Crystal 4=Flame)', min: 0, max: 4, step: 1, unit: '' },
    { key: 'kelvinTemp', label: 'Color Temp (Kelvin)', min: 1800, max: 6500, step: 100, unit: 'K' },
    { key: 'tintMode', label: 'Spectrum (0=Kelvin 1=Cyan 2=Violet 3=Emerald 4=Ember)', min: 0, max: 4, step: 1, unit: '' },
    { key: 'dimmerLevel', label: 'Dimmer Intensity', min: 0.1, max: 1.0, step: 0.05, unit: '' },
    { key: 'flickerMode', label: 'Dynamics (0=Steady 1=Flame 2=Mana Pulse)', min: 0, max: 2, step: 1, unit: '' },
  ],
  presets: [
    {
      id: 'lum_victorian_twin_post',
      label: 'Victorian Twin Lamp Post',
      recipe: makeCustomRecipe({
        customAssetId: 'luminaire_fixture_v2',
        presetId: 'lum_victorian_twin_post',
        name: 'Victorian Twin-Arm Cast-Iron Street Lamp Post',
        seed: 9321,
        geometryParams: {
          fixtureClass: 0,
          fixtureHeightM: 2.2,
          armCount: 2,
          headStyle: 0,
          kelvinTemp: 2400,
          tintMode: 0,
          dimmerLevel: 0.9,
          flickerMode: 0,
        },
        baseColor: '#1b2028',
        accentColor: '#d4a442',
        roughness: 0.36,
        metalness: 0.84,
        colliderStrategy: 'convex_hull',
        massKg: 185,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'lum_recessed_puck_gantry',
      label: 'Recessed Finned Puck Canopy',
      recipe: makeCustomRecipe({
        customAssetId: 'luminaire_fixture_v2',
        presetId: 'lum_recessed_puck_gantry',
        name: 'Architectural Recessed Finned Puck Canopy & Dimmer',
        seed: 9322,
        geometryParams: {
          fixtureClass: 1,
          fixtureHeightM: 1.85,
          armCount: 3,
          headStyle: 1,
          kelvinTemp: 3500,
          tintMode: 0,
          dimmerLevel: 0.95,
          flickerMode: 0,
        },
        baseColor: '#232933',
        accentColor: '#d9a441',
        roughness: 0.28,
        metalness: 0.86,
        colliderStrategy: 'convex_hull',
        massKg: 74,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'lum_chasm_chandelier',
      label: 'Chasm Ring Chandelier',
      recipe: makeCustomRecipe({
        customAssetId: 'luminaire_fixture_v2',
        presetId: 'lum_chasm_chandelier',
        name: 'Cathedral Forged-Iron Ring Chandelier (6 Heads)',
        seed: 9323,
        geometryParams: {
          fixtureClass: 3,
          fixtureHeightM: 2.15,
          armCount: 6,
          headStyle: 0,
          kelvinTemp: 2200,
          tintMode: 0,
          dimmerLevel: 0.9,
          flickerMode: 1,
        },
        baseColor: '#22252d',
        accentColor: '#cfa13c',
        roughness: 0.42,
        metalness: 0.8,
        colliderStrategy: 'convex_hull',
        massKg: 140,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'lum_runic_fire_brazier',
      label: '100F Runic Fire Brazier',
      recipe: makeCustomRecipe({
        customAssetId: 'luminaire_fixture_v2',
        presetId: 'lum_runic_fire_brazier',
        name: '100F Dungeon Standing Runic Fire Brazier Tripod',
        seed: 9324,
        geometryParams: {
          fixtureClass: 4,
          fixtureHeightM: 1.45,
          armCount: 3,
          headStyle: 4,
          kelvinTemp: 1950,
          tintMode: 4,
          dimmerLevel: 1.0,
          flickerMode: 1,
        },
        baseColor: '#211e21',
        accentColor: '#d97706',
        roughness: 0.46,
        metalness: 0.76,
        colliderStrategy: 'convex_hull',
        massKg: 95,
        foleyProfile: 'metal_clang',
      }),
    },
    {
      id: 'lum_cyber_path_bollard',
      label: 'Cyber Louvered Bollard',
      recipe: makeCustomRecipe({
        customAssetId: 'luminaire_fixture_v2',
        presetId: 'lum_cyber_path_bollard',
        name: 'Architectural Stacked-Louver Cyber Path Bollard',
        seed: 9325,
        geometryParams: {
          fixtureClass: 5,
          fixtureHeightM: 1.05,
          armCount: 4,
          headStyle: 3,
          kelvinTemp: 5200,
          tintMode: 1,
          dimmerLevel: 0.95,
          flickerMode: 2,
        },
        baseColor: '#1e2530',
        accentColor: '#38bdf8',
        roughness: 0.26,
        metalness: 0.88,
        colliderStrategy: 'obb',
        massKg: 42,
        foleyProfile: 'glass_clink',
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const cls = THREE.MathUtils.clamp(Math.round(gp.fixtureClass ?? 0), 0, 5);
    const heightM = THREE.MathUtils.clamp(gp.fixtureHeightM ?? 2.4, 0.7, 3.5);
    const armCount = THREE.MathUtils.clamp(Math.round(gp.armCount ?? 2), 1, 6);
    const headStyle = THREE.MathUtils.clamp(Math.round(gp.headStyle ?? 0), 0, 4);
    const kelvin = THREE.MathUtils.clamp(gp.kelvinTemp ?? 2400, 1800, 6500);
    const tintMode = THREE.MathUtils.clamp(Math.round(gp.tintMode ?? 0), 0, 4);
    const dimmerLevel = THREE.MathUtils.clamp(gp.dimmerLevel ?? 0.9, 0.05, 1.0);
    const flickerMode = THREE.MathUtils.clamp(Math.round(gp.flickerMode ?? 0), 0, 2);

    const mastParts: THREE.BufferGeometry[] = [];
    const brassParts: THREE.BufferGeometry[] = [];
    const headFrameParts: THREE.BufferGeometry[] = [];
    const glassParts: THREE.BufferGeometry[] = [];
    const glowParts: THREE.BufferGeometry[] = [];
    const beamParts: THREE.BufferGeometry[] = [];
    const vrmAnchors: VrmAnchor[] = [];

    const addHeadAt = (pos: THREE.Vector3, scale: number, invertDown = false) => {
      const h = buildLuminaireHeadParts(headStyle, scale);
      const xform = (g: THREE.BufferGeometry) => {
        if (invertDown) g.rotateX(Math.PI);
        g.translate(pos.x, pos.y, pos.z);
        return g;
      };
      headFrameParts.push(xform(h.frameMetalGeo));
      brassParts.push(xform(h.brassTrimGeo));
      glowParts.push(xform(h.glowEmitterGeo));
      if (h.glassDiffuserGeo) glassParts.push(xform(h.glassDiffuserGeo));

      // Subtle volumetric god-ray cone (excluded from collider bounds!)
      const coneLen = Math.min(1.15, Math.max(0.45, pos.y * 0.65));
      const cone = new THREE.ConeGeometry(0.36 * scale, coneLen, 16, 1, true);
      cone.translate(pos.x, pos.y - coneLen * 0.52, pos.z);
      beamParts.push(cone);
    };

    if (cls === 0) {
      // =========================================================================
      // 0: MULTI-ARM VICTORIAN FLUTED STREET LAMP POST + BASE DIMMER BOX
      // =========================================================================
      const postH = THREE.MathUtils.clamp(heightM, 1.8, 3.4);
      const armSpread = 0.44;

      // Octagonal Curb Plinth + Fluted Urn Pedestal
      const plinth = new THREE.CylinderGeometry(0.24, 0.28, 0.12, 8);
      plinth.translate(0, 0.06, 0);
      mastParts.push(plinth);

      const urnProf = [
        new THREE.Vector2(0.21, 0.12),
        new THREE.Vector2(0.18, 0.28),
        new THREE.Vector2(0.22, 0.42),
        new THREE.Vector2(0.13, 0.58),
        new THREE.Vector2(0.10, 0.72),
      ];
      mastParts.push(new THREE.LatheGeometry(urnProf, 14));

      // Tapered mast column + decorative brass torus collars + lamplighter ladder crossbar
      const shaftTopY = postH - 0.36;
      const shaft = new THREE.CylinderGeometry(0.052, 0.092, shaftTopY - 0.70, 16);
      shaft.translate(0, 0.70 + (shaftTopY - 0.70) * 0.5, 0);
      mastParts.push(shaft);

      for (const cy of [0.72, shaftTopY * 0.62, shaftTopY]) {
        const ring = new THREE.TorusGeometry(cy > 1.2 ? 0.068 : 0.105, 0.016, 8, 18);
        ring.rotateX(Math.PI / 2);
        ring.translate(0, cy, 0);
        brassParts.push(ring);
      }

      // Traditional lamplighter horizontal ladder rest bar with brass ball tips
      const ladderY = shaftTopY - 0.22;
      const bar = new THREE.CylinderGeometry(0.014, 0.014, 0.52, 10);
      bar.rotateZ(Math.PI / 2);
      bar.translate(0, ladderY, 0);
      mastParts.push(bar);
      for (const sgn of [-1, 1]) {
        const knob = new THREE.SphereGeometry(0.026, 10, 8);
        knob.translate(sgn * 0.26, ladderY, 0);
        brassParts.push(knob);
      }

      // Service access hatch & mounted 3D Dimmer Control Box on lower column
      const sw = buildWallDimmerStationParts(0, dimmerLevel, 0.78);
      sw.plateHousingGeo.translate(0, 1.05, 0.105);
      sw.brassHardwareGeo.translate(0, 1.05, 0.105);
      sw.actuatorGeo.translate(0, 1.05, 0.105);
      sw.ledBarGeo.translate(0, 1.05, 0.105);
      mastParts.push(sw.plateHousingGeo);
      brassParts.push(sw.brassHardwareGeo, sw.actuatorGeo);
      glowParts.push(sw.ledBarGeo);

      if (armCount === 1) {
        addHeadAt(new THREE.Vector3(0, shaftTopY, 0), 1.05, headStyle === 1);
      } else {
        // Crown finial spire + N radial Bishop-frame S-scrolled bracket arms + filigree scroll rings
        const spire = new THREE.ConeGeometry(0.055, 0.20, 10);
        spire.translate(0, shaftTopY + 0.10, 0);
        brassParts.push(spire);

        for (let i = 0; i < armCount; i++) {
          const ang = (i / armCount) * Math.PI * 2;
          const cos = Math.cos(ang);
          const sin = Math.sin(ang);
          const armCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(cos * 0.04, shaftTopY - 0.14, sin * 0.04),
            new THREE.Vector3(cos * (armSpread * 0.48), shaftTopY + 0.08, sin * (armSpread * 0.48)),
            new THREE.Vector3(cos * armSpread, shaftTopY - 0.02, sin * armSpread),
          ]);
          mastParts.push(buildBishopTubeGeometry(armCurve, 14, 8, () => 0.019));

          // Wrought-iron filigree scroll ring tucked beneath arm
          const scroll = new THREE.TorusGeometry(0.085, 0.011, 8, 16);
          scroll.rotateY(-ang);
          scroll.translate(cos * (armSpread * 0.45), shaftTopY - 0.08, sin * (armSpread * 0.45));
          brassParts.push(scroll);

          addHeadAt(
            new THREE.Vector3(cos * armSpread, shaftTopY - 0.02, sin * armSpread),
            0.92,
            headStyle === 1,
          );
        }
      }

      vrmAnchors.push(
        { id: 'post_dimmer_grip_r', role: 'hand_grip_r', position: [0.02, 1.05, 0.16], rotationEuler: [0, 0, 0] },
        { id: 'post_lantern_look', role: 'look_target', position: [0, shaftTopY + 0.18, 0], rotationEuler: [0, 0, 0] },
      );
    } else if (cls === 1) {
      // =========================================================================
      // 1: ARCHITECTURAL RECESSED FINNED PUCK DISPLAY GANTRY & WALL DIMMER
      // =========================================================================
      const canopyY = THREE.MathUtils.clamp(heightM, 1.35, 2.35);
      const count = THREE.MathUtils.clamp(armCount, 1, 4);
      const spanX = Math.max(0.85, count * 0.44 + 0.32);

      // Architectural portal stanchions, grounded plinth & recessed soffit beam revealing upper CNC heatsinks!
      const floorBar = makeChamferedBoxGeo(spanX + 0.24, 0.05, 0.56, 0.012, 1);
      floorBar.translate(0, 0.025, 0);
      mastParts.push(floorBar);

      for (const side of [-1, 1]) {
        const col = makeChamferedBoxGeo(0.11, canopyY, 0.16, 0.012, 1);
        col.translate(side * (spanX * 0.5), canopyY * 0.5, 0);
        mastParts.push(col);
      }

      // Open twin-rail ceiling soffit truss so CNC radial heatsink fins remain visible from above & side!
      for (const sz of [-0.14, 0.14]) {
        const rail = makeChamferedBoxGeo(spanX + 0.12, 0.08, 0.06, 0.01, 1);
        rail.translate(0, canopyY - 0.04, sz);
        mastParts.push(rail);
      }

      for (let i = 0; i < count; i++) {
        const px = count === 1 ? 0 : ((i / (count - 1)) - 0.5) * (spanX - 0.46);
        const puck = buildRecessedPuckParts({
          radiusM: 0.135,
          finCount: 16,
          includeLouver: true,
          includeWireCage: false,
        });
        //Trim faces downward (-Y) from soffit while CNC heatsink fins project cleanly above soffit rails!
        const py = canopyY - 0.07;
        puck.canisterHeatsinkGeo.translate(px, py, 0);
        puck.springClipBrassGeo.translate(px, py, 0);
        puck.gimbalBezelGeo.translate(px, py, 0);
        puck.louverCageGeo.translate(px, py, 0);
        puck.emitterLensGeo.translate(px, py, 0);

        headFrameParts.push(puck.canisterHeatsinkGeo, puck.louverCageGeo);
        brassParts.push(puck.springClipBrassGeo, puck.gimbalBezelGeo);
        glowParts.push(puck.emitterLensGeo);

        const cone = new THREE.ConeGeometry(0.32, canopyY * 0.65, 16, 1, true);
        cone.translate(px, py - canopyY * 0.34, 0);
        beamParts.push(cone);
      }

      // Right-column mounted 3D Wall Dimmer Switch
      const sw = buildWallDimmerStationParts(0, dimmerLevel, 0.85);
      const swX = spanX * 0.5;
      sw.plateHousingGeo.translate(swX, 1.12, 0.095);
      sw.brassHardwareGeo.translate(swX, 1.12, 0.095);
      sw.actuatorGeo.translate(swX, 1.12, 0.095);
      sw.ledBarGeo.translate(swX, 1.12, 0.095);
      mastParts.push(sw.plateHousingGeo);
      brassParts.push(sw.brassHardwareGeo, sw.actuatorGeo);
      glowParts.push(sw.ledBarGeo);

      vrmAnchors.push(
        { id: 'gantry_dimmer_grip', role: 'hand_grip_r', position: [swX, 1.12, 0.14], rotationEuler: [0, 0, 0] },
        { id: 'puck_soffit_look', role: 'look_target', position: [0, canopyY - 0.08, 0], rotationEuler: [0, 0, 0] },
      );
    } else if (cls === 2) {
      // =========================================================================
      // 2: ARCHITECTURAL WALL SCONCE PIER + SCROLLED BRACKET + 3D DIMMER STATION
      // =========================================================================
      const pierH = THREE.MathUtils.clamp(heightM, 1.55, 2.35);
      const pierW = 0.86;
      const plinth = makeChamferedBoxGeo(pierW + 0.12, 0.08, 0.48, 0.014, 1);
      plinth.translate(0, 0.04, -0.06);
      mastParts.push(plinth);

      const wallPier = makeChamferedBoxGeo(pierW, pierH, 0.16, 0.016, 1);
      wallPier.translate(0, 0.08 + pierH * 0.5, -0.14);
      mastParts.push(wallPier);

      // Decorative wall backplate & scrolled arm(s)
      const sconceY = pierH * 0.68;
      const backplate = makeChamferedBoxGeo(0.22, 0.34, 0.035, 0.008, 1);
      backplate.translate(-0.10, sconceY, -0.05);
      brassParts.push(backplate);

      const heads = Math.min(3, armCount);
      for (let i = 0; i < heads; i++) {
        const xOff = heads === 1 ? -0.10 : -0.10 + (i - (heads - 1) * 0.5) * 0.24;
        const armCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(xOff, sconceY - 0.08, -0.04),
          new THREE.Vector3(xOff, sconceY + 0.06, 0.14),
          new THREE.Vector3(xOff, sconceY + 0.02, 0.28),
        ]);
        mastParts.push(buildBishopTubeGeometry(armCurve, 12, 8, () => 0.016));
        addHeadAt(new THREE.Vector3(xOff, sconceY + 0.02, 0.28), 0.85, headStyle === 1);
      }

      // Companion 3D Wall Dimmer Switch mounted at ergonomic 1.05m reach height
      const sw = buildWallDimmerStationParts(headStyle >= 3 ? 2 : 1, dimmerLevel, 0.92);
      sw.plateHousingGeo.translate(0.24, 0.98, -0.05);
      sw.brassHardwareGeo.translate(0.24, 0.98, -0.05);
      sw.actuatorGeo.translate(0.24, 0.98, -0.05);
      sw.ledBarGeo.translate(0.24, 0.98, -0.05);
      mastParts.push(sw.plateHousingGeo);
      brassParts.push(sw.brassHardwareGeo, sw.actuatorGeo);
      glowParts.push(sw.ledBarGeo);

      vrmAnchors.push(
        { id: 'sconce_switch_grip', role: 'hand_grip_r', position: [0.24, 0.98, 0.04], rotationEuler: [0, 0, 0] },
        { id: 'sconce_head_look', role: 'look_target', position: [-0.10, sconceY + 0.18, 0.26], rotationEuler: [0, 0, 0] },
      );
    } else if (cls === 3) {
      // =========================================================================
      // 3: SUSPENDED CHASM RING CHANDELIER (DISPLAY GALLOWS ARCH + FORGED WHEEL)
      // =========================================================================
      const hangH = THREE.MathUtils.clamp(heightM, 1.75, 2.75);
      const wheelR = 0.56;
      const wheelY = hangH * 0.48;

      // Grounded display dais & overhead Gothic suspension arch so chandelier is self-grounded at y=0
      const dais = new THREE.CylinderGeometry(wheelR * 1.12, wheelR * 1.18, 0.06, 20);
      dais.translate(0, 0.03, 0);
      mastParts.push(dais);

      const archColX = wheelR + 0.34;
      for (const side of [-1, 1]) {
        const leg = makeChamferedBoxGeo(0.09, hangH, 0.11, 0.012, 1);
        leg.translate(side * archColX, hangH * 0.5, 0);
        mastParts.push(leg);
      }
      const crownBeam = makeChamferedBoxGeo(archColX * 2 + 0.14, 0.10, 0.14, 0.012, 1);
      crownBeam.translate(0, hangH, 0);
      mastParts.push(crownBeam);

      // Ceiling canopy rose + central suspension chain + 4 angled chain stays to forged iron ring
      const rose = new THREE.CylinderGeometry(0.14, 0.09, 0.08, 14);
      rose.translate(0, hangH - 0.06, 0);
      brassParts.push(rose);

      const hub = new THREE.SphereGeometry(0.08, 12, 10);
      hub.translate(0, hangH - 0.26, 0);
      brassParts.push(hub);

      // Forged iron chandelier hoop + riveted brass bosses
      const hoop = new THREE.TorusGeometry(wheelR, 0.034, 10, 32);
      hoop.rotateX(Math.PI / 2);
      hoop.translate(0, wheelY, 0);
      mastParts.push(hoop);

      const innerSpokeHub = new THREE.CylinderGeometry(0.075, 0.075, 0.09, 12);
      innerSpokeHub.translate(0, wheelY, 0);
      brassParts.push(innerSpokeHub);

      const nHeads = Math.max(3, armCount);
      for (let i = 0; i < nHeads; i++) {
        const a = (i / nHeads) * Math.PI * 2;
        const hx = Math.cos(a) * wheelR;
        const hz = Math.sin(a) * wheelR;

        // Radial spoke + angled suspension chain stay
        const spoke = new THREE.CylinderGeometry(0.012, 0.012, wheelR, 8);
        spoke.rotateZ(Math.PI / 2);
        spoke.translate(wheelR * 0.5, wheelY, 0);
        spoke.rotateY(-a);
        mastParts.push(spoke);

        const chainCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, hangH - 0.26, 0),
          new THREE.Vector3(hx * 0.88, wheelY + 0.03, hz * 0.88),
        ]);
        brassParts.push(buildBishopTubeGeometry(chainCurve, 8, 6, () => 0.012));

        addHeadAt(new THREE.Vector3(hx, wheelY + 0.03, hz), 0.78, headStyle === 1);
      }

      vrmAnchors.push({
        id: 'chandelier_gaze',
        role: 'look_target',
        position: [0, wheelY + 0.15, 0],
        rotationEuler: [0, 0, 0],
      });
    } else if (cls === 4) {
      // =========================================================================
      // 4: 100F STANDING RUNIC FIRE BRAZIER TRIPOD
      // =========================================================================
      const bH = THREE.MathUtils.clamp(heightM, 1.05, 1.95);
      const legCount = Math.max(3, Math.min(4, armCount));
      const baseFootR = 0.42;
      const waistR = 0.16;
      const bowlY = bH - 0.34;

      const stonePad = new THREE.CylinderGeometry(baseFootR * 1.12, baseFootR * 1.2, 0.06, 8);
      stonePad.translate(0, 0.03, 0);
      mastParts.push(stonePad);

      for (let i = 0; i < legCount; i++) {
        const a = (i / legCount) * Math.PI * 2;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        const legCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(cos * baseFootR, 0.06, sin * baseFootR),
          new THREE.Vector3(cos * waistR, bowlY * 0.55, sin * waistR),
          new THREE.Vector3(cos * 0.25, bowlY, sin * 0.25),
        ]);
        mastParts.push(buildBishopTubeGeometry(legCurve, 14, 8, () => 0.024));

        // Clawed iron foot pad
        const claw = makeChamferedBoxGeo(0.08, 0.05, 0.12, 0.008, 1);
        claw.rotateY(-a + Math.PI / 2);
        claw.translate(cos * baseFootR, 0.06, sin * baseFootR);
        brassParts.push(claw);
      }

      // Mid-height forged iron cinch ring + glowing runic collar
      const cinch = new THREE.TorusGeometry(waistR + 0.015, 0.02, 8, 20);
      cinch.rotateX(Math.PI / 2);
      cinch.translate(0, bowlY * 0.55, 0);
      brassParts.push(cinch);

      const runeRing = new THREE.TorusGeometry(waistR + 0.022, 0.008, 6, 20);
      runeRing.rotateX(Math.PI / 2);
      runeRing.translate(0, bowlY * 0.55, 0);
      glowParts.push(runeRing);

      addHeadAt(new THREE.Vector3(0, bowlY - 0.02, 0), 1.38, false);

      vrmAnchors.push({
        id: 'brazier_warmth_look',
        role: 'look_target',
        position: [0, bowlY + 0.22, 0],
        rotationEuler: [0, 0, 0],
      });
    } else {
      // =========================================================================
      // 5: ARCHITECTURAL / CYBER STACKED-LOUVER PATH BOLLARD
      // =========================================================================
      const bolH = THREE.MathUtils.clamp(heightM, 0.78, 1.45);
      const bolR = 0.135;
      const opticBotY = bolH * 0.56;
      const opticTopY = bolH - 0.08;

      const anchorFlange = new THREE.CylinderGeometry(bolR * 1.36, bolR * 1.44, 0.05, 20);
      anchorFlange.translate(0, 0.025, 0);
      mastParts.push(anchorFlange);

      const lowerColumn = new THREE.CylinderGeometry(bolR, bolR * 1.04, opticBotY - 0.04, 24);
      lowerColumn.translate(0, 0.04 + (opticBotY - 0.04) * 0.5, 0);
      mastParts.push(lowerColumn);

      // Vertical extruded accent flutes along lower bollard body
      for (let f = 0; f < 4; f++) {
        const a = (f / 4) * Math.PI * 2;
        const rib = makeChamferedBoxGeo(0.024, opticBotY - 0.08, 0.024, 0.004, 1);
        rib.translate(Math.cos(a) * bolR, 0.04 + (opticBotY - 0.04) * 0.5, Math.sin(a) * bolR);
        brassParts.push(rib);

        // 4 Struts framing the 360° glass optic chamber
        const strut = new THREE.CylinderGeometry(0.011, 0.011, opticTopY - opticBotY, 8);
        strut.translate(
          Math.cos(a) * (bolR * 0.92),
          (opticBotY + opticTopY) * 0.5,
          Math.sin(a) * (bolR * 0.92),
        );
        mastParts.push(strut);
      }

      // Stacked Inverted Cone Anti-Glare Reflector Louvers + Central Glowing Emitter Core
      const louverCount = 4;
      for (let l = 0; l < louverCount; l++) {
        const ly = THREE.MathUtils.lerp(opticBotY + 0.05, opticTopY - 0.04, l / (louverCount - 1));
        const coneLouver = new THREE.CylinderGeometry(bolR * 0.78, bolR * 0.28, 0.032, 20);
        coneLouver.translate(0, ly, 0);
        brassParts.push(coneLouver);
      }

      const coreRod = new THREE.CylinderGeometry(bolR * 0.26, bolR * 0.26, (opticTopY - opticBotY) * 0.92, 16);
      coreRod.translate(0, (opticBotY + opticTopY) * 0.5, 0);
      glowParts.push(coreRod);

      const glassCyl = new THREE.CylinderGeometry(bolR * 0.96, bolR * 0.96, opticTopY - opticBotY, 24, 1, true);
      glassCyl.translate(0, (opticBotY + opticTopY) * 0.5, 0);
      glassParts.push(glassCyl);

      // Beveled cast top cap
      const topCap = new THREE.CylinderGeometry(bolR * 0.92, bolR * 1.06, 0.08, 24);
      topCap.translate(0, bolH - 0.04, 0);
      mastParts.push(topCap);

      vrmAnchors.push({
        id: 'bollard_optic_look',
        role: 'look_target',
        position: [0, (opticBotY + opticTopY) * 0.5, 0],
        rotationEuler: [0, 0, 0],
      });
    }

    const ensure = (arr: THREE.BufferGeometry[]) =>
      arr.length > 0 ? mergeStaticGeometries(arr) : new THREE.BoxGeometry(0.004, 0.004, 0.004);

    const mastGeo = ensure(mastParts);
    const brassGeo = ensure(brassParts);
    const headFrameGeo = headFrameParts.length > 0 ? mergeStaticGeometries(headFrameParts) : null;
    const glassGeo = glassParts.length > 0 ? mergeStaticGeometries(glassParts) : null;
    const glowGeo = ensure(glowParts);
    const beamGeo = beamParts.length > 0 ? mergeStaticGeometries(beamParts) : null;

    const emitCol = resolveLuminaireColor(kelvin, tintMode);
    const baseEmissive = 0.35 + dimmerLevel * 2.35;

    const mastMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.baseColor || '#1b2028'),
      metalness: recipe.materialParams.metalness ?? 0.84,
      roughness: recipe.materialParams.roughness ?? 0.36,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(recipe.materialParams.accentColor || '#d4a442'),
      metalness: 0.88,
      roughness: 0.22,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6f4ff,
      transparent: true,
      opacity: 0.3,
      roughness: 0.06,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      emissive: emitCol,
      emissiveIntensity: baseEmissive,
      roughness: 0.14,
    });
    const beamMat = new THREE.MeshBasicMaterial({
      color: emitCol,
      transparent: true,
      opacity: 0.09 * dimmerLevel,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const disposables: Array<{ dispose: () => void }> = [
      mastGeo,
      brassGeo,
      glowGeo,
      mastMat,
      brassMat,
      glassMat,
      glowMat,
      beamMat,
    ];
    if (headFrameGeo) disposables.push(headFrameGeo);
    if (glassGeo) disposables.push(glassGeo);
    if (beamGeo) disposables.push(beamGeo);

    const root = new THREE.Group();
    root.name = 'luminaire_fixture_v2_root';

    const mastTier = new THREE.Group();
    mastTier.name = 'lumina_mast_structure';
    const mMast = new THREE.Mesh(mastGeo, mastMat);
    mMast.castShadow = true;
    mMast.receiveShadow = true;
    mastTier.add(mMast, new THREE.Mesh(brassGeo, brassMat));

    const headsTier = new THREE.Group();
    headsTier.name = 'lumina_emitter_heads';
    if (headFrameGeo) {
      const mHeads = new THREE.Mesh(headFrameGeo, mastMat);
      mHeads.castShadow = true;
      headsTier.add(mHeads);
    }

    const opticsTier = new THREE.Group();
    opticsTier.name = 'lumina_optics_glow';
    opticsTier.add(new THREE.Mesh(glowGeo, glowMat));
    if (glassGeo) {
      opticsTier.add(new THREE.Mesh(glassGeo, glassMat));
    }

    const beamsTier = new THREE.Group();
    beamsTier.name = 'lumina_volumetric_beams';
    if (beamGeo) {
      const mBeam = new THREE.Mesh(beamGeo, beamMat);
      // Critical: keep translucent light cones out of solid physics collider bbox!
      mBeam.userData.ignoreCollider = true;
      beamsTier.add(mBeam);
    }

    root.add(mastTier, headsTier, opticsTier, beamsTier);

    return {
      root,
      vrmAnchors,
      needsContinuousLoop: flickerMode > 0,
      update(_dt, elapsed, explodeM) {
        headsTier.position.y = explodeM * 0.48;
        opticsTier.position.y = explodeM * 0.85;
        beamsTier.position.y = explodeM * 0.85;

        if (flickerMode === 1) {
          // Organic hearth / torch flame flicker
          const fl =
            0.88 +
            Math.sin(elapsed * 7.3) * 0.08 +
            Math.cos(elapsed * 13.7) * 0.06 +
            Math.sin(elapsed * 23.1) * 0.04;
          glowMat.emissiveIntensity = baseEmissive * fl;
        } else if (flickerMode === 2) {
          // Harmonic mana / cyber pulse
          const pulse = 0.82 + Math.sin(elapsed * 2.6) * 0.22;
          glowMat.emissiveIntensity = baseEmissive * pulse;
        }
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const h = THREE.MathUtils.clamp(recipe.geometryParams.fixtureHeightM ?? 2.4, 0.7, 3.5);
    return `
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.28, 8), secondaryMat);
  plinth.position.y = 0.14;
  root.add(plinth);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.095, ${(h - 0.5).toFixed(2)}, 16), primaryMat);
  mast.position.y = ${(0.28 + (h - 0.5) * 0.5).toFixed(2)};
  root.add(mast);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.36, 6), accentMat);
  lantern.position.y = ${(h - 0.12).toFixed(2)};
  root.add(lantern);`;
  },
};
