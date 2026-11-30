import { describe, it, expect } from 'vitest';
import { partition } from '../../src/chooser/partition.js';
import type { Candidate } from '../../src/chooser/types.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function cand(id: string, label: string, score: number): Candidate {
  return { id, label, kind: 'char', score };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('partition()', () => {
  it('splits 4 candidates into 2 groups', () => {
    const candidates = [cand('a', 'A', 4), cand('b', 'B', 3), cand('c', 'C', 2), cand('d', 'D', 1)];
    const groups = partition(candidates, 2);
    expect(groups).toHaveLength(2);
    const total = groups.reduce((s, g) => s + g.candidates.length, 0);
    expect(total).toBe(4);
  });

  it('orders groups by descending mass', () => {
    const candidates = [
      cand('a', 'A', 10),
      cand('b', 'B', 1),
      cand('c', 'C', 1),
      cand('d', 'D', 1),
    ];
    const groups = partition(candidates, 2);
    for (let i = 1; i < groups.length; i++) {
      const prev = groups[i - 1];
      const curr = groups[i];
      if (prev !== undefined && curr !== undefined) {
        expect(prev.mass).toBeGreaterThanOrEqual(curr.mass);
      }
    }
  });

  it('produces no empty groups', () => {
    const candidates = [cand('a', 'A', 1), cand('b', 'B', 1), cand('c', 'C', 1)];
    const groups = partition(candidates, 3);
    for (const g of groups) {
      expect(g.candidates.length).toBeGreaterThan(0);
    }
  });

  it('every candidate appears in exactly one group', () => {
    const candidates = [cand('a', 'A', 5), cand('b', 'B', 3), cand('c', 'C', 2), cand('d', 'D', 1)];
    const groups = partition(candidates, 2);
    const seen = new Set<string>();
    for (const g of groups) {
      for (const c of g.candidates) {
        expect(seen.has(c.id)).toBe(false);
        seen.add(c.id);
      }
    }
    expect(seen.size).toBe(4);
  });

  it('reduces k when k > candidate count', () => {
    const candidates = [cand('a', 'A', 1), cand('b', 'B', 1)];
    // k=4 with only 2 candidates: must produce at most 2 groups.
    const groups = partition(candidates, 4);
    expect(groups.length).toBeLessThanOrEqual(2);
    for (const g of groups) {
      expect(g.candidates.length).toBeGreaterThan(0);
    }
  });

  it('uses lexicographic tiebreak for equal scores (deterministic)', () => {
    const base = [cand('z', 'Z', 1), cand('a', 'A', 1), cand('m', 'M', 1)];
    const shuffled = [base[2]!, base[0]!, base[1]!];
    const groups1 = partition(base, 2);
    const groups2 = partition(shuffled, 2);

    const normalize = (gs: ReturnType<typeof partition>) =>
      gs.map((g) =>
        g.candidates
          .map((c) => c.id)
          .sort()
          .join(','),
      );
    expect(normalize(groups1)).toEqual(normalize(groups2));
  });

  it('handles a single candidate', () => {
    const groups = partition([cand('a', 'A', 1)], 2);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.candidates).toHaveLength(1);
  });

  it('k = 1 produces one group containing all candidates (linear scan)', () => {
    const candidates = [cand('a', 'A', 3), cand('b', 'B', 2), cand('c', 'C', 1)];
    const groups = partition(candidates, 1);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.candidates).toHaveLength(3);
  });

  it('normalizes scores so group masses sum to 1', () => {
    const candidates = [cand('a', 'A', 10), cand('b', 'B', 20), cand('c', 'C', 30)];
    const groups = partition(candidates, 2);
    const totalMass = groups.reduce((s, g) => s + g.mass, 0);
    expect(totalMass).toBeCloseTo(1.0, 9);
  });

  it('assigns equal weight when all scores are 0', () => {
    const candidates = [cand('a', 'A', 0), cand('b', 'B', 0), cand('c', 'C', 0)];
    const groups = partition(candidates, 3);
    const totalMass = groups.reduce((s, g) => s + g.mass, 0);
    expect(totalMass).toBeCloseTo(1.0, 9);
    for (const g of groups) {
      expect(g.mass).toBeCloseTo(1 / 3, 9);
    }
  });

  it('returns empty array for empty input', () => {
    expect(partition([], 2)).toEqual([]);
  });

  it('treats NaN scores as 0', () => {
    const candidates = [cand('a', 'A', Number.NaN), cand('b', 'B', 1)];
    const groups = partition(candidates, 2);
    const totalMass = groups.reduce((s, g) => s + g.mass, 0);
    expect(totalMass).toBeCloseTo(1.0, 9);
  });

  it('treats negative scores as 0', () => {
    const candidates = [cand('a', 'A', -5), cand('b', 'B', 1)];
    const groups = partition(candidates, 2);
    const totalMass = groups.reduce((s, g) => s + g.mass, 0);
    expect(totalMass).toBeCloseTo(1.0, 9);
  });
});

describe('partition() regressions', () => {
  // Found by the fast-check property P-CHO-5 (no group is empty): degenerate masses
  // used to send every zero-mass candidate to the same group, leaving another empty.
  it('never returns an empty group for denormal and zero scores', () => {
    const candidates: Candidate[] = [
      { id: 'a', label: 'a', kind: 'char', score: 0 },
      { id: 'b', label: 'b', kind: 'char', score: 5e-324 },
      { id: 'c', label: 'c', kind: 'char', score: 0 },
    ];
    const groups = partition(candidates, 3);
    expect(groups).toHaveLength(3);
    for (const g of groups) expect(g.candidates.length).toBeGreaterThan(0);
  });

  it('never returns an empty group when all scores are zero', () => {
    const candidates: Candidate[] = ['a', 'b', 'c', 'd', 'e'].map((id) => ({
      id,
      label: id,
      kind: 'char',
      score: 0,
    }));
    const groups = partition(candidates, 4);
    expect(groups).toHaveLength(4);
    for (const g of groups) expect(g.candidates.length).toBeGreaterThan(0);
    expect(groups.reduce((n, g) => n + g.candidates.length, 0)).toBe(5);
  });
});
