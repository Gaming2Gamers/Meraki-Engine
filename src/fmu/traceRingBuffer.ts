/**
 * Zero-GC fixed-capacity Float64Array ring buffer for 144 Hz Gemmai ∞
 * Dual-Trace NeuralFMU telemetry sparklines.
 *
 * Eliminates per-tick JS object allocations, `Array.splice()`, and `Array.shift()`
 * during 144 Hz WASM Co-Sim stepping so browser frame pacing stays rock-solid
 * across 1-DOF, 7-DOF, 17-DOF, and 23-DOF hardware archives.
 */

export interface FmuTraceRingSummary {
  sampleCount: number;
  windowDurationSec: number;
  rmsPosDivergence: number;
  peakPosDivergence: number;
  rmsVelDivergence: number;
  peakResidualDelta: number;
  rmsResidualDelta: number;
  peakContactImpulse: number;
}

export function createEmptyTraceRingSummary(): FmuTraceRingSummary {
  return {
    sampleCount: 0,
    windowDurationSec: 0,
    rmsPosDivergence: 0,
    peakPosDivergence: 0,
    rmsVelDivergence: 0,
    peakResidualDelta: 0,
    rmsResidualDelta: 0,
    peakContactImpulse: 0,
  };
}

export class FmuTraceRingBuffer {
  public readonly capacity: number;
  public readonly times: Float64Array;
  public readonly analyticalQPos: Float64Array;
  public readonly hybridQPos: Float64Array;
  public readonly analyticalQVel: Float64Array;
  public readonly hybridQVel: Float64Array;
  public readonly residualDelta: Float64Array;
  public readonly contactImpulseFoley: Float64Array;

  private writeCursor = 0;
  private count = 0;
  private readonly summaryScratch: FmuTraceRingSummary = createEmptyTraceRingSummary();

  constructor(capacity: number = 260) {
    if (!Number.isInteger(capacity) || capacity < 2) {
      throw new RangeError(`FmuTraceRingBuffer capacity must be an integer >= 2, got ${capacity}`);
    }
    this.capacity = capacity;
    this.times = new Float64Array(capacity);
    this.analyticalQPos = new Float64Array(capacity);
    this.hybridQPos = new Float64Array(capacity);
    this.analyticalQVel = new Float64Array(capacity);
    this.hybridQVel = new Float64Array(capacity);
    this.residualDelta = new Float64Array(capacity);
    this.contactImpulseFoley = new Float64Array(capacity);
  }

  public get length(): number {
    return this.count;
  }

  public push(
    time: number,
    analyticalQPos: number,
    hybridQPos: number,
    analyticalQVel: number,
    hybridQVel: number,
    residualDelta: number,
    contactImpulseFoley: number,
  ): void {
    const slot = this.writeCursor;
    this.times[slot] = time;
    this.analyticalQPos[slot] = analyticalQPos;
    this.hybridQPos[slot] = hybridQPos;
    this.analyticalQVel[slot] = analyticalQVel;
    this.hybridQVel[slot] = hybridQVel;
    this.residualDelta[slot] = residualDelta;
    this.contactImpulseFoley[slot] = contactImpulseFoley;

    const next = slot + 1;
    this.writeCursor = next === this.capacity ? 0 : next;
    if (this.count < this.capacity) {
      this.count += 1;
    }
  }

  /**
   * Maps logical sample index `0..length-1` (oldest -> newest) to its backing
   * typed-array slot index in O(1) time with zero allocations.
   */
  public slotAt(logicalIndex: number): number {
    const start = this.count === this.capacity ? this.writeCursor : 0;
    const raw = start + logicalIndex;
    return raw >= this.capacity ? raw - this.capacity : raw;
  }

  /** Returns the backing slot index of the most recent sample, or -1 if empty. */
  public lastSlot(): number {
    if (this.count === 0) {
      return -1;
    }
    return this.writeCursor === 0 ? this.capacity - 1 : this.writeCursor - 1;
  }

  /**
   * Computes RMS divergence (`hybrid - analytical`), peak `|Δq|`, peak/RMS `|α·f_NN|`,
   * peak contact impulse, and active window duration across the live ring buffer
   * in O(N) time with strictly zero heap allocations.
   */
  public computeSummaryInto(
    out: FmuTraceRingSummary = this.summaryScratch,
  ): FmuTraceRingSummary {
    const n = this.count;
    if (n === 0) {
      out.sampleCount = 0;
      out.windowDurationSec = 0;
      out.rmsPosDivergence = 0;
      out.peakPosDivergence = 0;
      out.rmsVelDivergence = 0;
      out.peakResidualDelta = 0;
      out.rmsResidualDelta = 0;
      out.peakContactImpulse = 0;
      return out;
    }

    const cap = this.capacity;
    let slot = n === cap ? this.writeCursor : 0;
    const firstTime = this.times[slot];
    let lastTime = firstTime;

    let sumSqPosDiv = 0;
    let peakPosDiv = 0;
    let sumSqVelDiv = 0;
    let peakRes = 0;
    let sumSqRes = 0;
    let peakImpulse = 0;

    for (let i = 0; i < n; i += 1) {
      lastTime = this.times[slot];
      const posDiff = this.hybridQPos[slot] - this.analyticalQPos[slot];
      const absPosDiff = Math.abs(posDiff);
      sumSqPosDiv += posDiff * posDiff;
      if (absPosDiff > peakPosDiv) {
        peakPosDiv = absPosDiff;
      }

      const velDiff = this.hybridQVel[slot] - this.analyticalQVel[slot];
      sumSqVelDiv += velDiff * velDiff;

      const res = Math.abs(this.residualDelta[slot]);
      sumSqRes += res * res;
      if (res > peakRes) {
        peakRes = res;
      }

      const imp = this.contactImpulseFoley[slot];
      if (imp > peakImpulse) {
        peakImpulse = imp;
      }

      const next = slot + 1;
      slot = next === cap ? 0 : next;
    }

    const invN = 1 / n;
    out.sampleCount = n;
    out.windowDurationSec = n >= 2 ? Math.max(0, lastTime - firstTime) : 0;
    out.rmsPosDivergence = Math.sqrt(sumSqPosDiv * invN);
    out.peakPosDivergence = peakPosDiv;
    out.rmsVelDivergence = Math.sqrt(sumSqVelDiv * invN);
    out.peakResidualDelta = peakRes;
    out.rmsResidualDelta = Math.sqrt(sumSqRes * invN);
    out.peakContactImpulse = peakImpulse;
    return out;
  }

  /** Returns a detached snapshot copy of the ring-buffer summary statistics. */
  public getSummarySnapshot(): FmuTraceRingSummary {
    const view = this.computeSummaryInto(this.summaryScratch);
    return {
      sampleCount: view.sampleCount,
      windowDurationSec: view.windowDurationSec,
      rmsPosDivergence: view.rmsPosDivergence,
      peakPosDivergence: view.peakPosDivergence,
      rmsVelDivergence: view.rmsVelDivergence,
      peakResidualDelta: view.peakResidualDelta,
      rmsResidualDelta: view.rmsResidualDelta,
      peakContactImpulse: view.peakContactImpulse,
    };
  }

  public clear(): void {
    this.writeCursor = 0;
    this.count = 0;
  }
}
