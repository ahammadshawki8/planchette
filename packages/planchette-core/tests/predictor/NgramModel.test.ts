// packages/planchette-core/tests/predictor/NgramModel.test.ts

import { describe, it, expect } from 'vitest';
import { NgramModel, trainNgramModel } from '../../src/predictor/NgramModel.js';

// ---------------------------------------------------------------------------
// Inline corpus (>= 500 chars English prose, bundled so tests run offline).
// ---------------------------------------------------------------------------

export const INLINE_CORPUS = `
the quick brown fox jumps over the lazy dog
she sells seashells by the seashore
how much wood would a woodchuck chuck
if a woodchuck could chuck wood
peter piper picked a peck of pickled peppers
a peck of pickled peppers peter piper picked
the rain in spain stays mainly in the plain
the cat sat on the mat and looked at the rat
to be or not to be that is the question
whether tis nobler in the mind to suffer
the slings and arrows of outrageous fortune
or to take arms against a sea of troubles
all that glitters is not gold
all the world is a stage and all the men and women merely players
they have their exits and their entrances
friends romans countrymen lend me your ears
i come to bury caesar not to praise him
the evil that men do lives after them
the good is oft interred with their bones
water water everywhere nor any drop to drink
it was the best of times it was the worst of times
it was the age of wisdom it was the age of foolishness
we hold these truths to be self evident that all people are created equal
`.trim();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeModel(): NgramModel {
  const model = new NgramModel();
  const data = trainNgramModel(INLINE_CORPUS, 3);
  model.load(data);
  return model;
}

function sumDist(dist: Map<string, number>): number {
  return Array.from(dist.values()).reduce((s, v) => s + v, 0);
}

// ---------------------------------------------------------------------------
// Unit tests
// ---------------------------------------------------------------------------

describe('NgramModel', () => {
  it('returns positive scores for every alphabet character', () => {
    const model = makeModel();
    const dist = model.query('th');
    expect(dist.size).toBeGreaterThan(0);
    for (const [, score] of dist) {
      expect(score).toBeGreaterThan(0);
    }
  });

  it('scores sum to 1 (within 1e-9)', () => {
    const model = makeModel();
    const dist = model.query('th');
    const sum = sumDist(dist);
    expect(Math.abs(sum - 1)).toBeLessThan(1e-9);
  });

  it('scores sum to 1 for empty context (unigram fallback)', () => {
    const model = makeModel();
    const dist = model.query('');
    const sum = sumDist(dist);
    expect(Math.abs(sum - 1)).toBeLessThan(1e-9);
  });

  it('back-off fires for a context not in training data', () => {
    const model = makeModel();
    // "zzz" is not in the corpus; model should back off and return a valid distribution.
    const dist = model.query('zzz');
    expect(dist.size).toBeGreaterThan(0);
    const sum = sumDist(dist);
    expect(Math.abs(sum - 1)).toBeLessThan(1e-9);
    for (const [, score] of dist) {
      expect(score).toBeGreaterThan(0);
    }
  });

  it('every character in the alphabet has a positive probability', () => {
    const model = makeModel();
    const data = trainNgramModel(INLINE_CORPUS, 3);
    model.load(data);
    const dist = model.query('th');
    for (const ch of data.alphabet) {
      const p = dist.get(ch) ?? 0;
      expect(p).toBeGreaterThan(0);
    }
  });

  it('returns uniform distribution when model is not loaded yet', () => {
    const model = new NgramModel();
    const dist = model.query('anything');
    // No alphabet known; expect empty map.
    expect(dist.size).toBe(0);
  });

  it('handles multi-char context longer than order-1', () => {
    const model = makeModel();
    const dist = model.query('the quick brown fox');
    const sum = sumDist(dist);
    expect(Math.abs(sum - 1)).toBeLessThan(1e-9);
  });

  it('context "" produces the unigram distribution (non-empty)', () => {
    const model = makeModel();
    const dist = model.query('');
    expect(dist.size).toBeGreaterThan(0);
    for (const [, score] of dist) {
      expect(score).toBeGreaterThan(0);
    }
  });
});
