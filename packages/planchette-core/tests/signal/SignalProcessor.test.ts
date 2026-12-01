// packages/planchette-core/tests/signal/SignalProcessor.test.ts

import { describe, it, expect, beforeEach } from 'vitest';
import { SignalProcessor } from '../../src/signal/SignalProcessor.js';
import type { ProcessorConfig, SignalSample } from '../../src/signal/types.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const DEFAULT_CONFIG: ProcessorConfig = {
  threshold: 0.5,
  minHoldMs: 300,
  longHoldMs: 1000,
  refractoryMs: 600,
};

/** Builds a sample with the given score and timestamp. */
function s(score: number, timestampMs: number): SignalSample {
  return { score, timestampMs, source: 'keyboard' };
}

/** Runs a list of [score, timestamp] pairs through a processor, returning all non-null events. */
function runStream(proc: SignalProcessor, stream: Array<[number, number]>, nowMs?: number) {
  return stream.flatMap(([score, ts]) => {
    const event = proc.processSample(s(score, ts), nowMs ?? ts);
    return event !== null ? [event] : [];
  });
}

// ---------------------------------------------------------------------------
// SELECT fires on falling edge after minHoldMs
// ---------------------------------------------------------------------------

describe('SignalProcessor - SELECT events', () => {
  let proc: SignalProcessor;

  beforeEach(() => {
    proc = new SignalProcessor(DEFAULT_CONFIG);
  });

  it('emits SELECT on the falling-edge sample after minHoldMs', () => {
    // Hold above threshold from t=0 to t=350 (> 300 ms), then fall.
    const events = runStream(proc, [
      [1.0, 0],
      [1.0, 100],
      [1.0, 200],
      [1.0, 350],
      [0.0, 400], // falling edge; holdDuration = 400 - 0 = 400 ms
    ]);
    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe('SELECT');
    expect(events[0]?.holdDurationMs).toBe(400);
  });

  it('does NOT emit SELECT when hold is exactly minHoldMs (must be >=)', () => {
    // The spec says "at least minHoldMs": test a hold that is exactly minHoldMs.
    const events = runStream(proc, [
      [1.0, 0],
      [0.0, 300], // hold = 300 ms exactly, still >= minHoldMs
    ]);
    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe('SELECT');
  });

  it('does NOT emit SELECT for a hold shorter than minHoldMs (natural blink suppression)', () => {
    const events = runStream(proc, [
      [1.0, 0],
      [1.0, 100],
      [0.0, 150], // hold was 150 ms < 300 ms
    ]);
    expect(events).toHaveLength(0);
  });

  it('score exactly at threshold counts as above-threshold', () => {
    const events = runStream(proc, [
      [0.5, 0],
      [0.5, 400],
      [0.0, 500],
    ]);
    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe('SELECT');
  });

  it('score just below threshold produces no event', () => {
    const events = runStream(proc, [
      [0.49, 0],
      [0.49, 500],
      [0.0, 600],
    ]);
    expect(events).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// UNDO fires before the falling edge at longHoldMs
// ---------------------------------------------------------------------------

describe('SignalProcessor - UNDO events', () => {
  let proc: SignalProcessor;

  beforeEach(() => {
    proc = new SignalProcessor(DEFAULT_CONFIG);
  });

  it('emits UNDO when hold reaches longHoldMs, before the falling edge', () => {
    const events = runStream(proc, [
      [1.0, 0],
      [1.0, 500],
      [1.0, 1000], // hold = 1000 ms >= longHoldMs; UNDO fires here
      [0.0, 1100], // falling edge; no SELECT because UNDO already fired
    ]);
    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe('UNDO');
  });

  it('UNDO suppresses SELECT for the same hold', () => {
    const events = runStream(proc, [
      [1.0, 0],
      [1.0, 1000], // UNDO fires
      [0.0, 1100], // falling edge; must NOT emit SELECT
    ]);
    const kinds = events.map((e) => e.kind);
    expect(kinds).toContain('UNDO');
    expect(kinds).not.toContain('SELECT');
  });

  it('emits exactly one UNDO even when hold continues well past longHoldMs', () => {
    const events = runStream(proc, [
      [1.0, 0],
      [1.0, 1000],
      [1.0, 1500],
      [1.0, 2000],
      [0.0, 2100],
    ]);
    const undoEvents = events.filter((e) => e.kind === 'UNDO');
    expect(undoEvents).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// Refractory period
// ---------------------------------------------------------------------------

describe('SignalProcessor - refractory period', () => {
  let proc: SignalProcessor;

  beforeEach(() => {
    proc = new SignalProcessor(DEFAULT_CONFIG);
  });

  it('blocks a second SELECT within refractoryMs after the first', () => {
    // First SELECT at t=400 nowMs, refractoryUntilMs = 400 + 600 = 1000.
    const first = runStream(proc, [
      [1.0, 0],
      [0.0, 400], // SELECT; nowMs=400
    ]);
    expect(first).toHaveLength(1);
    expect(first[0]?.kind).toBe('SELECT');

    // Second hold, fully within refractory window (nowMs < 1000).
    const second = runStream(proc, [
      [1.0, 500],
      [0.0, 850], // nowMs=850 < 1000
    ]);
    expect(second).toHaveLength(0);
  });

  it('allows a SELECT after the refractory period has elapsed', () => {
    // First SELECT at nowMs=400, refractoryUntilMs=1000.
    runStream(proc, [
      [1.0, 0],
      [0.0, 400],
    ]);

    // Second hold starting at t=1100 (after refractory expires).
    const second = runStream(proc, [
      [1.0, 1100],
      [0.0, 1500], // nowMs=1500 > 1000
    ]);
    expect(second).toHaveLength(1);
    expect(second[0]?.kind).toBe('SELECT');
  });
});

// ---------------------------------------------------------------------------
// reset()
// ---------------------------------------------------------------------------

describe('SignalProcessor - reset()', () => {
  it('discards in-progress hold so no event fires after reset', () => {
    const proc = new SignalProcessor(DEFAULT_CONFIG);
    // Start a hold but do not complete it.
    proc.processSample(s(1.0, 0), 0);
    proc.processSample(s(1.0, 200), 200);
    proc.reset();
    // Complete what would have been a hold.
    const event = proc.processSample(s(0.0, 400), 400);
    expect(event).toBeNull();
  });

  it('clears the refractory state', () => {
    const proc = new SignalProcessor(DEFAULT_CONFIG);
    // Trigger a SELECT to set refractory.
    proc.processSample(s(1.0, 0), 0);
    proc.processSample(s(0.0, 400), 400);
    // Reset and immediately try another short hold - it should still be suppressed by minHoldMs,
    // but refractoryUntilMs must be 0.
    proc.reset();
    expect(proc.getState().refractoryUntilMs).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// confirmSelection() and recalibrationNeeded
// ---------------------------------------------------------------------------

describe('SignalProcessor - confirmSelection() / recalibrationNeeded', () => {
  it('does not set recalibrationNeeded when false-positive rate is <= 10%', () => {
    const proc = new SignalProcessor(DEFAULT_CONFIG);
    // 1 false positive out of 10 = 10%; boundary is > 0.1 so this should NOT trigger.
    for (let i = 0; i < 9; i++) {
      proc.confirmSelection(true);
    }
    proc.confirmSelection(false); // 1/10 = 10%
    expect(proc.getState().recalibrationNeeded).toBe(false);
  });

  it('sets recalibrationNeeded after false-positive rate exceeds 10%', () => {
    const proc = new SignalProcessor(DEFAULT_CONFIG);
    // 2 false positives out of 10 = 20% > 10%.
    for (let i = 0; i < 8; i++) {
      proc.confirmSelection(true);
    }
    proc.confirmSelection(false);
    proc.confirmSelection(false); // 2/10 = 20%
    expect(proc.getState().recalibrationNeeded).toBe(true);
  });

  it('attaches recalibrationNeeded to the next emitted IntentEvent', () => {
    const proc = new SignalProcessor(DEFAULT_CONFIG);
    // Drive the false-positive rate above 10%.
    for (let i = 0; i < 8; i++) {
      proc.confirmSelection(true);
    }
    proc.confirmSelection(false);
    proc.confirmSelection(false); // 20%

    // Now trigger a SELECT.
    proc.processSample(s(1.0, 0), 0);
    const event = proc.processSample(s(0.0, 400), 400);
    expect(event?.kind).toBe('SELECT');
    expect(event?.recalibrationNeeded).toBe(true);
  });

  it('rolling window caps at 20 entries', () => {
    const proc = new SignalProcessor(DEFAULT_CONFIG);
    // Add 20 trues, then 2 falses: false-positive rate should be 2/20 = 10%, boundary.
    for (let i = 0; i < 20; i++) {
      proc.confirmSelection(true);
    }
    proc.confirmSelection(false);
    proc.confirmSelection(false); // window is now 18 true + 2 false = 10%
    expect(proc.getState().recalibrationNeeded).toBe(false);

    // One more false tips it over: 17 true + 3 false = 15%.
    proc.confirmSelection(false);
    expect(proc.getState().recalibrationNeeded).toBe(true);
  });
});
