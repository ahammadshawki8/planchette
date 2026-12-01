// packages/planchette-core/tests/predictor/NgramModel.property.test.ts

import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { NgramModel, trainNgramModel } from '../../src/predictor/NgramModel.js';
import { INLINE_CORPUS } from './NgramModel.test.js';

// ---------------------------------------------------------------------------
// Shared model (trained once; reused across all property checks).
// ---------------------------------------------------------------------------

const sharedData = trainNgramModel(INLINE_CORPUS, 3);

function freshModel(): NgramModel {
  const model = new NgramModel();
  model.load(sharedData);
  return model;
}

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

/** Strings drawn from the alphabet (and some outside it, for robustness). */
const contextArb = fc.oneof(
  fc.string({ minLength: 0, maxLength: 8 }),
  fc.string({ unit: fc.constantFrom(...sharedData.alphabet), minLength: 0, maxLength: 6 }),
);

// ---------------------------------------------------------------------------
// P-PRE-3: Full-alphabet coverage
// ---------------------------------------------------------------------------

describe('NgramModel property tests', () => {
  it('P-PRE-3: query assigns positive probability to every alphabet character for any context', () => {
    const model = freshModel();
    fc.assert(
      fc.property(contextArb, (context) => {
        const dist = model.query(context);
        for (const ch of sharedData.alphabet) {
          const p = dist.get(ch) ?? 0;
          if (p <= 0) return false;
        }
        return true;
      }),
      { numRuns: 300 },
    );
  });

  it('scores sum to 1 within 1e-9 for any context', () => {
    const model = freshModel();
    fc.assert(
      fc.property(contextArb, (context) => {
        const dist = model.query(context);
        const sum = Array.from(dist.values()).reduce((s, v) => s + v, 0);
        return Math.abs(sum - 1) < 1e-9;
      }),
      { numRuns: 300 },
    );
  });

  it('no score is NaN or negative for any context', () => {
    const model = freshModel();
    fc.assert(
      fc.property(contextArb, (context) => {
        const dist = model.query(context);
        for (const [, score] of dist) {
          if (!Number.isFinite(score) || score < 0) return false;
        }
        return true;
      }),
      { numRuns: 300 },
    );
  });

  it('result is deterministic for the same context', () => {
    const model = freshModel();
    fc.assert(
      fc.property(contextArb, (context) => {
        const d1 = model.query(context);
        const d2 = model.query(context);
        const keys1 = [...d1.keys()].sort();
        const keys2 = [...d2.keys()].sort();
        if (JSON.stringify(keys1) !== JSON.stringify(keys2)) return false;
        for (const ch of keys1) {
          if (Math.abs((d1.get(ch) ?? 0) - (d2.get(ch) ?? 0)) > 1e-12) return false;
        }
        return true;
      }),
      { numRuns: 200 },
    );
  });
});
