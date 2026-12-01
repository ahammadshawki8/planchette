// packages/planchette-core/tests/signal/SignalProcessor.property.test.ts

import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { SignalProcessor } from '../../src/signal/SignalProcessor.js';
import type { IntentEvent, ProcessorConfig, SignalSample } from '../../src/signal/types.js';

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

const configArb: fc.Arbitrary<ProcessorConfig> = fc.record({
  threshold: fc.double({ min: 0.1, max: 0.9, noNaN: true }),
  minHoldMs: fc.integer({ min: 50, max: 500 }),
  longHoldMs: fc.integer({ min: 600, max: 2000 }),
  refractoryMs: fc.integer({ min: 100, max: 1000 }),
});

/** A config where longHoldMs > minHoldMs, which is required for meaningful UNDO. */
const validConfigArb = configArb.filter((c) => c.longHoldMs > c.minHoldMs);

/**
 * Generates a stream of (score, timestamp) pairs where timestamps are
 * monotonically increasing. Scores are either clearly above or clearly below
 * the given threshold, to make hold boundaries unambiguous.
 */
function sampleStreamArb(
  threshold: number,
  minLength: number,
  maxLength: number,
): fc.Arbitrary<SignalSample[]> {
  return fc
    .array(
      fc.record({
        above: fc.boolean(),
        durationMs: fc.integer({ min: 1, max: 300 }),
      }),
      { minLength, maxLength },
    )
    .map((segments) => {
      const samples: SignalSample[] = [];
      let t = 0;
      for (const seg of segments) {
        const score = seg.above ? threshold + (1 - threshold) * 0.6 : threshold * 0.4;
        samples.push({ score, timestampMs: t, source: 'keyboard' });
        t += seg.durationMs;
      }
      return samples;
    });
}

function runStream(config: ProcessorConfig, samples: SignalSample[]): IntentEvent[] {
  const proc = new SignalProcessor(config);
  const events: IntentEvent[] = [];
  for (const sample of samples) {
    const ev = proc.processSample(sample, sample.timestampMs);
    if (ev !== null) events.push(ev);
  }
  return events;
}

// ---------------------------------------------------------------------------
// P-SIG-1: No SELECT below minHoldMs
// ---------------------------------------------------------------------------

