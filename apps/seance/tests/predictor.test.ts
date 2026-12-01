import { describe, it, expect } from 'vitest';
import { createLocalPredictor } from '../src/engine/predictor.js';

describe('createLocalPredictor', () => {
  it('builds in under 200ms', () => {
    const start = performance.now();
    const predictor = createLocalPredictor(null);
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(200);
    expect(predictor).toBeDefined();
  });

  it('returns a normalized distribution', async () => {
    const predictor = createLocalPredictor(null);
    const result = await predictor.predict({
      prefix: 'h',
      sentenceSoFar: '',
      partnerUtterance: '',
      hourOfDay: 12,
      privacy: true,
    });
    expect(result.length).toBeGreaterThan(0);
    const sum = result.reduce((acc, c) => acc + c.score, 0);
    expect(Math.abs(sum - 1)).toBeLessThan(1e-6);
  });
});
