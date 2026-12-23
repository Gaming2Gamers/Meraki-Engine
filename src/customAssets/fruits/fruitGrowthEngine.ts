import { evaluateGrowthCurves, GrowthCurveValues } from '../vegetables/vegetableGrowthEngine';

export type FruitHabitatKind =
  | 'orchard_tree'
  | 'citrus_tree'
  | 'tropical_tree'
  | 'banana_plant'
  | 'coconut_palm'
  | 'berry_bush'
  | 'bramble_cane'
  | 'strawberry_mound'
  | 'pineapple_crown'
  | 'trellis_vine'
  | 'sprawling_melon'
  | 'pitaya_cactus';

export type FruitShapeArchetype =
  | 'pome'
  | 'pear'
  | 'drupe'
  | 'cherry_pair'
  | 'citrus'
  | 'banana_hand'
  | 'mango'
  | 'coconut'
  | 'papaya'
  | 'starfruit'
  | 'pomegranate'
  | 'fig'
  | 'avocado'
  | 'berry_cluster'
  | 'aggregate_berry'
  | 'strawberry'
  | 'pineapple'
  | 'grape_bunch'
  | 'melon_globe'
  | 'dragonfruit'
  | 'kiwi_oval';

export interface FruitHabitatProfile {
  kind: FruitHabitatKind;
  habitatLabel: string;
  daysToHarvest: number;
  blossomHex: string;
  hasBlossoms: boolean;
  maturePlantHeightM: number;
  bedRadiusM: number;
  defaultYield: number;
}

export function getFruitHabitatProfile(kind: FruitHabitatKind): FruitHabitatProfile {
  switch (kind) {
    case 'orchard_tree':
      return {
        kind,
        habitatLabel: 'Dwarf Orchard Tree',
        daysToHarvest: 135,
        blossomHex: '#fde8ef',
        hasBlossoms: true,
        maturePlantHeightM: 1.48,
        bedRadiusM: 0.36,
        defaultYield: 7,
      };
    case 'citrus_tree':
      return {
        kind,
        habitatLabel: 'Orchard Citrus Tree',
        daysToHarvest: 150,
        blossomHex: '#fffdf5',
        hasBlossoms: true,
        maturePlantHeightM: 1.38,
        bedRadiusM: 0.35,
        defaultYield: 7,
      };
    case 'tropical_tree':
      return {
        kind,
        habitatLabel: 'Tropical Fruit Tree',
        daysToHarvest: 145,
        blossomHex: '#fdf2c8',
        hasBlossoms: true,
        maturePlantHeightM: 1.56,
        bedRadiusM: 0.38,
        defaultYield: 6,
      };
    case 'banana_plant':
      return {
        kind,
        habitatLabel: 'Tropical Banana Stalk',
        daysToHarvest: 165,
        blossomHex: '#8d243b',
        hasBlossoms: true,
        maturePlantHeightM: 1.62,
        bedRadiusM: 0.38,
        defaultYield: 5,
      };
    case 'coconut_palm':
      return {
        kind,
        habitatLabel: 'Coastal Dwarf Palm',
        daysToHarvest: 180,
        blossomHex: '#efe2b6',
        hasBlossoms: true,
        maturePlantHeightM: 1.78,
        bedRadiusM: 0.38,
        defaultYield: 5,
      };
    case 'berry_bush':
      return {
        kind,
        habitatLabel: 'Woody Berry Shrub',
        daysToHarvest: 78,
        blossomHex: '#fdf5f8',
        hasBlossoms: true,
        maturePlantHeightM: 0.72,
        bedRadiusM: 0.30,
        defaultYield: 8,
      };
    case 'bramble_cane':
      return {
        kind,
        habitatLabel: 'Arching Bramble Cane',
        daysToHarvest: 74,
        blossomHex: '#fff8fb',
        hasBlossoms: true,
        maturePlantHeightM: 0.86,
        bedRadiusM: 0.30,
        defaultYield: 8,
      };
    case 'strawberry_mound':
      return {
        kind,
        habitatLabel: 'Strawberry Runner Bed',
        daysToHarvest: 58,
        blossomHex: '#ffffff',
        hasBlossoms: true,
        maturePlantHeightM: 0.34,
        bedRadiusM: 0.28,
        defaultYield: 6,
      };
    case 'pineapple_crown':
      return {
        kind,
        habitatLabel: 'Bromeliad Rosette Crown',
        daysToHarvest: 170,
        blossomHex: '#d870a8',
        hasBlossoms: true,
        maturePlantHeightM: 0.62,
        bedRadiusM: 0.32,
        defaultYield: 1,
      };
    case 'trellis_vine':
      return {
        kind,
        habitatLabel: 'Timber Vineyard Trellis',
        daysToHarvest: 112,
        blossomHex: '#f4f0dc',
        hasBlossoms: true,
        maturePlantHeightM: 1.24,
        bedRadiusM: 0.36,
        defaultYield: 5,
      };
    case 'sprawling_melon':
      return {
        kind,
        habitatLabel: 'Sun-Warmed Melon Vine',
        daysToHarvest: 88,
        blossomHex: '#f9ca28',
        hasBlossoms: true,
        maturePlantHeightM: 0.42,
        bedRadiusM: 0.40,
        defaultYield: 2,
      };
    case 'pitaya_cactus':
      return {
        kind,
        habitatLabel: 'Climbing Pitaya Cactus',
        daysToHarvest: 118,
        blossomHex: '#fff8dc',
        hasBlossoms: true,
        maturePlantHeightM: 1.28,
        bedRadiusM: 0.32,
        defaultYield: 4,
      };
  }
}

