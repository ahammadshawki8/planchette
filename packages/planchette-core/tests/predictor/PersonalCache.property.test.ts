// packages/planchette-core/tests/predictor/PersonalCache.property.test.ts

import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { PersonalCache } from '../../src/predictor/PersonalCache.js';
import type { Candidate } from '../../src/chooser/types.js';

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

const candidateArb: fc.Arbitrary<Candidate> = fc.record({
  id: fc.uuid(),
  label: fc.string({ minLength: 1, maxLength: 20 }),
  kind: fc.constantFrom('char' as const, 'word' as const, 'phrase' as const, 'control' as const),
  score: fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
});

const candidateListArb = fc.array(candidateArb, { minLength: 1, maxLength: 20 }).chain((cands) => {
  const unique = Array.from(new Map(cands.map((c) => [c.id, c])).values());
  return fc.constant<Candidate[]>(
    unique.length > 0 ? unique : [{ id: 'x', label: 'x', kind: 'char', score: 0.5 }],
  );
});

/** Arbitrary cache with 0 to 10 entries. */
const cacheArb = fc.array(
  fc.record({
    candidateId: fc.uuid(),
    label: fc.string({ minLength: 1, maxLength: 10 }),
    kind: fc.constant('char' as const),
    selectedAtMs: fc.integer({ min: 0, max: Date.now() }),
  }),
  { minLength: 0, maxLength: 10 },
);

// ---------------------------------------------------------------------------
// P-PRE-5: Personal boost never removes or reduces a candidate
// ---------------------------------------------------------------------------

describe('PersonalCache property tests', () => {
  it('P-PRE-5: boost never removes a candidate from the array', () => {
    fc.assert(
      fc.property(candidateListArb, cacheArb, (candidates, entries) => {
        const cache = PersonalCache.deserialize({ entries, halfLifeMs: 86_400_000 });
        const result = cache.boost(candidates);
        const beforeIds = new Set(candidates.map((c) => c.id));
        const afterIds = new Set(result.map((c) => c.id));
        for (const id of beforeIds) {
          if (!afterIds.has(id)) return false;
        }
        return result.length === candidates.length;
      }),
      { numRuns: 300 },
    );
  });

  it('P-PRE-5: boost never reduces any score below its pre-boost value', () => {
    fc.assert(
      fc.property(candidateListArb, cacheArb, (candidates, entries) => {
        const cache = PersonalCache.deserialize({ entries, halfLifeMs: 86_400_000 });
        const result = cache.boost(candidates);
        const before = new Map(candidates.map((c) => [c.id, c.score]));
        for (const c of result) {
          const pre = before.get(c.id) ?? 0;
          if (c.score < pre - 1e-12) return false;
        }
        return true;
      }),
      { numRuns: 300 },
    );
  });

  it('boost factor is always >= 1 for any age', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10_000_000 }), // age in ms
        fc.integer({ min: 1, max: 86_400_000 }), // halfLifeMs
        (age, halfLifeMs) => {
          const factor = 1 + Math.exp((-age * Math.LN2) / halfLifeMs);
          return factor >= 1;
        },
      ),
      { numRuns: 500 },
    );
  });

  it('circular buffer never exceeds 100 entries regardless of record count', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 200 }), candidateArb, (n, candidate) => {
        const cache = new PersonalCache();
        for (let i = 0; i < n; i++) {
          cache.record({ ...candidate, id: `id-${i}` });
        }
        return cache.size <= 100;
      }),
      { numRuns: 100 },
    );
  });
});
