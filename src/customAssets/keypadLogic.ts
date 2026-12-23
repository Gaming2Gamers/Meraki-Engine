import { KeypadOverlaySnapshot } from '../families/types';

export const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'] as const;
export type KeypadKey = (typeof KEYPAD_KEYS)[number];

export type KeypadLockStatus = 'LOCKED' | 'UNLOCKED' | 'LOCKOUT' | 'PROGRAMMING';

export type KeypadEventKind =
  | 'digit'
  | 'clear'
  | 'unlocked'
  | 'denied'
  | 'lockout'
  | 'relocked'
  | 'pin_saved'
  | 'ignored';

export interface KeypadPressResult {
  accepted: boolean;
  event: KeypadEventKind;
  keyIndex: number;
  toast?: string;
}

export interface KeypadLockConfig {
  targetPin: string;
  maxAttempts?: number;
  lockoutSec?: number;
  autoRelockSec?: number;
}

export interface KeypadLockController {
  pressKey: (key: KeypadKey) => KeypadPressResult;
  setTargetPin: (nextPin: string) => { ok: boolean; toast: string };
  lockNow: () => { toast: string };
  demoUnlock: () => KeypadPressResult;
  step: (dt: number) => boolean;
  getKeyTravel: (keyIndex: number) => number;
  getBoltExtended01: () => number;
  getStatus: () => KeypadLockStatus;
  getSnapshot: () => KeypadOverlaySnapshot;
}

export function sanitizePinCode(raw: string, fallback = '4289'): string {
  const digits = String(raw ?? '').replace(/\D/g, '').slice(0, 8);
  return digits.length >= 4 ? digits : fallback;
}

/**
 * Pure deterministic finite-state machine for a customizable electronic keypad lock:
 * - Supports 4-8 digit customizable PIN codes
 * - Auto-validates on reaching target PIN length OR when pressing '#' (Submit)
 * - Pressing '*' clears buffer (or cancels programming mode)
 * - Pressing '#' when UNLOCKED immediately re-locks the solenoid deadbolt
 * - Enforces configurable max failed attempts -> timed security LOCKOUT
 * - Optional auto-relock countdown timer
 * - Tracks physical per-key spring depression travel & smooth deadbolt actuation [0..1]
 */
