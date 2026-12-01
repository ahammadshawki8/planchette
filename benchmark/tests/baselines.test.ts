import { describe, it, expect } from 'vitest';
import { typeAlphabetical } from '../src/baselines/AlphabeticalBaseline.js';
import { typeFrequency } from '../src/baselines/FrequencyBaseline.js';

describe('Alphabetical Baseline', () => {
  it('types a simple target', () => {
    const result = typeAlphabetical('abc');
    expect(result.typed).toBe('abc');
    expect(result.target).toBe('abc');
  });

  it('uses 2 activations per character', () => {
    const result = typeAlphabetical('hello');
    // 5 chars * 2 activations per char = 10
    expect(result.activations).toBe(10);
  });

  it('handles spaces', () => {
    const result = typeAlphabetical('a b');
    expect(result.typed).toBe('a b');
  });
});

describe('Frequency Baseline', () => {
  it('types a simple target', () => {
    const result = typeFrequency('the');
    expect(result.typed).toBe('the');
    expect(result.target).toBe('the');
  });

  it('uses 1 activation per character', () => {
    const result = typeFrequency('hello');
    // 5 chars * 1 activation per char = 5
    expect(result.activations).toBe(5);
  });

  it('handles spaces', () => {
    const result = typeFrequency('a b');
    expect(result.typed).toBe('a b');
  });
});
