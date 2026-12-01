import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { prepareCandidates } from '../src/engine/candidates.js';
import type { Candidate } from '@planchette/core';

describe('prepareCandidates', () => {
  it('drops NEWLINE candidates', () => {
    const raw: Candidate[] = [
      { id: 'char:a', kind: 'char', label: 'a', score: 0.5 },
      { id: 'char:newline', kind: 'char', label: '\n', score: 0.5 },
    ];
    const result = prepareCandidates(raw, []);
    expect(result.every((c) => c.label !== '\n')).toBe(true);
  });

  it('merges SPACE char into control:SPACE', () => {
    const raw: Candidate[] = [
      { id: 'char:space', kind: 'char', label: ' ', score: 0.3 },
      { id: 'control:SPACE', kind: 'control', label: 'SPACE', score: 0.2 },
    ];
    const result = prepareCandidates(raw, []);
    const space = result.find((c) => c.id === 'control:SPACE');
    expect(space).toBeDefined();
    // The raw sum is 0.5, but after adding all floors (26 letters + 3 controls + 2 board phrases),
    // the total before normalization is: 0.5 (merged) + 26*1e-4 (letter floors) + 4*0.02 (other controls/board floors)
    // = 0.5 + 0.0026 + 0.08 = 0.5826
    // So the normalized score is 0.5 / 0.5826 = 0.858...
    // But we need to be more precise. Let me verify by ratio instead.
    const totalBeforeNorm = 0.5 + 26 * 1e-4 + 4 * 0.02;
    const expected = 0.5 / totalBeforeNorm;
    expect(space!.score).toBeCloseTo(expected, 3);
  });

  it('keeps top 5 words by score', () => {
    const raw: Candidate[] = Array.from({ length: 10 }, (_, i) => ({
      id: `word:w${i}`,
      kind: 'word' as const,
      label: `w${i}`,
      score: 10 - i,
    }));
    const result = prepareCandidates(raw, []);
    const words = result.filter((c) => c.kind === 'word');
    expect(words).toHaveLength(5);
    expect(words.map((w) => w.label)).toEqual(['w0', 'w1', 'w2', 'w3', 'w4']);
  });

  it('keeps top 3 phrases by score', () => {
    const raw: Candidate[] = Array.from({ length: 5 }, (_, i) => ({
      id: `phrase:p${i}`,
      kind: 'phrase' as const,
      label: `p${i}`,
      score: 5 - i,
    }));
    const result = prepareCandidates(raw, []);
    const modelPhrases = result.filter((c) => c.kind === 'phrase' && c.id.startsWith('phrase:'));
    expect(modelPhrases).toHaveLength(3);
    expect(modelPhrases.map((p) => p.label)).toEqual(['p0', 'p1', 'p2']);
  });

  it('ensures all letters a-z exist', () => {
    const result = prepareCandidates([], []);
    for (let i = 0; i < 26; i++) {
      const letter = String.fromCharCode(97 + i);
      expect(result.find((c) => c.id === `char:${letter}`)).toBeDefined();
    }
  });

  it('ensures controls SPACE, BACKSPACE, SPEAK exist', () => {
    const result = prepareCandidates([], []);
    expect(result.find((c) => c.id === 'control:SPACE')).toBeDefined();
    expect(result.find((c) => c.id === 'control:BACKSPACE')).toBeDefined();
    expect(result.find((c) => c.id === 'control:SPEAK')).toBeDefined();
  });

  it('ensures board:yes and board:no exist', () => {
    const result = prepareCandidates([], []);
    expect(result.find((c) => c.id === 'board:yes')).toBeDefined();
    expect(result.find((c) => c.id === 'board:no')).toBeDefined();
  });

  it('adds quick phrases with floor scores', () => {
    const quick = ['one', 'two'];
    const result = prepareCandidates([], quick);
    expect(result.find((c) => c.id === 'quick:0')).toBeDefined();
    expect(result.find((c) => c.id === 'quick:1')).toBeDefined();
  });

  it('replaces NaN scores with floors', () => {
    const raw: Candidate[] = [{ id: 'char:a', kind: 'char', label: 'a', score: NaN }];
    const result = prepareCandidates(raw, []);
    const a = result.find((c) => c.id === 'char:a');
    expect(a).toBeDefined();
    expect(Number.isFinite(a!.score)).toBe(true);
  });

  it('replaces negative scores with floors', () => {
    const raw: Candidate[] = [{ id: 'char:a', kind: 'char', label: 'a', score: -0.5 }];
    const result = prepareCandidates(raw, []);
    const a = result.find((c) => c.id === 'char:a');
    expect(a).toBeDefined();
    expect(a!.score).toBeGreaterThan(0);
  });
});

