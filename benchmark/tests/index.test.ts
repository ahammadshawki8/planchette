import { describe, it, expect } from 'vitest';
import { BENCHMARK_VERSION } from '../src/index.js';

describe('benchmark', () => {
  it('exports BENCHMARK_VERSION', () => {
    expect(typeof BENCHMARK_VERSION).toBe('string');
    expect(BENCHMARK_VERSION.length).toBeGreaterThan(0);
  });
});