export function evaluateFruitGrowthCurves(growthStage01: number): GrowthCurveValues {
  return evaluateGrowthCurves(growthStage01, false, false);
}

const FRUIT_KCAL_TABLE: Record<string, number> = {
  apple: 95,
  pear: 101,
  peach: 59,
  plum: 38,
  cherry: 52,
  apricot: 48,
  fig: 47,
  pomegranate: 145,
  persimmon: 118,
  quince: 52,
  avocado: 234,
  orange: 62,
  lemon: 24,
  lime: 20,
  grapefruit: 104,
  tangerine: 47,
  yuzu: 28,
  banana: 105,
  mango: 135,
  coconut: 280,
  papaya: 120,
  guava: 46,
  lychee: 66,
  starfruit: 36,
  blueberry: 58,
  raspberry: 52,
  blackberry: 62,
  cranberry: 46,
  gooseberry: 44,
  strawberry: 49,
  pineapple: 225,
  grape: 92,
  kiwi: 48,
  passionfruit: 34,
  watermelon: 185,
  cantaloupe: 155,
  honeydew: 162,
  dragonfruit: 102,
};

export function getFruitKcal(subType: string): number {
  return FRUIT_KCAL_TABLE[subType] ?? 65;
}

export type LivingFruitState = 'attached' | 'falling' | 'grounded' | 'collected';

export interface LivingFruitItem {
  index: number;
  state: LivingFruitState;
  anchorPos: [number, number, number];
  pos: [number, number, number];
  vel: [number, number, number];
  rot: [number, number, number];
  rotVel: [number, number, number];
  restY: number;
}

