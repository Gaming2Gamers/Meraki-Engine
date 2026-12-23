import { AppleTreeOverlaySnapshot } from '../families/types';
import { hash01 } from '../utils/hash';

export type AppleVarietyId = 'honeycrisp' | 'granny_smith' | 'golden_delicious' | 'crimson_heirloom';

export type AppleState = 'attached' | 'falling' | 'grounded' | 'collected';

export interface AppleEntity {
  id: number;
  state: AppleState;
  anchorPos: [number, number, number];
  pos: [number, number, number];
  vel: [number, number, number];
  rot: [number, number, number];
  angVel: [number, number, number];
  radiusM: number;
  kcal: number;
  swayPhase: number;
}

export interface AppleOrchardConfig {
  anchorPositions: Array<[number, number, number]>;
  appleRadiusM: number;
  variety: AppleVarietyId;
  seed: number;
  initialGroundedCount?: number;
  autoDropIntervalSec?: number;
}

export interface AppleStepResult {
  isAnimating: boolean;
  landedNow: number;
  autoDroppedNow: number;
}

export interface AppleOrchardController {
  getApples: () => readonly AppleEntity[];
  shakeTree: (dropCount?: number) => { dropped: number; toast: string };
  collectApple: (appleId: number) => { collected: boolean; toast: string };
  collectAllFallen: () => { collected: number; toast: string };
  eatApple: () => { eaten: boolean; toast: string };
  regrowApples: () => { regrown: number; toast: string };
  step: (dt: number, windX: number, windZ: number) => AppleStepResult;
  getSnapshot: () => AppleTreeOverlaySnapshot;
}

const VARIETY_META: Record<AppleVarietyId, { label: string; kcal: number }> = {
  honeycrisp: { label: 'Honeycrisp', kcal: 95 },
  granny_smith: { label: 'Granny Smith', kcal: 88 },
  golden_delicious: { label: 'Golden Delicious', kcal: 92 },
  crimson_heirloom: { label: 'Heirloom Red', kcal: 102 },
};

/**
 * Pure deterministic orchard & falling-apple physics controller:
 * - Tracks attached, falling, grounded (collectible), and collected apples
 * - Integrates real gravity (-9.81 m/s²), orchard turf bounce, roll damping & wind drift
 * - Supports shaking the tree, clicking individual fallen/hanging apples to collect as food,
 *   eating collected apples to restore food energy, and regrowing the harvest!
 */
