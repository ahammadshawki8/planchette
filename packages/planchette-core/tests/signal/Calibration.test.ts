// packages/planchette-core/tests/signal/Calibration.test.ts

import { describe, it, expect, beforeEach } from 'vitest';
import { Calibration } from '../../src/signal/Calibration.js';
import type { SignalSample } from '../../src/signal/types.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function s(score: number, timestampMs: number): SignalSample {
  return { score, timestampMs, source: 'blink' };
}

/**
 * Feeds a constant score for the given duration at a specified sample rate.
 * Returns the last CalibrationState.
 */
function feedBaseline(
  cal: Calibration,
  score: number,
  durationMs: number,
  intervalMs = 10,
): ReturnType<Calibration['processSample']> {
  let last = cal.processSample(s(score, 0));
  for (let t = intervalMs; t <= durationMs; t += intervalMs) {
    last = cal.processSample(s(score, t));
  }
  return last;
}

// ---------------------------------------------------------------------------
// Phase 1: baseline statistics
// ---------------------------------------------------------------------------

describe('Calibration - baseline phase', () => {
  it('transitions to blinks phase after baselineDurationMs', () => {
    const cal = new Calibration({ baselineDurationMs: 1000, blinkCount: 3 });
    const state = feedBaseline(cal, 0.1, 1050);
    expect(state.phase).toBe('blinks');
  });

  it('stays in baseline phase before duration elapses', () => {
    const cal = new Calibration({ baselineDurationMs: 2000, blinkCount: 3 });
    const state = feedBaseline(cal, 0.1, 500);
    // Not idle (started), not yet blinks.
    expect(['idle', 'baseline']).toContain(state.phase);
  });
});

// ---------------------------------------------------------------------------
// Phase 2 + 3: blinks and result computation
// ---------------------------------------------------------------------------

describe('Calibration - blink detection and result', () => {
  let cal: Calibration;

  // Baseline: open-eye score = 0.1 for 2100 ms.
  // Blink: score spikes to 0.8 for 50 ms, then returns to 0.1.
  // Expected: baselineMean ~ 0.1, blinkEntryThreshold ~ 0.1 + 2*0 = 0.1
  // (zero std dev when all baseline samples are the same -> any score > 0.1 is a blink)

  beforeEach(() => {
    cal = new Calibration({ baselineDurationMs: 2000, blinkCount: 3 });
  });

  function completeCalibration(c: Calibration): ReturnType<Calibration['processSample']> {
    // Baseline: constant 0.1 for 2100 ms.
    let t = 0;
    c.processSample(s(0.1, t));
    t = 10;
    let state = c.processSample(s(0.1, t));
    for (t = 20; t <= 2100; t += 10) {
      state = c.processSample(s(0.1, t));
    }
    // Three blinks: each spike to 0.9 for 50 ms, then back to 0.1.
    for (let b = 0; b < 3; b++) {
      for (let dt = 0; dt <= 50; dt += 10) {
        c.processSample(s(0.9, t));
        t += 10;
      }
      // Falling edge.
      state = c.processSample(s(0.1, t));
      t += 10;
    }
    return state;
  }

  it('reaches done phase after 3 deliberate blinks', () => {
    const state = completeCalibration(cal);
    expect(state.phase).toBe('done');
  });

  it('records exactly 3 blink peaks', () => {
    const state = completeCalibration(cal);
    expect(state.blinkPeaksCollected).toBe(3);
  });

  it('computes threshold as midpoint between baselineMean and closedEyeMean', () => {
    completeCalibration(cal);
    const result = cal.getResult();
    expect(result).not.toBeNull();
    if (result === null) return;
    const expected = (result.baselineMean + result.closedEyeMean) / 2;
    expect(result.threshold).toBeCloseTo(expected, 10);
  });

  it('baselineMean is close to 0.1 (all baseline samples are 0.1)', () => {
    completeCalibration(cal);
    const result = cal.getResult();
    expect(result?.baselineMean).toBeCloseTo(0.1, 2);
  });

  it('closedEyeMean is close to 0.9 (all blink peaks are 0.9)', () => {
    completeCalibration(cal);
    const result = cal.getResult();
    expect(result?.closedEyeMean).toBeCloseTo(0.9, 2);
  });

  it('confidence is > 0 when distributions are well-separated', () => {
    completeCalibration(cal);
    const result = cal.getResult();
    expect(result?.confidence).toBeGreaterThan(0);
  });

  it('confidence is clamped to [0, 1]', () => {
    completeCalibration(cal);
    const result = cal.getResult();
    expect(result?.confidence).toBeGreaterThanOrEqual(0);
    expect(result?.confidence).toBeLessThanOrEqual(1);
  });
});

// ---------------------------------------------------------------------------
// failWithTimeout
// ---------------------------------------------------------------------------

describe('Calibration - failWithTimeout()', () => {
  it('transitions to error phase with confidence 0', () => {
    const cal = new Calibration({ baselineDurationMs: 2000, blinkCount: 3 });
    // Complete baseline.
    let t = 0;
    for (; t <= 2100; t += 10) {
      cal.processSample(s(0.1, t));
    }
    // Only one blink, then timeout.
    for (let dt = 0; dt <= 50; dt += 10) {
      cal.processSample(s(0.9, t));
      t += 10;
    }
    cal.processSample(s(0.1, t));

    cal.failWithTimeout();
    const state = cal.getCalibrationState();
    expect(state.phase).toBe('error');
    expect(state.result?.confidence).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// serialize / deserialize round-trip
// ---------------------------------------------------------------------------

describe('Calibration - serialize / deserialize', () => {
  it('round-trips a completed calibration result', () => {
    const cal = new Calibration({ baselineDurationMs: 2000, blinkCount: 3 });
    let t = 0;
    cal.processSample(s(0.1, t));
    for (t = 10; t <= 2100; t += 10) {
      cal.processSample(s(0.1, t));
    }
    for (let b = 0; b < 3; b++) {
      for (let dt = 0; dt <= 50; dt += 10) {
        cal.processSample(s(0.9, t));
        t += 10;
      }
      cal.processSample(s(0.1, t));
      t += 10;
    }

    const serialized = cal.serialize();
    const restored = Calibration.deserialize(serialized);
    const original = cal.getResult();
    expect(original).not.toBeNull();
    if (original === null) return;
    expect(restored.threshold).toBeCloseTo(original.threshold, 10);
    expect(restored.baselineMean).toBeCloseTo(original.baselineMean, 10);
    expect(restored.closedEyeMean).toBeCloseTo(original.closedEyeMean, 10);
    expect(restored.confidence).toBeCloseTo(original.confidence, 10);
  });

  it('throws when deserializing a missing field', () => {
    expect(() =>
      Calibration.deserialize({ threshold: 0.5, baselineMean: 0.1, closedEyeMean: 0.9 }),
    ).toThrow();
  });

  it('throws when serializing before calibration is complete', () => {
    const cal = new Calibration();
    expect(() => cal.serialize()).toThrow();
  });
});
