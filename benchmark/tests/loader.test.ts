import { describe, it, expect } from 'vitest';
import { loadTestSet } from '../src/data/loader.js';

describe('Data Loader', () => {
  it('loads fallback test set', () => {
    const testSet = loadTestSet('fallback', 42, 10);
    expect(testSet.length).toBe(10);
  });

  it('normalizes text to lowercase a-z and spaces', () => {
    const testSet = loadTestSet('fallback', 42, 5);
    for (const sentence of testSet) {
      expect(sentence).toMatch(/^[a-z ]+$/);
    }
  });

  it('produces deterministic sampling', () => {
    const testSet1 = loadTestSet('fallback', 42, 10);
    const testSet2 = loadTestSet('fallback', 42, 10);
    expect(testSet1).toEqual(testSet2);
  });

  it('produces different samples for different seeds', () => {
    const testSet1 = loadTestSet('fallback', 42, 10);
    const testSet2 = loadTestSet('fallback', 43, 10);
    expect(testSet1).not.toEqual(testSet2);
  });
});