export function createAppleOrchardController(config: AppleOrchardConfig): AppleOrchardController {
  const meta = VARIETY_META[config.variety] ?? VARIETY_META.honeycrisp;
  const radiusM = Math.max(0.032, config.appleRadiusM);
  const autoDropIntervalSec = Math.max(0, config.autoDropIntervalSec ?? 8.0);
  const initialGrounded = Math.max(0, Math.min(config.anchorPositions.length, config.initialGroundedCount ?? 2));

  let collectedCount = 0;
  let eatenCount = 0;
  let totalKcal = 0;
  let hungerMeter01 = 0.45;
  let lastEvent = 'Click tree to shake or click apples to collect';
  let dropCursor = 0;
  let autoDropTimer = autoDropIntervalSec * 0.65;

  const apples: AppleEntity[] = config.anchorPositions.map((anchor, idx) => {
    const startGrounded = idx < initialGrounded;
    const ang = 0.35 + (idx / Math.max(1, initialGrounded)) * 2.1 + hash01(`g_ang_${idx}`, config.seed) * 0.35;
    const spreadR = 0.48 + hash01(`g_rad_${idx}`, config.seed) * 0.44;
    const pos: [number, number, number] = startGrounded
      ? [Math.cos(ang) * spreadR, radiusM, Math.sin(ang) * spreadR]
      : [anchor[0], anchor[1], anchor[2]];

    return {
      id: idx,
      state: startGrounded ? 'grounded' : 'attached',
      anchorPos: [anchor[0], anchor[1], anchor[2]],
      pos,
      vel: [0, 0, 0],
      rot: [
        startGrounded ? 0.35 : (hash01(`rx_${idx}`, config.seed) - 0.5) * 0.25,
        hash01(`ry_${idx}`, config.seed) * Math.PI * 2,
        startGrounded ? 0.28 : (hash01(`rz_${idx}`, config.seed) - 0.5) * 0.25,
      ],
      angVel: [0, 0, 0],
      radiusM,
      kcal: meta.kcal,
      swayPhase: hash01(`sw_${idx}`, config.seed) * Math.PI * 2,
    };
  });

  const detachApple = (apple: AppleEntity, burstIdx: number) => {
    apple.state = 'falling';
    const outLen = Math.hypot(apple.pos[0], apple.pos[2]) || 1;
    const outX = apple.pos[0] / outLen;
    const outZ = apple.pos[2] / outLen;
    const scatter = 0.28 + hash01(`sc_${apple.id}_${dropCursor}_${burstIdx}`, config.seed) * 0.45;
    const tangJitter = (hash01(`tj_${apple.id}_${dropCursor}`, config.seed) - 0.5) * 0.45;
    apple.vel = [
      outX * scatter - outZ * tangJitter,
      -0.18 - hash01(`vy_${apple.id}_${dropCursor}`, config.seed) * 0.32,
      outZ * scatter + outX * tangJitter,
    ];
    apple.angVel = [
      (hash01(`ax_${apple.id}_${dropCursor}`, config.seed) - 0.5) * 6.0,
      (hash01(`ay_${apple.id}_${dropCursor}`, config.seed) - 0.5) * 4.0,
      (hash01(`az_${apple.id}_${dropCursor}`, config.seed) - 0.5) * 6.0,
    ];
  };

  const shakeTree = (dropCount = 4): { dropped: number; toast: string } => {
    const attached = apples.filter((a) => a.state === 'attached');
    if (attached.length === 0) {
      lastEvent = 'All apples dropped — click Regrow for fresh fruit!';
      return { dropped: 0, toast: 'No apples left on branches — press Regrow Apples' };
    }
    dropCursor++;
    const count = Math.min(attached.length, Math.max(1, dropCount));
    let dropped = 0;
    for (let i = 0; i < count; i++) {
      const pickIdx = Math.floor(hash01(`pick_${dropCursor}_${i}`, config.seed) * attached.length);
      const chosen = attached.splice(pickIdx, 1)[0];
      if (chosen) {
        detachApple(chosen, i);
        dropped++;
      }
    }
    lastEvent = `Shook ${dropped} ripe ${meta.label} ${dropped === 1 ? 'apple' : 'apples'} down!`;
    return {
      dropped,
      toast: `Dropped ${dropped} ripe ${meta.label} ${dropped === 1 ? 'apple' : 'apples'} — click to collect as food!`,
    };
  };

  const collectApple = (appleId: number): { collected: boolean; toast: string } => {
    const apple = apples.find((a) => a.id === appleId);
    if (!apple || apple.state === 'collected') {
      return { collected: false, toast: 'Apple already collected' };
    }
    const wasGround = apple.state === 'grounded';
    apple.state = 'collected';
    apple.vel = [0, 0, 0];
    apple.angVel = [0, 0, 0];
    collectedCount++;
    totalKcal += apple.kcal;
    lastEvent = `Collected ${meta.label} (+${apple.kcal} kcal)`;
    return {
      collected: true,
      toast: `${wasGround ? 'Collected' : 'Picked'} ${meta.label} Apple (+${apple.kcal} kcal) — Food Bag: ${collectedCount}`,
    };
  };

  const collectAllFallen = (): { collected: number; toast: string } => {
    const fallen = apples.filter((a) => a.state === 'grounded' || a.state === 'falling');
    if (fallen.length === 0) {
      return { collected: 0, toast: 'No fallen apples on the ground — shake the tree first!' };
    }
    for (const a of fallen) {
      a.state = 'collected';
      a.vel = [0, 0, 0];
      a.angVel = [0, 0, 0];
      collectedCount++;
      totalKcal += a.kcal;
    }
    lastEvent = `Gathered ${fallen.length} fallen apples into Food Bag!`;
    return {
      collected: fallen.length,
      toast: `Collected ${fallen.length} ${meta.label} apples (+${fallen.length * meta.kcal} kcal)`,
    };
  };

  const eatApple = (): { eaten: boolean; toast: string } => {
    if (collectedCount <= 0) {
      return { eaten: false, toast: 'Food Bag is empty — collect fallen apples first!' };
    }
    collectedCount--;
    eatenCount++;
    hungerMeter01 = Math.min(1.0, hungerMeter01 + 0.22);
    lastEvent = `Ate crisp ${meta.label} (+${meta.kcal} kcal)!`;
    return {
      eaten: true,
      toast: `Crunch! Ate ${meta.label} Apple — Energy ${Math.round(hungerMeter01 * 100)}%`,
    };
  };

  const regrowApples = (): { regrown: number; toast: string } => {
    let regrown = 0;
    for (const a of apples) {
      if (a.state !== 'attached') {
        a.state = 'attached';
        a.pos = [a.anchorPos[0], a.anchorPos[1], a.anchorPos[2]];
        a.vel = [0, 0, 0];
        a.angVel = [0, 0, 0];
        a.rot = [0, hash01(`rg_${a.id}`, config.seed) * Math.PI * 2, 0];
        regrown++;
      }
    }
    lastEvent = `Regrew ${regrown} fresh ${meta.label} apples in canopy!`;
    return { regrown, toast: `Orchard regrown — ${apples.length} ripe apples ready to harvest!` };
  };

  const step = (dt: number, windX: number, windZ: number): AppleStepResult => {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    let isAnimating = false;
    let landedNow = 0;
    let autoDroppedNow = 0;

    // Gentle natural periodic ripe apple drop (accelerated during wind blasts!)
    const windMag = Math.hypot(windX, windZ);
    if (autoDropIntervalSec > 0) {
      const rate = 1.0 + windMag * 2.2;
      autoDropTimer -= safeDt * rate;
      if (autoDropTimer <= 0) {
        autoDropTimer = autoDropIntervalSec;
        const attached = apples.filter((a) => a.state === 'attached');
        const groundedCount = apples.filter((a) => a.state === 'grounded').length;
        // Keep up to 6 naturally fallen apples waiting on the grass unless player shakes manually
        if (attached.length > 0 && (groundedCount < 6 || windMag > 1.5)) {
          dropCursor++;
          const idx = Math.floor(hash01(`auto_${dropCursor}`, config.seed) * attached.length);
          const pick = attached[idx];
          if (pick) {
            detachApple(pick, 0);
            autoDroppedNow++;
            lastEvent = `A ripe ${meta.label} apple fell to the grass!`;
          }
        }
      }
    }

    for (const a of apples) {
      if (a.state !== 'falling') continue;
      isAnimating = true;

      // Gravity + gentle breeze push
      a.vel[0] += windX * 0.45 * safeDt;
      a.vel[1] -= 9.81 * safeDt;
      a.vel[2] += windZ * 0.45 * safeDt;

      a.pos[0] += a.vel[0] * safeDt;
      a.pos[1] += a.vel[1] * safeDt;
      a.pos[2] += a.vel[2] * safeDt;

      a.rot[0] += a.angVel[0] * safeDt;
      a.rot[1] += a.angVel[1] * safeDt;
      a.rot[2] += a.angVel[2] * safeDt;

      // Soft grass ground collision at y = radiusM (keeps apples cleanly grounded above y = 0!)
      if (a.pos[1] <= a.radiusM) {
        a.pos[1] = a.radiusM;
        if (a.vel[1] < -0.55) {
          a.vel[1] = -a.vel[1] * 0.34;
          a.vel[0] *= 0.68;
          a.vel[2] *= 0.68;
          a.angVel[0] *= 0.65;
          a.angVel[1] *= 0.65;
          a.angVel[2] *= 0.65;
          landedNow++;
        } else {
          a.vel[1] = 0;
          // Orchard turf rolling friction
          const damp = Math.exp(-safeDt * 6.5);
          a.vel[0] *= damp;
          a.vel[2] *= damp;
          a.angVel[0] *= damp;
          a.angVel[1] *= damp;
          a.angVel[2] *= damp;

          if (Math.hypot(a.vel[0], a.vel[2]) < 0.03) {
            a.vel = [0, 0, 0];
            a.angVel = [0, 0, 0];
            a.state = 'grounded';
            landedNow++;
          }
        }
      }
    }

    return { isAnimating, landedNow, autoDroppedNow };
  };

  const getSnapshot = (): AppleTreeOverlaySnapshot => {
    let attachedCount = 0;
    let fallingCount = 0;
    let groundedCount = 0;
    for (const a of apples) {
      if (a.state === 'attached') attachedCount++;
      else if (a.state === 'falling') fallingCount++;
      else if (a.state === 'grounded') groundedCount++;
    }
    return {
      kind: 'apple_tree',
      attachedCount,
      fallingCount,
      groundedCount,
      collectedCount,
      eatenCount,
      totalKcal,
      hungerMeter01: Number(hungerMeter01.toFixed(2)),
      varietyLabel: meta.label,
      lastEvent,
    };
  };

  return {
    getApples: () => apples,
    shakeTree,
    collectApple,
    collectAllFallen,
    eatApple,
    regrowApples,
    step,
    getSnapshot,
  };
}