export function createKeypadLockController(config: KeypadLockConfig): KeypadLockController {
  let targetPin = sanitizePinCode(config.targetPin, '4289');
  const maxAttempts = Math.max(2, Math.min(8, Math.round(config.maxAttempts ?? 3)));
  const lockoutDurationSec = Math.max(3, Math.min(60, config.lockoutSec ?? 12));
  const autoRelockDurationSec = Math.max(0, Math.min(60, config.autoRelockSec ?? 0));

  let status: KeypadLockStatus = 'LOCKED';
  let buffer = '';
  let attemptsUsed = 0;
  let lockoutRemainingSec = 0;
  let autoRelockRemainingSec = 0;
  let message = 'ENTER PIN';
  let boltExtended01 = 1.0; // 1 = locked/extended, 0 = unlocked/retracted
  const keyTravel = new Float32Array(KEYPAD_KEYS.length);

  const evaluatePinBuffer = (): KeypadPressResult => {
    const hashIdx = KEYPAD_KEYS.indexOf('#');
    if (buffer === targetPin) {
      status = 'UNLOCKED';
      buffer = '';
      attemptsUsed = 0;
      autoRelockRemainingSec = autoRelockDurationSec;
      message = 'ACCESS GRANTED';
      return {
        accepted: true,
        event: 'unlocked',
        keyIndex: hashIdx,
        toast: 'Keypad Unlocked — Deadbolt Retracted',
      };
    }

    attemptsUsed++;
    buffer = '';
    if (attemptsUsed >= maxAttempts) {
      status = 'LOCKOUT';
      lockoutRemainingSec = lockoutDurationSec;
      message = 'SECURITY LOCKOUT';
      return {
        accepted: false,
        event: 'lockout',
        keyIndex: hashIdx,
        toast: `Access Denied — Security Lockout (${Math.ceil(lockoutDurationSec)}s)`,
      };
    }

    const left = maxAttempts - attemptsUsed;
    message = `WRONG PIN (${left} LEFT)`;
    return {
      accepted: false,
      event: 'denied',
      keyIndex: hashIdx,
      toast: `Wrong PIN — ${left} ${left === 1 ? 'attempt' : 'attempts'} remaining`,
    };
  };

  const pressKey = (key: KeypadKey): KeypadPressResult => {
    const keyIndex = KEYPAD_KEYS.indexOf(key);
    if (keyIndex >= 0) {
      keyTravel[keyIndex] = 1.0;
    }

    if (status === 'LOCKOUT') {
      message = `LOCKED OUT (${Math.ceil(lockoutRemainingSec)}s)`;
      return {
        accepted: false,
        event: 'ignored',
        keyIndex,
        toast: `Keypad locked out for ${Math.ceil(lockoutRemainingSec)}s`,
      };
    }

    if (key === '*') {
      buffer = '';
      if (status === 'PROGRAMMING') {
        status = 'UNLOCKED';
        message = 'PIN UNCHANGED';
      } else if (status === 'UNLOCKED') {
        message = 'ACCESS GRANTED';
      } else {
        message = 'CLEARED';
      }
      return { accepted: true, event: 'clear', keyIndex };
    }

    if (key === '#') {
      if (status === 'UNLOCKED') {
        status = 'LOCKED';
        buffer = '';
        autoRelockRemainingSec = 0;
        message = 'BOLT LOCKED';
        return {
          accepted: true,
          event: 'relocked',
          keyIndex,
          toast: 'Deadbolt Engaged — Locked',
        };
      }
      if (status === 'PROGRAMMING') {
        if (buffer.length >= 4) {
          targetPin = buffer;
          buffer = '';
          status = 'LOCKED';
          attemptsUsed = 0;
          message = 'NEW PIN SAVED';
          return {
            accepted: true,
            event: 'pin_saved',
            keyIndex,
            toast: `Custom PIN updated (${targetPin.length} digits) & Locked`,
          };
        }
        message = 'NEED 4+ DIGITS';
        return { accepted: false, event: 'denied', keyIndex, toast: 'Enter at least 4 digits before pressing #' };
      }
      if (buffer.length === 0) {
        message = 'ENTER PIN';
        return { accepted: false, event: 'ignored', keyIndex };
      }
      return evaluatePinBuffer();
    }

    // Numeric digit 0-9
    if (status === 'UNLOCKED') {
      // Pressing a digit while unlocked starts fresh entry after re-locking or ignores softly
      return { accepted: false, event: 'ignored', keyIndex, toast: 'Already unlocked — press # to re-lock' };
    }

    if (buffer.length < 8) {
      buffer += key;
    }

    if (status === 'LOCKED') {
      message = `PIN: ${buffer.length}/${targetPin.length}`;
      // Auto-submit once entered length matches target PIN length (classic smart deadbolt ergonomics!)
      if (buffer.length === targetPin.length) {
        return evaluatePinBuffer();
      }
    } else if (status === 'PROGRAMMING') {
      message = `NEW: ${buffer.length} DIGITS`;
    }

    return { accepted: true, event: 'digit', keyIndex };
  };

  const setTargetPin = (nextPin: string): { ok: boolean; toast: string } => {
    const cleaned = String(nextPin ?? '').replace(/\D/g, '').slice(0, 8);
    if (cleaned.length < 4) {
      return { ok: false, toast: 'PIN must be 4 to 8 numeric digits' };
    }
    targetPin = cleaned;
    buffer = '';
    attemptsUsed = 0;
    lockoutRemainingSec = 0;
    autoRelockRemainingSec = 0;
    status = 'LOCKED';
    message = 'NEW PIN ACTIVE';
    return { ok: true, toast: `Custom PIN set to ${targetPin} — Lock armed` };
  };

  const lockNow = (): { toast: string } => {
    status = 'LOCKED';
    buffer = '';
    autoRelockRemainingSec = 0;
    message = 'BOLT LOCKED';
    return { toast: 'Deadbolt Engaged — Locked' };
  };

  const demoUnlock = (): KeypadPressResult => {
    if (status === 'LOCKOUT') {
      lockoutRemainingSec = 0;
      attemptsUsed = 0;
      status = 'LOCKED';
    }
    buffer = '';
    let last: KeypadPressResult = { accepted: false, event: 'ignored', keyIndex: 0 };
    for (const ch of targetPin) {
      last = pressKey(ch as KeypadKey);
    }
    return last;
  };

  const step = (dt: number): boolean => {
    const safeDt = Math.min(Math.max(dt, 0), 0.1);
    let animating = false;

    // Smooth solenoid deadbolt linear slide
    const targetBolt = status === 'UNLOCKED' ? 0.0 : 1.0;
    const diff = targetBolt - boltExtended01;
    if (Math.abs(diff) > 0.002) {
      boltExtended01 += diff * Math.min(1, safeDt * 12.0);
      if (Math.abs(targetBolt - boltExtended01) <= 0.002) {
        boltExtended01 = targetBolt;
      }
      animating = true;
    }

    // Spring-return tactile key travel decay
    for (let i = 0; i < keyTravel.length; i++) {
      if (keyTravel[i] > 0.002) {
        keyTravel[i] = Math.max(0, keyTravel[i] - safeDt * 7.5);
        animating = true;
      } else {
        keyTravel[i] = 0;
      }
    }

    // Security lockout countdown
    if (status === 'LOCKOUT' && lockoutRemainingSec > 0) {
      lockoutRemainingSec = Math.max(0, lockoutRemainingSec - safeDt);
      animating = true;
      if (lockoutRemainingSec <= 0) {
        status = 'LOCKED';
        attemptsUsed = 0;
        message = 'LOCKOUT CLEARED';
      }
    }

    // Optional auto-relock timer
    if (status === 'UNLOCKED' && autoRelockRemainingSec > 0) {
      autoRelockRemainingSec = Math.max(0, autoRelockRemainingSec - safeDt);
      animating = true;
      if (autoRelockRemainingSec <= 0) {
        status = 'LOCKED';
        message = 'AUTO-RELOCKED';
      }
    }

    return animating;
  };

  const getSnapshot = (): KeypadOverlaySnapshot => {
    const dots = buffer.length > 0 ? '●'.repeat(buffer.length) + '○'.repeat(Math.max(0, targetPin.length - buffer.length)) : '';
    return {
      kind: 'keypad_lock',
      status,
      enteredDisplay:
        status === 'UNLOCKED'
          ? 'OPEN'
          : status === 'LOCKOUT'
            ? 'DENIED'
            : dots || '○'.repeat(targetPin.length),
      targetPin,
      maxPinLen: targetPin.length,
      attemptsRemaining: Math.max(0, maxAttempts - attemptsUsed),
      maxAttempts,
      lockoutRemainingSec: Number(lockoutRemainingSec.toFixed(1)),
      autoRelockRemainingSec: Number(autoRelockRemainingSec.toFixed(1)),
      message,
      boltExtended01: Number(boltExtended01.toFixed(3)),
    };
  };

  return {
    pressKey,
    setTargetPin,
    lockNow,
    demoUnlock,
    step,
    getKeyTravel: (idx: number) => keyTravel[idx] ?? 0,
    getBoltExtended01: () => boltExtended01,
    getStatus: () => status,
    getSnapshot,
  };
}
