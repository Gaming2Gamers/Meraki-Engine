import * as THREE from 'three';
import { CustomParametricAssetDefinition } from './types';
import { mergeStaticGeometries } from './mergeHelper';
import { makeChamferedBoxGeo } from './heavyEquipmentMath';
import { makeCustomRecipe } from './recipeHelper';

export interface RoastTurkeyParts {
  panGeo: THREE.BufferGeometry;
  brassGeo: THREE.BufferGeometry;
  turkeySkinGeo: THREE.BufferGeometry;
  frillGeo: THREE.BufferGeometry;
  garnishWarmGeo: THREE.BufferGeometry;
  garnishHerbGeo: THREE.BufferGeometry;
  foilTentGeo: THREE.BufferGeometry | null;
}

/**
 * Builds the speckled-enamel oval roasting pan with brass handles, sculpted golden roast turkey
 * with drumsticks + ruffled paper frills, roasted carrots/lemons/rosemary, and optional crinkled foil tent.
 * Real-world meter scale (~0.44m × 0.25m × 0.31m).
 */
export function buildRoastTurkeyParts(
  scale = 1.0,
  includeFoilTent = false,
): RoastTurkeyParts {
  const panParts: THREE.BufferGeometry[] = [];
  const brassParts: THREE.BufferGeometry[] = [];
  const skinParts: THREE.BufferGeometry[] = [];
  const frillParts: THREE.BufferGeometry[] = [];
  const warmParts: THREE.BufferGeometry[] = [];
  const herbParts: THREE.BufferGeometry[] = [];
  const S = scale;

  // 1. Speckled Enamel Oval Roasting Pan (hollow wall + flared rim + twin brass handles)
  const panOuter = new THREE.CylinderGeometry(0.195 * S, 0.168 * S, 0.088 * S, 24);
  panOuter.scale(1.18, 1.0, 0.86);
  panOuter.translate(0, 0.044 * S, 0);
  panParts.push(panOuter);

  const rim = new THREE.TorusGeometry(0.198 * S, 0.010 * S, 8, 28);
  rim.rotateX(Math.PI / 2);
  rim.scale(1.18, 1.0, 0.86);
  rim.translate(0, 0.088 * S, 0);
  panParts.push(rim);

  for (const sgn of [-1, 1]) {
    const handle = new THREE.TorusGeometry(0.036 * S, 0.006 * S, 8, 14, Math.PI);
    handle.rotateZ(sgn > 0 ? -Math.PI / 2 : Math.PI / 2);
    handle.rotateX(0.35);
    handle.translate(sgn * 0.228 * S, 0.072 * S, 0);
    brassParts.push(handle);
  }

  // 2. Sculpted Golden Roast Turkey (plump breast, back, tucked wings, twin drumsticks + paper frills)
  const body = new THREE.SphereGeometry(0.112 * S, 20, 14);
  body.scale(1.32, 0.92, 0.96);
  body.translate(0, 0.125 * S, 0);
  skinParts.push(body);

  // Breast crown mound
  const breast = new THREE.SphereGeometry(0.088 * S, 16, 12);
  breast.scale(1.18, 0.72, 0.82);
  breast.translate(-0.018 * S, 0.175 * S, 0);
  skinParts.push(breast);

  // Twin drumsticks + thighs + white ruffled paper frills
  for (const sgn of [-1, 1]) {
    const thigh = new THREE.SphereGeometry(0.056 * S, 14, 10);
    thigh.scale(1.22, 0.85, 0.82);
    thigh.translate(0.055 * S, 0.115 * S, sgn * 0.088 * S);
    skinParts.push(thigh);

    const drum = new THREE.CylinderGeometry(0.015 * S, 0.034 * S, 0.115 * S, 12);
    drum.rotateZ(-1.05);
    drum.rotateY(sgn * 0.34);
    drum.translate(0.128 * S, 0.155 * S, sgn * 0.068 * S);
    skinParts.push(drum);

    // Knuckle bone end + ruffled chef's paper frill
    const frill = new THREE.ConeGeometry(0.022 * S, 0.044 * S, 10, 1, false);
    frill.rotateZ(-1.05);
    frill.rotateY(sgn * 0.34);
    frill.translate(0.178 * S, 0.185 * S, sgn * 0.045 * S);
    frillParts.push(frill);

    // Tucked roasted wings
    const wing = new THREE.SphereGeometry(0.042 * S, 12, 10);
    wing.scale(1.55, 0.65, 0.55);
    wing.rotateY(sgn * 0.22);
    wing.translate(-0.045 * S, 0.125 * S, sgn * 0.095 * S);
    skinParts.push(wing);
  }

  // 3. Aromatic Garnish Bed: Halved Meyer Lemons, Baby Carrots & Fresh Rosemary Sprigs
  const lemonOffsets: Array<[number, number]> = [
    [-0.14, 0.08], [0.15, -0.09], [-0.15, -0.07], [0.02, 0.12],
  ];
  for (const [lx, lz] of lemonOffsets) {
    const lem = new THREE.SphereGeometry(0.024 * S, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    lem.translate(lx * S, 0.088 * S, lz * S);
    warmParts.push(lem);
  }
  for (let c = 0; c < 6; c++) {
    const a = (c / 6) * Math.PI * 2 + 0.3;
    const carrot = new THREE.CylinderGeometry(0.006 * S, 0.011 * S, 0.068 * S, 8);
    carrot.rotateZ(Math.PI / 2);
    carrot.rotateY(a);
    carrot.translate(Math.cos(a) * 0.155 * S, 0.092 * S, Math.sin(a) * 0.115 * S);
    warmParts.push(carrot);
  }
  for (let h = 0; h < 8; h++) {
    const a = (h / 8) * Math.PI * 2;
    const sprig = new THREE.ConeGeometry(0.012 * S, 0.056 * S, 6);
    sprig.rotateZ(1.25);
    sprig.rotateY(a);
    sprig.translate(Math.cos(a) * 0.14 * S, 0.098 * S, Math.sin(a) * 0.105 * S);
    herbParts.push(sprig);
  }

  // 4. Optional Crinkled Aluminum Foil Tent
  let foilTentGeo: THREE.BufferGeometry | null = null;
  if (includeFoilTent) {
    const tent = new THREE.CylinderGeometry(0.09 * S, 0.165 * S, 0.14 * S, 8, 2, true);
    tent.scale(1.35, 1.0, 0.92);
    tent.translate(0, 0.185 * S, 0);
    foilTentGeo = tent;
  }

  return {
    panGeo: mergeStaticGeometries(panParts),
    brassGeo: mergeStaticGeometries(brassParts),
    turkeySkinGeo: mergeStaticGeometries(skinParts),
    frillGeo: mergeStaticGeometries(frillParts),
    garnishWarmGeo: mergeStaticGeometries(warmParts),
    garnishHerbGeo: mergeStaticGeometries(herbParts),
    foilTentGeo,
  };
}

export interface HolidayDishesSpreadParts {
  ceramicGeo: THREE.BufferGeometry;
  castIronGeo: THREE.BufferGeometry;
  crustGeo: THREE.BufferGeometry;
  fillingPumpkinGeo: THREE.BufferGeometry;
  fillingSavoryGeo: THREE.BufferGeometry;
  creamButterGeo: THREE.BufferGeometry;
  boardGeo: THREE.BufferGeometry;
}

/**
 * Builds the Thanksgiving Pies (Pumpkin, Pecan, Lattice Apple) and Savory Sides
 * (Herb Stuffing, Mac & Cheese, Green Bean Casserole, Dinner Rolls, Cast-Iron Skillet Cornbread).
 * layoutMode: 0 = Full Platter Spread, 1 = Trio of Pies, 2 = Savory Sides & Skillet
 */
export function buildHolidayDishesParts(
  layoutMode: number,
  scale = 1.0,
): HolidayDishesSpreadParts {
  const ceramicParts: THREE.BufferGeometry[] = [];
  const ironParts: THREE.BufferGeometry[] = [];
  const crustParts: THREE.BufferGeometry[] = [];
  const pumpkinParts: THREE.BufferGeometry[] = [];
  const savoryParts: THREE.BufferGeometry[] = [];
  const creamParts: THREE.BufferGeometry[] = [];
  const boardParts: THREE.BufferGeometry[] = [];
  const S = scale;

  const addPie = (cx: number, cz: number, kind: 'pumpkin' | 'pecan' | 'apple') => {
    const r = 0.105 * S;
    const dish = new THREE.CylinderGeometry(r * 1.08, r * 0.86, 0.036 * S, 20);
    dish.translate(cx, 0.036 * S, cz);
    ceramicParts.push(dish);

    // Fluted golden pastry crust ring
    const crust = new THREE.TorusGeometry(r * 0.98, 0.013 * S, 8, 22);
    crust.rotateX(Math.PI / 2);
    crust.translate(cx, 0.056 * S, cz);
    crustParts.push(crust);

    if (kind === 'pumpkin') {
      const fill = new THREE.CylinderGeometry(r * 0.94, r * 0.9, 0.018 * S, 20);
      fill.translate(cx, 0.052 * S, cz);
      pumpkinParts.push(fill);

      // Piped whipped cream rosette in center
      const swirl = new THREE.ConeGeometry(0.028 * S, 0.032 * S, 12);
      swirl.translate(cx, 0.072 * S, cz);
      creamParts.push(swirl);
    } else if (kind === 'pecan') {
      const fill = new THREE.CylinderGeometry(r * 0.94, r * 0.9, 0.018 * S, 20);
      fill.translate(cx, 0.052 * S, cz);
      savoryParts.push(fill);
      // Concentric pecan halves
      for (let p = 0; p < 10; p++) {
        const a = (p / 10) * Math.PI * 2;
        const nut = new THREE.SphereGeometry(0.011 * S, 8, 6);
        nut.scale(1.5, 0.55, 0.85);
        nut.rotateY(-a);
        nut.translate(cx + Math.cos(a) * r * 0.62, 0.064 * S, cz + Math.sin(a) * r * 0.62);
        crustParts.push(nut);
      }
    } else {
      // Lattice-Crust Apple Pie
      const fill = new THREE.CylinderGeometry(r * 0.94, r * 0.9, 0.016 * S, 20);
      fill.translate(cx, 0.051 * S, cz);
      pumpkinParts.push(fill);
      for (let l = -2; l <= 2; l++) {
        const len = Math.sqrt(Math.max(0.01, (r * 0.92) ** 2 - (l * 0.03 * S) ** 2)) * 2;
        const stripA = makeChamferedBoxGeo(len, 0.008 * S, 0.014 * S, 0.002 * S, 1);
        stripA.translate(cx, 0.062 * S, cz + l * 0.03 * S);
        crustParts.push(stripA);

        const stripB = makeChamferedBoxGeo(0.014 * S, 0.008 * S, len, 0.002 * S, 1);
        stripB.translate(cx + l * 0.03 * S, 0.065 * S, cz);
        crustParts.push(stripB);
      }
    }
  };

  const addCasserole = (cx: number, cz: number, w: number, d: number, rolls: boolean) => {
    const pan = makeChamferedBoxGeo(w * S, 0.052 * S, d * S, 0.008 * S, 1);
    pan.translate(cx, 0.044 * S, cz);
    ceramicParts.push(pan);

    if (rolls) {
      // Pull-apart golden brioche dinner rolls
      for (let r = -1; r <= 1; r++) {
        for (let c = -1; c <= 1; c++) {
          const roll = new THREE.SphereGeometry(0.028 * S, 10, 8);
          roll.scale(1.0, 0.78, 1.0);
          roll.translate(cx + c * 0.052 * S, 0.072 * S, cz + r * 0.048 * S);
          crustParts.push(roll);
        }
      }
    } else {
      const bake = makeChamferedBoxGeo((w - 0.022) * S, 0.020 * S, (d - 0.022) * S, 0.006 * S, 1);
      bake.translate(cx, 0.068 * S, cz);
      savoryParts.push(bake);
    }
  };

  const addSkilletCornbread = (cx: number, cz: number) => {
    const r = 0.095 * S;
    const skillet = new THREE.CylinderGeometry(r * 1.06, r * 0.94, 0.042 * S, 20);
    skillet.translate(cx, 0.039 * S, cz);
    ironParts.push(skillet);

    const handle = makeChamferedBoxGeo(0.11 * S, 0.014 * S, 0.028 * S, 0.004 * S, 1);
    handle.translate(cx + r + 0.045 * S, 0.052 * S, cz);
    ironParts.push(handle);

    const bread = new THREE.CylinderGeometry(r * 0.94, r * 0.92, 0.026 * S, 18);
    bread.translate(cx, 0.055 * S, cz);
    crustParts.push(bread);

    // Melting square butter pat on cornbread
    const butter = makeChamferedBoxGeo(0.032 * S, 0.010 * S, 0.032 * S, 0.003 * S, 1);
    butter.rotateY(0.35);
    butter.translate(cx, 0.072 * S, cz);
    creamParts.push(butter);
  };

  if (layoutMode === 0) {
    // Full Holiday Spread on Butcher-Block Board
    const board = makeChamferedBoxGeo(0.76 * S, 0.022 * S, 0.52 * S, 0.006 * S, 1);
    board.translate(0, 0.011 * S, 0);
    boardParts.push(board);

    addPie(-0.24 * S, -0.13 * S, 'pumpkin');
    addPie(0.0 * S, -0.13 * S, 'apple');
    addPie(0.24 * S, -0.13 * S, 'pecan');
    addCasserole(-0.23 * S, 0.13 * S, 0.22, 0.17, false);
    addCasserole(0.02 * S, 0.13 * S, 0.19, 0.17, true);
    addSkilletCornbread(0.24 * S, 0.13 * S);
  } else if (layoutMode === 1) {
    // Trio of Artisan Pies
    const board = makeChamferedBoxGeo(0.72 * S, 0.022 * S, 0.30 * S, 0.006 * S, 1);
    board.translate(0, 0.011 * S, 0);
    boardParts.push(board);

    addPie(-0.23 * S, 0, 'pumpkin');
    addPie(0, 0, 'apple');
    addPie(0.23 * S, 0, 'pecan');
  } else {
    // Savory Casseroles, Dinner Rolls & Skillet Cornbread
    const board = makeChamferedBoxGeo(0.72 * S, 0.022 * S, 0.44 * S, 0.006 * S, 1);
    board.translate(0, 0.011 * S, 0);
    boardParts.push(board);

    addCasserole(-0.21 * S, -0.10 * S, 0.23, 0.16, false);
    addCasserole(0.08 * S, -0.10 * S, 0.21, 0.16, true);
    addCasserole(-0.16 * S, 0.11 * S, 0.24, 0.16, false);
    addSkilletCornbread(0.17 * S, 0.10 * S);
  }

  const safeMerge = (arr: THREE.BufferGeometry[]) =>
    arr.length > 0 ? mergeStaticGeometries(arr) : new THREE.BoxGeometry(0.004, 0.004, 0.004);

  return {
    ceramicGeo: safeMerge(ceramicParts),
    castIronGeo: safeMerge(ironParts),
    crustGeo: safeMerge(crustParts),
    fillingPumpkinGeo: safeMerge(pumpkinParts),
    fillingSavoryGeo: safeMerge(savoryParts),
    creamButterGeo: safeMerge(creamParts),
    boardGeo: safeMerge(boardParts),
  };
}

export const HOLIDAY_ROAST_TURKEY_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'holiday_roast_turkey',
  shortLabel: 'Roast Turkey & Roaster',
  name: 'Heritage Speckled Enamel Roaster & Golden Roast Turkey',
  category: 'Appliances & Culinary',
  description:
    'Sculpted golden-mahogany roast turkey with crossed drumsticks, ruffled paper frills, Meyer lemons, roasted carrots, rosemary sprigs, speckled black-enamel oval roasting pan with brass handles, and toggleable foil tent.',
  sliders: [
    { key: 'turkeyScale', label: 'Roast Scale', min: 0.85, max: 1.45, step: 0.05, unit: 'x' },
    { key: 'browning', label: 'Skin Browning', min: 0.2, max: 1.0, step: 0.05, unit: 'x' },
    { key: 'foilTent', label: 'Aluminum Foil Tent', min: 0, max: 1, step: 1, unit: '' },
    { key: 'glazeGloss', label: 'Herb-Butter Glaze', min: 0.1, max: 1.0, step: 0.05, unit: 'x' },
    { key: 'panEnamel', label: 'Pan (0=Speckled Black 1=Cobalt 2=Burgundy)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'steamDrift', label: 'Warm Glaze Shimmer', min: 0, max: 1, step: 0.1, unit: 'x' },
  ],
  presets: [
    {
      id: 'turkey_golden_roast',
      label: 'Golden Herb-Butter Roast',
      recipe: makeCustomRecipe({
        customAssetId: 'holiday_roast_turkey',
        presetId: 'turkey_golden_roast',
        name: 'Golden Herb-Butter Roast Turkey',
        seed: 8601,
        geometryParams: { turkeyScale: 1.15, browning: 0.72, foilTent: 0, glazeGloss: 0.78, panEnamel: 0, steamDrift: 0.5 },
        baseColor: '#a85a1c',
        accentColor: '#d4a442',
        massKg: 9.2,
      }),
    },
    {
      id: 'turkey_foil_tented',
      label: 'Foil-Tented Resting Bird',
      recipe: makeCustomRecipe({
        customAssetId: 'holiday_roast_turkey',
        presetId: 'turkey_foil_tented',
        name: 'Foil-Tented Resting Roast Turkey',
        seed: 8602,
        geometryParams: { turkeyScale: 1.15, browning: 0.85, foilTent: 1, glazeGloss: 0.85, panEnamel: 1, steamDrift: 0.4 },
        baseColor: '#8f4714',
        accentColor: '#e2e8f0',
        massKg: 9.4,
      }),
    },
    {
      id: 'turkey_burgundy_roaster',
      label: 'Burgundy French Enamel Roaster',
      recipe: makeCustomRecipe({
        customAssetId: 'holiday_roast_turkey',
        presetId: 'turkey_burgundy_roaster',
        name: 'Burgundy Enamel Heritage Turkey',
        seed: 8603,
        geometryParams: { turkeyScale: 1.25, browning: 0.65, foilTent: 0, glazeGloss: 0.9, panEnamel: 2, steamDrift: 0.6 },
        baseColor: '#b86822',
        accentColor: '#d4a442',
        massKg: 10.1,
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const turkeyScale = gp.turkeyScale ?? 1.15;
    const browning = gp.browning ?? 0.72;
    const foilTent = (gp.foilTent ?? 0) >= 0.5;
    const glazeGloss = gp.glazeGloss ?? 0.78;
    const panEnamel = Math.round(gp.panEnamel ?? 0);

    const disposables: Array<{ dispose: () => void }> = [];
    const built = buildRoastTurkeyParts(turkeyScale, foilTent);

    const panColors = [0x1c212b, 0x1b3a72, 0x7c1928];
    const skinColor = new THREE.Color(0xd68e42).lerp(new THREE.Color(0x7c350d), browning);

    const panMat = new THREE.MeshPhysicalMaterial({ color: panColors[panEnamel] ?? 0x1c212b, roughness: 0.24, metalness: 0.22, clearcoat: 0.8 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd8a848, metalness: 0.88, roughness: 0.22 });
    const skinMat = new THREE.MeshPhysicalMaterial({ color: skinColor, roughness: 0.42 - glazeGloss * 0.26, metalness: 0.04, clearcoat: glazeGloss * 0.85, clearcoatRoughness: 0.22 });
    const frillMat = new THREE.MeshStandardMaterial({ color: 0xf8f6f0, roughness: 0.75 });
    const warmMat = new THREE.MeshStandardMaterial({ color: 0xefad28, roughness: 0.42 });
    const herbMat = new THREE.MeshStandardMaterial({ color: 0x3b6e32, roughness: 0.62 });
    const foilMat = new THREE.MeshStandardMaterial({ color: 0xd8dee6, metalness: 0.92, roughness: 0.24, side: THREE.DoubleSide, transparent: true, opacity: 0.72 });

    disposables.push(
      built.panGeo, built.brassGeo, built.turkeySkinGeo, built.frillGeo, built.garnishWarmGeo, built.garnishHerbGeo,
      panMat, brassMat, skinMat, frillMat, warmMat, herbMat, foilMat,
    );
    if (built.foilTentGeo) disposables.push(built.foilTentGeo);

    const root = new THREE.Group();
    root.name = 'holiday_roast_turkey_root';

    const panTier = new THREE.Group();
    panTier.name = 'roaster_enamel_pan';
    const pm = new THREE.Mesh(built.panGeo, panMat);
    pm.castShadow = true;
    pm.receiveShadow = true;
    panTier.add(pm, new THREE.Mesh(built.brassGeo, brassMat));

    const birdTier = new THREE.Group();
    birdTier.name = 'roast_turkey_bird';
    const bm = new THREE.Mesh(built.turkeySkinGeo, skinMat);
    bm.castShadow = true;
    birdTier.add(
      bm,
      new THREE.Mesh(built.frillGeo, frillMat),
      new THREE.Mesh(built.garnishWarmGeo, warmMat),
      new THREE.Mesh(built.garnishHerbGeo, herbMat),
    );

    const foilTier = new THREE.Group();
    foilTier.name = 'roaster_foil_tent';
    if (built.foilTentGeo) {
      foilTier.add(new THREE.Mesh(built.foilTentGeo, foilMat));
    }

    root.add(panTier, birdTier, foilTier);

    return {
      root,
      needsContinuousLoop: false,
      update(_dt, _elapsed, explodeM) {
        birdTier.position.y = explodeM * 0.55;
        foilTier.position.y = explodeM * 1.1;
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const s = recipe.geometryParams.turkeyScale ?? 1.15;
    return `
  const pan = new THREE.Mesh(new THREE.CylinderGeometry(${(0.21 * s).toFixed(3)}, ${(0.18 * s).toFixed(3)}, ${(0.09 * s).toFixed(3)}, 20), secondaryMat);
  pan.position.y = ${(0.045 * s).toFixed(3)};
  root.add(pan);
  const bird = new THREE.Mesh(new THREE.SphereGeometry(${(0.12 * s).toFixed(3)}, 18, 12), primaryMat);
  bird.scale.set(1.3, 0.9, 0.95);
  bird.position.y = ${(0.125 * s).toFixed(3)};
  root.add(bird);`;
  },
};

export const HOLIDAY_PIES_SIDES_CUSTOM_ASSET: CustomParametricAssetDefinition = {
  id: 'holiday_pies_sides',
  shortLabel: 'Pies, Casseroles & Skillet',
  name: 'Holiday Artisan Pies, Savory Casseroles & Cast-Iron Skillet Spread',
  category: 'Appliances & Culinary',
  description:
    'Complete holiday side & dessert platter with fluted pumpkin pie, pecan pie, woven lattice apple pie, ceramic herb stuffing & mac-and-cheese casseroles, brioche dinner rolls, and cast-iron skillet cornbread.',
  sliders: [
    { key: 'layoutMode', label: 'Spread (0=Full Feast 1=Pie Trio 2=Sides)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'platterScale', label: 'Display Scale', min: 0.9, max: 1.5, step: 0.05, unit: 'x' },
    { key: 'crustGold', label: 'Pastry Browning', min: 0.2, max: 1.0, step: 0.05, unit: 'x' },
    { key: 'ceramicTone', label: 'Dish (0=Cream 1=Cobalt 2=Terracotta)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'boardWood', label: 'Board (0=Walnut 1=Maple 2=Slate)', min: 0, max: 2, step: 1, unit: '' },
    { key: 'glazeSheen', label: 'Pie Glaze Sheen', min: 0.1, max: 1.0, step: 0.05, unit: 'x' },
  ],
  presets: [
    {
      id: 'feast_full_spread',
      label: 'Full Holiday Platter',
      recipe: makeCustomRecipe({
        customAssetId: 'holiday_pies_sides',
        presetId: 'feast_full_spread',
        name: 'Full Thanksgiving Pies & Sides Spread',
        seed: 8651,
        geometryParams: { layoutMode: 0, platterScale: 1.2, crustGold: 0.62, ceramicTone: 0, boardWood: 0, glazeSheen: 0.72 },
        baseColor: '#e9e2d4',
        accentColor: '#d97706',
        massKg: 6.4,
        foleyProfile: 'glass_clink',
      }),
    },
    {
      id: 'feast_pie_trio',
      label: 'Artisan Pie Trio',
      recipe: makeCustomRecipe({
        customAssetId: 'holiday_pies_sides',
        presetId: 'feast_pie_trio',
        name: 'Pumpkin, Apple Lattice & Pecan Pie Trio',
        seed: 8652,
        geometryParams: { layoutMode: 1, platterScale: 1.3, crustGold: 0.7, ceramicTone: 1, boardWood: 1, glazeSheen: 0.85 },
        baseColor: '#244880',
        accentColor: '#e07a24',
        massKg: 4.1,
        foleyProfile: 'glass_clink',
      }),
    },
    {
      id: 'feast_savory_skillet',
      label: 'Casseroles, Rolls & Skillet',
      recipe: makeCustomRecipe({
        customAssetId: 'holiday_pies_sides',
        presetId: 'feast_savory_skillet',
        name: 'Savory Casseroles & Cast-Iron Cornbread',
        seed: 8653,
        geometryParams: { layoutMode: 2, platterScale: 1.25, crustGold: 0.58, ceramicTone: 2, boardWood: 2, glazeSheen: 0.6 },
        baseColor: '#a84e32',
        accentColor: '#eab308',
        massKg: 7.2,
        foleyProfile: 'stone_crunch',
      }),
    },
  ],
  generate(recipe) {
    const gp = recipe.geometryParams;
    const layoutMode = Math.round(gp.layoutMode ?? 0);
    const platterScale = gp.platterScale ?? 1.2;
    const crustGold = gp.crustGold ?? 0.62;
    const ceramicTone = Math.round(gp.ceramicTone ?? 0);
    const boardWood = Math.round(gp.boardWood ?? 0);
    const glazeSheen = gp.glazeSheen ?? 0.72;

    const disposables: Array<{ dispose: () => void }> = [];
    const built = buildHolidayDishesParts(layoutMode, platterScale);

    const ceramicColors = [0xeee6d8, 0x244880, 0xa84e32];
    const boardColors = [0x633c22, 0xc7a06c, 0x313742];
    const crustColor = new THREE.Color(0xe6b86a).lerp(new THREE.Color(0xa66524), crustGold);

    const boardMat = new THREE.MeshStandardMaterial({ color: boardColors[boardWood] ?? 0x633c22, roughness: 0.56, metalness: 0.05 });
    const ceramicMat = new THREE.MeshPhysicalMaterial({ color: ceramicColors[ceramicTone] ?? 0xeee6d8, roughness: 0.18, clearcoat: 0.85 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, metalness: 0.76, roughness: 0.48 });
    const crustMat = new THREE.MeshStandardMaterial({ color: crustColor, roughness: 0.52 });
    const pumpkinMat = new THREE.MeshPhysicalMaterial({ color: 0xc95e1a, roughness: 0.34 - glazeSheen * 0.18, clearcoat: glazeSheen * 0.65 });
    const savoryMat = new THREE.MeshStandardMaterial({ color: 0x9b5a24, roughness: 0.56 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfbf4dc, roughness: 0.38 });

    disposables.push(
      built.boardGeo, built.ceramicGeo, built.castIronGeo, built.crustGeo,
      built.fillingPumpkinGeo, built.fillingSavoryGeo, built.creamButterGeo,
      boardMat, ceramicMat, ironMat, crustMat, pumpkinMat, savoryMat, creamMat,
    );

    const root = new THREE.Group();
    root.name = 'holiday_pies_sides_root';

    const boardTier = new THREE.Group();
    boardTier.name = 'serving_board_tier';
    const bm = new THREE.Mesh(built.boardGeo, boardMat);
    bm.castShadow = true;
    bm.receiveShadow = true;
    boardTier.add(bm);

    const dishesTier = new THREE.Group();
    dishesTier.name = 'holiday_dishes_tier';
    const cm = new THREE.Mesh(built.ceramicGeo, ceramicMat);
    cm.castShadow = true;
    dishesTier.add(
      cm,
      new THREE.Mesh(built.castIronGeo, ironMat),
      new THREE.Mesh(built.crustGeo, crustMat),
      new THREE.Mesh(built.fillingPumpkinGeo, pumpkinMat),
      new THREE.Mesh(built.fillingSavoryGeo, savoryMat),
      new THREE.Mesh(built.creamButterGeo, creamMat),
    );

    root.add(boardTier, dishesTier);

    return {
      root,
      needsContinuousLoop: false,
      update(_dt, _elapsed, explodeM) {
        dishesTier.position.y = explodeM * 0.6;
      },
      dispose() {
        disposables.forEach((d) => d.dispose());
      },
    };
  },
  generateThreeModuleBody(recipe) {
    const s = recipe.geometryParams.platterScale ?? 1.2;
    return `
  const board = new THREE.Mesh(new THREE.BoxGeometry(${(0.74 * s).toFixed(3)}, 0.022, ${(0.48 * s).toFixed(3)}), secondaryMat);
  board.position.y = 0.011;
  root.add(board);
  for (let i = -1; i <= 1; i++) {
    const pie = new THREE.Mesh(new THREE.CylinderGeometry(${(0.11 * s).toFixed(3)}, ${(0.09 * s).toFixed(3)}, 0.042, 18), primaryMat);
    pie.position.set(i * ${(0.23 * s).toFixed(3)}, 0.042, 0);
    root.add(pie);
  }`;
  },
};
