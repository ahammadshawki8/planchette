import { describe, expect, it } from 'vitest';
import { calculateMetrics, type RunCounts } from '../src/metrics/calculate.js';

const run = (over: Partial<RunCounts>): RunCounts => ({
  chars: 10,
  activations: 20,
  scanSteps: 30,
  timeMs: 60_000,
  completed: true,
  ...over,
});

describe('calculateMetrics', () => {
  it('computes per-character rates and words per minute (5 characters per word)', () => {
    const m = calculateMetrics('x', [run({}), run({})], null);
    expect(m.activationsPerChar).toBe(2);
    expect(m.scanStepsPerChar).toBe(3);
    expect(m.charsPerMin).toBe(10);
    expect(m.wordsPerMin).toBe(2);
    expect(m.completionRate).toBe(1);
  });

  it('measures activation savings against a baseline', () => {
    expect(calculateMetrics('x', [run({ activations: 10 })], 2).activationSavings).toBeCloseTo(0.5);
    expect(calculateMetrics('x', [run({ activations: 30 })], 2).activationSavings).toBeCloseTo(
      -0.5,
    );
  });

  it('ignores unfinished sentences for rates but reports them in the completion rate', () => {
    const m = calculateMetrics('x', [run({}), run({ completed: false, activations: 9999 })], null);
    expect(m.completionRate).toBe(0.5);
    expect(m.activationsPerChar).toBe(2);
  });

  it('returns zeros for an empty or fully unfinished set', () => {
    const m = calculateMetrics('x', [run({ completed: false })], null);
    expect(m.wordsPerMin).toBe(0);
    expect(m.activationsPerChar).toBe(0);
  });
});