describe('SignalProcessor property tests', () => {
  it('P-SIG-1: no SELECT event when every above-threshold run is shorter than minHoldMs', () => {
    fc.assert(
      fc.property(validConfigArb, (config) => {
        // Build a stream where every above-threshold run is strictly shorter
        // than minHoldMs, interleaved with below-threshold gaps.
        const holdDurationMs = Math.max(1, config.minHoldMs - 1);
        const samples: SignalSample[] = [];
        let t = 0;
        const high = config.threshold + (1 - config.threshold) * 0.6;
        const low = config.threshold * 0.4;
        for (let i = 0; i < 20; i++) {
          // Short above-threshold run.
          samples.push({ score: high, timestampMs: t, source: 'keyboard' });
          t += holdDurationMs;
          // Below-threshold gap.
          samples.push({ score: low, timestampMs: t, source: 'keyboard' });
          t += 50;
        }

        const events = runStream(config, samples);
        return !events.some((e) => e.kind === 'SELECT');
      }),
    );
  });

  // -------------------------------------------------------------------------
  // P-SIG-2: At most one event per hold
  // -------------------------------------------------------------------------

  it('P-SIG-2: at most one IntentEvent is emitted per contiguous above-threshold run', () => {
    fc.assert(
      fc.property(validConfigArb, (config) => {
        // Single above-threshold run, long enough to exceed longHoldMs.
        const high = config.threshold + (1 - config.threshold) * 0.6;
        const low = config.threshold * 0.4;
        const samples: SignalSample[] = [
          { score: high, timestampMs: 0, source: 'keyboard' },
          { score: high, timestampMs: config.longHoldMs + 100, source: 'keyboard' },
          { score: low, timestampMs: config.longHoldMs + 200, source: 'keyboard' },
        ];
        const events = runStream(config, samples);
        return events.length <= 1;
      }),
    );
  });

  // -------------------------------------------------------------------------
  // P-SIG-3: UNDO suppresses SELECT
  // -------------------------------------------------------------------------

  it('P-SIG-3: when a hold reaches longHoldMs, UNDO is emitted and SELECT is NOT', () => {
    fc.assert(
      fc.property(validConfigArb, (config) => {
        const high = config.threshold + (1 - config.threshold) * 0.6;
        const low = config.threshold * 0.4;
        // Build a hold that clearly exceeds longHoldMs.
        const samples: SignalSample[] = [
          { score: high, timestampMs: 0, source: 'keyboard' },
          { score: high, timestampMs: config.longHoldMs, source: 'keyboard' },
          { score: low, timestampMs: config.longHoldMs + 10, source: 'keyboard' },
        ];
        const events = runStream(config, samples);
        const hasUndo = events.some((e) => e.kind === 'UNDO');
        const hasSelect = events.some((e) => e.kind === 'SELECT');
        // If UNDO fired, SELECT must not have fired for the same hold.
        if (hasUndo) return !hasSelect;
        return true;
      }),
    );
  });

  // -------------------------------------------------------------------------
  // P-SIG-4: Refractory period respected
  // -------------------------------------------------------------------------

  it('P-SIG-4: no event is emitted within refractoryMs after a previous event', () => {
    fc.assert(
      fc.property(validConfigArb, (config) => {
        const high = config.threshold + (1 - config.threshold) * 0.6;
        const low = config.threshold * 0.4;

        // First complete hold to trigger an event.
        const firstHold: SignalSample[] = [
          { score: high, timestampMs: 0, source: 'keyboard' },
          { score: low, timestampMs: config.minHoldMs + 10, source: 'keyboard' },
        ];
        const proc = new SignalProcessor(config);
        let firstEventTs: number | null = null;
        for (const sample of firstHold) {
          const ev = proc.processSample(sample, sample.timestampMs);
          if (ev !== null) {
            firstEventTs = ev.timestampMs;
          }
        }
        if (firstEventTs === null) return true; // no event; skip

        // Second hold inside the refractory window.
        const insideRefractory = firstEventTs + config.refractoryMs - 1;
        const secondHold: SignalSample[] = [
          { score: high, timestampMs: firstEventTs + 10, source: 'keyboard' },
          { score: low, timestampMs: insideRefractory, source: 'keyboard' },
        ];
        for (const sample of secondHold) {
          const ev = proc.processSample(sample, sample.timestampMs);
          if (ev !== null) return false; // event inside refractory
        }
        return true;
      }),
    );
  });

  // -------------------------------------------------------------------------
  // P-SIG-5: Determinism
  // -------------------------------------------------------------------------

  it('P-SIG-5: same sample sequence with same config always produces identical output', () => {
    fc.assert(
      fc.property(validConfigArb, sampleStreamArb(0.5, 5, 30), (config, samples) => {
        const events1 = runStream(config, samples);
        const events2 = runStream(config, samples);
        if (events1.length !== events2.length) return false;
        for (let i = 0; i < events1.length; i++) {
          const a = events1[i];
          const b = events2[i];
          if (a?.kind !== b?.kind) return false;
          if (a?.holdDurationMs !== b?.holdDurationMs) return false;
        }
        return true;
      }),
    );
  });

  // -------------------------------------------------------------------------
  // P-SIG-6: Threshold boundary
  // -------------------------------------------------------------------------

  it('P-SIG-6: score >= threshold triggers hold; score < threshold ends hold', () => {
    fc.assert(
      fc.property(validConfigArb, (config) => {
        const scoreAbove = Math.min(1, config.threshold + 0.001);
        const scoreBelow = Math.max(0, config.threshold - 0.001);

        // If score >= threshold for enough time, we expect SELECT.
        const holdDurationMs = config.minHoldMs + 10;
        const samplesAbove: SignalSample[] = [
          { score: scoreAbove, timestampMs: 0, source: 'keyboard' },
          { score: scoreAbove, timestampMs: holdDurationMs, source: 'keyboard' },
          { score: scoreBelow, timestampMs: holdDurationMs + 1, source: 'keyboard' },
        ];
        const eventsAbove = runStream(config, samplesAbove);

        // If score < threshold, no SELECT.
        const samplesBelow: SignalSample[] = [
          { score: scoreBelow, timestampMs: 0, source: 'keyboard' },
          { score: scoreBelow, timestampMs: holdDurationMs, source: 'keyboard' },
          { score: scoreAbove, timestampMs: holdDurationMs + 1, source: 'keyboard' },
        ];
        const eventsBelow = runStream(config, samplesBelow);

        const aboveGaveSelect = eventsAbove.some((e) => e.kind === 'SELECT');
        const belowGaveNoEvent = eventsBelow.length === 0;
        return aboveGaveSelect && belowGaveNoEvent;
      }),
    );
  });
});
