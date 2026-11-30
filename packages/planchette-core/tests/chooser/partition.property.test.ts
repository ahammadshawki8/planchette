import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { partition } from '../../src/chooser/partition.js';
import type { Candidate } from '../../src/chooser/types.js';

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

const candidateArb: fc.Arbitrary<Candidate> = fc.record({
  id: fc.uuid(),
  label: fc.string({ minLength: 1, maxLength: 20 }),
  kind: fc.constantFrom('char' as const, 'word' as const, 'phrase' as const, 'control' as const),
  score: fc.oneof(fc.double({ min: 0, max: 1000, noNaN: true }), fc.constant(0)),
});

const candidateListArb = fc.array(candidateArb, { minLength: 1, maxLength: 40 }).chain((cands) => {
  // Ensure unique IDs within the array.
  const unique = Array.from(new Map(cands.map((c) => [c.id, c])).values());
  return fc.constant<Candidate[]>(
    unique.length > 0 ? unique : [{ id: 'x', label: 'x', kind: 'char', score: 1 }],
  );
});

const kArb = fc.integer({ min: 1, max: 4 });

// ---------------------------------------------------------------------------
// P-CHO-4: Group masses sum to 1 (for any list with at least one positive score)
// ---------------------------------------------------------------------------

describe('partition() property tests', () => {
  it('P-CHO-4: group masses sum to 1 when at least one candidate has a positive score', () => {
    fc.assert(
      fc.property(
        candidateListArb.filter((cs) => cs.some((c) => c.score > 0)),
        kArb,
        (candidates, k) => {
          const groups = partition(candidates, k);
          const totalMass = groups.reduce((s, g) => s + g.mass, 0);
          return Math.abs(totalMass - 1.0) < 1e-9;
        },
      ),
    );
  });

  it('P-CHO-4b: group masses sum to 1 when all scores are 0 (equal weight)', () => {
    fc.assert(
      fc.property(
        fc
          .array(
            fc.record({
              id: fc.uuid(),
              label: fc.string({ minLength: 1, maxLength: 10 }),
              kind: fc.constant('char' as const),
              score: fc.constant(0),
            }),
            { minLength: 1, maxLength: 20 },
          )
          .chain((cs) => {
            const unique = Array.from(new Map(cs.map((c) => [c.id, c])).values());
            return fc.constant<Candidate[]>(
              unique.length > 0 ? unique : [{ id: 'x', label: 'x', kind: 'char', score: 0 }],
            );
          }),
        kArb,
        (candidates, k) => {
          const groups = partition(candidates, k);
          const totalMass = groups.reduce((s, g) => s + g.mass, 0);
          return Math.abs(totalMass - 1.0) < 1e-9;
        },
      ),
    );
  });

  // -------------------------------------------------------------------------
  // P-CHO-5: No empty groups
  // -------------------------------------------------------------------------

  it('P-CHO-5: no group is empty', () => {
    fc.assert(
      fc.property(candidateListArb, kArb, (candidates, k) => {
        const groups = partition(candidates, k);
        return groups.every((g) => g.candidates.length > 0);
      }),
    );
  });

  // -------------------------------------------------------------------------
  // P-CHO-6: Deterministic partition
  // -------------------------------------------------------------------------

  it('P-CHO-6: same input always produces the same partition', () => {
    fc.assert(
      fc.property(candidateListArb, kArb, (candidates, k) => {
        const groups1 = partition(candidates, k);
        const groups2 = partition(candidates, k);

        const serialize = (gs: ReturnType<typeof partition>) =>
          JSON.stringify(gs.map((g) => g.candidates.map((c) => c.id).sort()));

        return serialize(groups1) === serialize(groups2);
      }),
    );
  });

  // -------------------------------------------------------------------------
  // All candidates appear exactly once
  // -------------------------------------------------------------------------

  it('every candidate appears in exactly one group', () => {
    fc.assert(
      fc.property(candidateListArb, kArb, (candidates, k) => {
        const groups = partition(candidates, k);
        const seen = new Set<string>();
        for (const g of groups) {
          for (const c of g.candidates) {
            if (seen.has(c.id)) return false;
            seen.add(c.id);
          }
        }
        return seen.size === candidates.length;
      }),
    );
  });

  // -------------------------------------------------------------------------
  // Groups are ordered by descending mass
  // -------------------------------------------------------------------------

  it('groups are ordered by descending mass', () => {
    fc.assert(
      fc.property(candidateListArb, kArb, (candidates, k) => {
        const groups = partition(candidates, k);
        for (let i = 1; i < groups.length; i++) {
          const prev = groups[i - 1];
          const curr = groups[i];
          if (prev !== undefined && curr !== undefined) {
            if (prev.mass < curr.mass - 1e-12) return false;
          }
        }
        return true;
      }),
    );
  });

  // -------------------------------------------------------------------------
  // k is clamped: number of groups <= candidates.length
  // -------------------------------------------------------------------------

  it('number of groups never exceeds candidate count', () => {
    fc.assert(
      fc.property(candidateListArb, kArb, (candidates, k) => {
        const groups = partition(candidates, k);
        return groups.length <= candidates.length;
      }),
    );
  });
});
