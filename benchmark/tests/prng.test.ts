import { describe, it, expect } from 'vitest';
import { seedRandom, shuffle } from '../src/util/prng.js';

describe('Seeded PRNG', () => {
  it('produces the same sequence for the same seed', () => {
    const rng1 = seedRandom(42);
    const rng2 = seedRandom(42);

    const seq1 = Array.from({ length: 10 }, () => rng1());
    const seq2 = Array.from({ length: 10 }, () => rng2());

    expect(seq1).toEqual(seq2);
  });

  it('produces different sequences for different seeds', () => {
    const rng1 = seedRandom(42);
    const rng2 = seedRandom(43);

    const seq1 = Array.from({ length: 10 }, () => rng1());
    const seq2 = Array.from({ length: 10 }, () => rng2());

    expect(seq1).not.toEqual(seq2);
  });

  it('produces values in [0, 1)', () => {
    const rng = seedRandom(123);
    for (let i = 0; i < 100; i++) {
      const val = rng();
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThan(1);
    }
  });
});

describe('Shuffle', () => {
  it('shuffles deterministically for the same seed', () => {
    const arr1 = [1, 2, 3, 4, 5];
    const arr2 = [1, 2, 3, 4, 5];

    shuffle(arr1, seedRandom(42));
    shuffle(arr2, seedRandom(42));

    expect(arr1).toEqual(arr2);
  });

  it('contains all original elements', () => {
    const arr = [1, 2, 3, 4, 5];
    const copy = [...arr];
    shuffle(arr, seedRandom(999));

    expect(arr.sort()).toEqual(copy.sort());
  });
});
