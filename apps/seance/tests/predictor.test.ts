import { describe, it, expect } from 'vitest';
import { createLocalPredictor } from '../src/engine/predictor.js';

describe('createLocalPredictor', () => {
  it('builds in under 200ms', () => {
    // Best of three: the parallel test run can stall a single measurement (REQ-11.3 is about
    // the build cost, not scheduler noise).
    let best = Infinity;
    for (let i = 0; i < 3; i++) {
      const start = performance.now();
      expect(createLocalPredictor(null)).toBeDefined();
      best = Math.min(best, performance.now() - start);
    }
    expect(best).toBeLessThan(200);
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
