// packages/planchette-core/src/signal/SignalProcessor.ts

import type { IntentEvent, ProcessorConfig, ProcessorState, SignalSample } from './types.js';

const DEFAULT_CONFIG: ProcessorConfig = {
  threshold: 0.5,
  minHoldMs: 300,
  longHoldMs: 1000,
  refractoryMs: 600,
};

/**
 * Turns a stream of raw signal samples into discrete intent events (SELECT or UNDO).
 *
 * The processor is pure: it holds no timers and never reads real time. All timing
 * information comes from the sample's `timestampMs` and the `nowMs` argument passed
 * to `processSample`. Tests can inject synthetic streams without any timer mocks.
 */
export class SignalProcessor {
  private readonly config: ProcessorConfig;
  private state: ProcessorState;

  constructor(config: Partial<ProcessorConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.state = {
      holdStartMs: null,
      refractoryUntilMs: 0,
      undoFired: false,
      falsePositiveWindow: [],
      recalibrationNeeded: false,
    };
  }

  /**
   * Processes one sample and returns an `IntentEvent` when a hold is confirmed,
   * or `null` otherwise.
   *
   * @param sample - The incoming signal sample.
   * @param nowMs  - The current time, used to enforce the refractory period. Must
   *                 be monotonically non-decreasing across calls.
   */
  processSample(sample: SignalSample, nowMs: number): IntentEvent | null {
    // Clamp score to [0, 1] so NaN or out-of-range values are handled gracefully.
    const score = Number.isFinite(sample.score) ? Math.max(0, Math.min(1, sample.score)) : 0;

    if (nowMs < this.state.refractoryUntilMs) {
      // In refractory period: track hold state but emit nothing.
      if (score >= this.config.threshold) {
        if (this.state.holdStartMs === null) {
          this.state.holdStartMs = sample.timestampMs;
        }
      } else {
        this.state.holdStartMs = null;
        this.state.undoFired = false;
      }
      return null;
    }

    if (score >= this.config.threshold) {
      if (this.state.holdStartMs === null) {
        this.state.holdStartMs = sample.timestampMs;
      }

      const holdDuration = sample.timestampMs - this.state.holdStartMs;

      if (holdDuration >= this.config.longHoldMs && !this.state.undoFired) {
        this.state.undoFired = true;
        this.state.refractoryUntilMs = nowMs + this.config.refractoryMs;
        const recalib = this.state.recalibrationNeeded;
        this.state.recalibrationNeeded = false;
        return this.makeEvent('UNDO', nowMs, holdDuration, recalib);
      }

      return null;
    }

    // Falling edge.
    if (this.state.holdStartMs !== null) {
      const holdDuration = sample.timestampMs - this.state.holdStartMs;
      const wasHeld = holdDuration >= this.config.minHoldMs;
      const prevUndoFired = this.state.undoFired;
      this.state.holdStartMs = null;
      this.state.undoFired = false;

      if (wasHeld && !prevUndoFired) {
        this.state.refractoryUntilMs = nowMs + this.config.refractoryMs;
        const recalib = this.state.recalibrationNeeded;
        this.state.recalibrationNeeded = false;
        return this.makeEvent('SELECT', nowMs, holdDuration, recalib);
      }
    }

    return null;
  }

  private makeEvent(
    kind: IntentEvent['kind'],
    timestampMs: number,
    holdDurationMs: number,
    recalibrationNeeded: boolean,
  ): IntentEvent {
    if (recalibrationNeeded) {
      return { kind, timestampMs, holdDurationMs, recalibrationNeeded: true };
    }
    return { kind, timestampMs, holdDurationMs };
  }

  /**
   * Resets all in-progress hold state and clears the refractory period so the
   * next sample is treated as a fresh start.
   */
  reset(): void {
    this.state = {
      holdStartMs: null,
      refractoryUntilMs: 0,
      undoFired: false,
      falsePositiveWindow: [],
      recalibrationNeeded: false,
    };
  }

  /**
   * Records whether the last SELECT was intentional. When more than 10% of the
   * last 20 selections were false positives, sets a flag that will be attached to
   * the next emitted `IntentEvent`.
   *
   * @param intentional - `true` if the user confirmed the selection was correct.
   */
  confirmSelection(intentional: boolean): void {
    this.state.falsePositiveWindow.push(intentional);
    if (this.state.falsePositiveWindow.length > 20) {
      this.state.falsePositiveWindow.shift();
    }
    const fp = this.state.falsePositiveWindow.filter((x) => !x).length;
    const fpRate = fp / this.state.falsePositiveWindow.length;
    if (fpRate > 0.1) {
      this.state.recalibrationNeeded = true;
    }
  }

  /** Exposes current state for testing and serialization. */
  getState(): Readonly<ProcessorState> {
    return this.state;
  }
}