function deterministicHash01(id: number, seed: number): number {
  let h = (Math.imul(id | 0, 374761393) + Math.imul(seed | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

/**
 * Pure deterministic per-fruit gravity, bounce, and click-to-drop physics simulation
 * shared by all 38 Living Fruits. Clicking a hanging fruit detaches it so it falls down
 * and bounces on the ground; clicking a grounded fruit collects it into the Food Bag.
 */
export class FruitDropSim {
  private readonly items: LivingFruitItem[];
  private readonly seed: number;
  private readonly isRipe: boolean;

  constructor(options: {
    sockets: Array<{ anchorPos: [number, number, number]; restY: number }>;
    seed: number;
    isRipe: boolean;
  }) {
    this.seed = options.seed;
    this.isRipe = options.isRipe;
    this.items = options.sockets.map((s, index) => ({
      index,
      state: 'attached',
      anchorPos: [...s.anchorPos] as [number, number, number],
      pos: [...s.anchorPos] as [number, number, number],
      vel: [0, 0, 0],
      rot: [0, 0, 0],
      rotVel: [0, 0, 0],
      restY: Math.max(0.015, s.restY),
    }));
  }

  public getItems(): readonly LivingFruitItem[] {
    return this.items;
  }

  public getCounts(): { attached: number; falling: number; grounded: number; collected: number } {
    let attached = 0;
    let falling = 0;
    let grounded = 0;
    let collected = 0;
    for (const it of this.items) {
      if (it.state === 'attached') attached++;
      else if (it.state === 'falling') falling++;
      else if (it.state === 'grounded') grounded++;
      else collected++;
    }
    return { attached, falling, grounded, collected };
  }

  /**
   * Clicking a hanging fruit detaches it to fall down with gravity & bounce.
   * If the fruit is already on the ground (or grows flush on the soil, like melons),
   * reports `readyToCollect: true` so the caller immediately collects it into the Food Bag.
   */
  public interactFruit(index: number): {
    dropped: boolean;
    readyToCollect: boolean;
    unripe: boolean;
  } {
    if (!this.isRipe) {
      return { dropped: false, readyToCollect: false, unripe: true };
    }
    const item = this.items[index];
    if (!item || item.state === 'collected') {
      return { dropped: false, readyToCollect: false, unripe: false };
    }
    if (item.state === 'grounded') {
      return { dropped: false, readyToCollect: true, unripe: false };
    }
    if (item.state === 'falling') {
      return { dropped: false, readyToCollect: true, unripe: false };
    }
    // Ground-hugging fruits (e.g. watermelon/cantaloupe already sitting on the ground) collect directly
    if (item.anchorPos[1] <= item.restY + 0.045) {
      return { dropped: false, readyToCollect: true, unripe: false };
    }

    // Hanging above ground -> detach and drop down with outward arc + gentle tumble!
    item.state = 'falling';
    const horizLen = Math.hypot(item.anchorPos[0], item.anchorPos[2]);
    const dirX = horizLen > 1e-4 ? item.anchorPos[0] / horizLen : Math.cos(index * 2.1);
    const dirZ = horizLen > 1e-4 ? item.anchorPos[2] / horizLen : Math.sin(index * 2.1);
    const spread = 0.28 + deterministicHash01(index * 17 + 3, this.seed) * 0.26;
    const jitter = (deterministicHash01(index * 29 + 5, this.seed) - 0.5) * 0.16;
    item.vel = [dirX * spread + jitter, 0.32, dirZ * spread - jitter];
    item.rotVel = [
      (deterministicHash01(index * 11 + 1, this.seed) - 0.5) * 5.2,
      (deterministicHash01(index * 13 + 2, this.seed) - 0.5) * 3.8,
      (deterministicHash01(index * 19 + 4, this.seed) - 0.5) * 5.2,
    ];
    return { dropped: true, readyToCollect: false, unripe: false };
  }

  /** Shakes down up to `count` hanging fruits when clicking the plant/trunk. */
  public dropNextAttached(count = 1): number {
    if (!this.isRipe) return 0;
    let dropped = 0;
    for (const item of this.items) {
      if (dropped >= count) break;
      if (item.state === 'attached' && item.anchorPos[1] > item.restY + 0.045) {
        const res = this.interactFruit(item.index);
        if (res.dropped) dropped++;
      }
    }
    return dropped;
  }

  public collectFruit(index: number): boolean {
    const item = this.items[index];
    if (!item || item.state === 'collected') return false;
    item.state = 'collected';
    item.vel = [0, 0, 0];
    item.rotVel = [0, 0, 0];
    return true;
  }

  public collectAll(): number {
    let count = 0;
    for (const item of this.items) {
      if (item.state !== 'collected') {
        item.state = 'collected';
        item.vel = [0, 0, 0];
        item.rotVel = [0, 0, 0];
        count++;
      }
    }
    return count;
  }

  public regrowAll(): number {
    let regrown = 0;
    for (const item of this.items) {
      if (item.state !== 'attached') regrown++;
      item.state = 'attached';
      item.pos = [...item.anchorPos] as [number, number, number];
      item.vel = [0, 0, 0];
      item.rot = [0, 0, 0];
      item.rotVel = [0, 0, 0];
    }
    return regrown;
  }

  public step(dt: number, windX = 0, windZ = 0): { landedNow: number; activeFalling: number } {
    const safeDt = Math.min(0.05, Math.max(0, dt));
    let landedNow = 0;
    let activeFalling = 0;

    for (const item of this.items) {
      if (item.state !== 'falling') continue;
      item.vel[1] -= 9.81 * safeDt;
      item.vel[0] += windX * 0.22 * safeDt;
      item.vel[2] += windZ * 0.22 * safeDt;

      item.pos[0] += item.vel[0] * safeDt;
      item.pos[1] += item.vel[1] * safeDt;
      item.pos[2] += item.vel[2] * safeDt;

      item.rot[0] += item.rotVel[0] * safeDt;
      item.rot[1] += item.rotVel[1] * safeDt;
      item.rot[2] += item.rotVel[2] * safeDt;

      if (item.pos[1] <= item.restY) {
        item.pos[1] = item.restY;
        if (Math.abs(item.vel[1]) > 0.42) {
          item.vel[1] = -item.vel[1] * 0.28;
          item.vel[0] *= 0.58;
          item.vel[2] *= 0.58;
          item.rotVel[0] *= 0.45;
          item.rotVel[1] *= 0.45;
          item.rotVel[2] *= 0.45;
          activeFalling++;
        } else {
          item.state = 'grounded';
          item.vel = [0, 0, 0];
          item.rotVel = [0, 0, 0];
          landedNow++;
        }
      } else {
        activeFalling++;
      }
    }

    return { landedNow, activeFalling };
  }
}