describe('Property: P-SEA-1 (prepareCandidates distribution)', () => {
  const candidateArb = fc.record({
    id: fc.string(),
    kind: fc.constantFrom('char', 'word', 'phrase', 'control'),
    label: fc.string({ minLength: 1 }),
    score: fc.oneof(
      fc.double({ min: -100, max: 100 }),
      fc.constant(NaN),
      fc.constant(Infinity),
      fc.constant(-Infinity),
    ),
  }) as fc.Arbitrary<Candidate>;

  const quickPhrasesArb = fc.array(fc.string({ minLength: 1, maxLength: 60 }), { maxLength: 8 });

  it('produces unique ids, non-negative finite scores, and sum 1', () => {
    fc.assert(
      fc.property(fc.array(candidateArb), quickPhrasesArb, (raw, quick) => {
        const result = prepareCandidates(raw, quick);
        const ids = new Set(result.map((c) => c.id));
        expect(ids.size).toBe(result.length); // unique
        result.forEach((c) => {
          expect(Number.isFinite(c.score)).toBe(true);
          expect(c.score).toBeGreaterThanOrEqual(0);
        });
        const sum = result.reduce((acc, c) => acc + c.score, 0);
        expect(Math.abs(sum - 1)).toBeLessThan(1e-9);
      }),
    );
  });
});

describe('Property: P-SEA-2 (spelling and safety always reachable)', () => {
  const candidateArb = fc.record({
    id: fc.string(),
    kind: fc.constantFrom('char', 'word', 'phrase', 'control'),
    label: fc.string({ minLength: 1 }),
    score: fc.double({ min: 0, max: 1 }),
  }) as fc.Arbitrary<Candidate>;

  const quickPhrasesArb = fc.array(fc.string({ minLength: 1, maxLength: 60 }), { maxLength: 8 });

  it('always contains all required candidates', () => {
    fc.assert(
      fc.property(fc.array(candidateArb), quickPhrasesArb, (raw, quick) => {
        const result = prepareCandidates(raw, quick);
        const ids = new Set(result.map((c) => c.id));

        // All letters
        for (let i = 0; i < 26; i++) {
          const letter = String.fromCharCode(97 + i);
          expect(ids.has(`char:${letter}`)).toBe(true);
        }

        // Controls
        expect(ids.has('control:SPACE')).toBe(true);
        expect(ids.has('control:BACKSPACE')).toBe(true);
        expect(ids.has('control:SPEAK')).toBe(true);

        // Board phrases
        expect(ids.has('board:yes')).toBe(true);
        expect(ids.has('board:no')).toBe(true);

        // Quick phrases
        for (let i = 0; i < quick.length; i++) {
          expect(ids.has(`quick:${i}`)).toBe(true);
        }

        // No NEWLINE
        expect(result.every((c) => c.label !== '\n')).toBe(true);

        // At most 5 words, at most 3 model phrases
        const words = result.filter((c) => c.kind === 'word');
        expect(words.length).toBeLessThanOrEqual(5);
        const modelPhrases = result.filter(
          (c) => c.kind === 'phrase' && c.id.startsWith('phrase:'),
        );
        expect(modelPhrases.length).toBeLessThanOrEqual(3);
      }),
    );
  });
});
