// packages/planchette-core/src/signal/Calibration.ts

import type {
  CalibrationConfig,
  CalibrationPhase,
  CalibrationResult,
  CalibrationState,
  SignalSample,
} from './types.js';

const DEFAULT_CALIB_CONFIG: CalibrationConfig = {
  baselineDurationMs: 2000,
  blinkCount: 3,
};

// ---------------------------------------------------------------------------
// Math helpers
// ---------------------------------------------------------------------------

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

function stdDev(values: number[], knownMean?: number): number {
  if (values.length < 2) return 0;
  const m = knownMean ?? mean(values);
  const variance = values.reduce((s, v) => s + (v - m) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

// ---------------------------------------------------------------------------
// Serialized form
// ---------------------------------------------------------------------------

interface SerializedCalibration {
  threshold: number;
  baselineMean: number;
  baselineStdDev: number;
  closedEyeMean: number;
  confidence: number;
}

// ---------------------------------------------------------------------------
// Calibration class
// ---------------------------------------------------------------------------

/**
 * Implements the two-phase calibration algorithm:
 *   Phase 1 (baseline): collect scores while eyes are open.
 *   Phase 2 (blinks):   detect and record peaks of deliberate blinks.
 *   Phase 3 (done):     compute threshold and confidence.
 *
 * The class is pure: no timers, no DOM, no async. Supply a stream of
 * `SignalSample` values by calling `processSample` repeatedly.
 */
export class Calibration {
  private readonly config: CalibrationConfig;

  // Baseline phase tracking.
  private baselineStartMs: number | null = null;
  private baselineScores: number[] = [];

  // Results from phase 1.
  private baselineMean = 0;
  private baselineStdDev = 0;
  private blinkEntryThreshold = 0;

  // Blink phase tracking.
  private blinkPeaks: number[] = [];
  private inBlink = false;
  private currentBlinkPeak = 0;

  // Public state.
  private phase: CalibrationPhase = 'idle';
  private result: CalibrationResult | null = null;

  constructor(config: Partial<CalibrationConfig> = {}) {
    this.config = { ...DEFAULT_CALIB_CONFIG, ...config };
  }

  /**
   * Feeds one sample into the calibration state machine.
   *
   * Returns the current `CalibrationState` after processing the sample.
   * Calling `start()` on the first sample is not required; pass a sample with
   * the timestamp you consider the start of baseline to begin.
   */
  processSample(sample: SignalSample): CalibrationState {
    const score = Number.isFinite(sample.score) ? clamp(sample.score, 0, 1) : 0;

    switch (this.phase) {
      case 'idle':
        this.phase = 'baseline';
        this.baselineStartMs = sample.timestampMs;
        this.baselineScores.push(score);
        break;

      case 'baseline': {
        this.baselineScores.push(score);
        const elapsed = sample.timestampMs - (this.baselineStartMs ?? sample.timestampMs);
        if (elapsed >= this.config.baselineDurationMs) {
          this.finalizeBaseline();
        }
        break;
      }

      case 'blinks': {
        this.processBlinkSample(score);
        break;
      }

      case 'done':
      case 'error':
        // No-op after terminal states.
        break;
    }

    return this.getCalibrationState();
  }

  private finalizeBaseline(): void {
    this.baselineMean = mean(this.baselineScores);
    this.baselineStdDev = stdDev(this.baselineScores, this.baselineMean);
    this.blinkEntryThreshold = this.baselineMean + 2 * this.baselineStdDev;
    this.phase = 'blinks';
  }

  private processBlinkSample(score: number): void {
    if (score > this.blinkEntryThreshold) {
      if (!this.inBlink) {
        this.inBlink = true;
        this.currentBlinkPeak = score;
      } else {
        if (score > this.currentBlinkPeak) {
          this.currentBlinkPeak = score;
        }
      }
    } else {
      if (this.inBlink) {
        // Falling edge of a blink: record peak.
        this.blinkPeaks.push(this.currentBlinkPeak);
        this.inBlink = false;
        this.currentBlinkPeak = 0;

        if (this.blinkPeaks.length >= this.config.blinkCount) {
          this.finalizeCalibration();
        }
      }
    }
  }

  private finalizeCalibration(): void {
    const peaks = this.blinkPeaks.slice(0, this.config.blinkCount);
    const closedEyeMean = mean(peaks);
    const threshold = (this.baselineMean + closedEyeMean) / 2;

    const separation = closedEyeMean - this.baselineMean;
    const spread = this.baselineStdDev + stdDev(peaks);
    const confidence = clamp(separation / Math.max(spread, 0.001), 0, 1);

    this.result = {
      threshold,
      baselineMean: this.baselineMean,
      baselineStdDev: this.baselineStdDev,
      closedEyeMean,
      confidence,
    };
    this.phase = 'done';
  }

  /**
   * Transitions directly to `error` phase with a zero-confidence result.
   * Call this when a timeout expires before enough blinks were collected.
   */
  failWithTimeout(): void {
    if (this.phase !== 'blinks') return;
    this.result = {
      threshold: this.blinkEntryThreshold > 0 ? this.blinkEntryThreshold : 0.5,
      baselineMean: this.baselineMean,
      baselineStdDev: this.baselineStdDev,
      closedEyeMean: 0,
      confidence: 0,
    };
    this.phase = 'error';
  }

  /** Returns the final `CalibrationResult`, or `null` if calibration is incomplete. */
  getResult(): CalibrationResult | null {
    return this.result;
  }

  /** Returns the current calibration state. */
  getCalibrationState(): CalibrationState {
    return {
      phase: this.phase,
      blinkPeaksCollected: this.blinkPeaks.length,
      result: this.result,
    };
  }

  /**
   * Serializes the completed calibration result to a plain JSON-compatible object
   * so it can be stored in localStorage or IndexedDB and restored later.
   *
   * @throws {Error} if calibration is not yet complete (phase !== 'done').
   */
  serialize(): SerializedCalibration {
    if (this.result === null) {
      throw new Error('Cannot serialize incomplete calibration.');
    }
    return { ...this.result };
  }

  /**
   * Deserializes a previously serialized calibration object back into a
   * `CalibrationResult`. Validates the shape but does not validate value ranges.
   *
   * @param data - The plain object returned by a previous `serialize()` call.
   * @throws {Error} if the data does not match the expected shape.
   */
  static deserialize(data: object): CalibrationResult {
    const d = data as Record<string, unknown>;
    const required: (keyof SerializedCalibration)[] = [
      'threshold',
      'baselineMean',
      'baselineStdDev',
      'closedEyeMean',
      'confidence',
    ];
    for (const key of required) {
      if (typeof d[key] !== 'number') {
        throw new Error(`CalibrationResult missing or invalid field: ${key}`);
      }
    }
    return {
      threshold: d['threshold'] as number,
      baselineMean: d['baselineMean'] as number,
      baselineStdDev: d['baselineStdDev'] as number,
      closedEyeMean: d['closedEyeMean'] as number,
      confidence: d['confidence'] as number,
    };
  }
}
