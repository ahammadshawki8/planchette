import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { clamp } from '../src/util/clamp.js';

describe('clamp', () => {
  it('smoke: clamps within range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });

  it('property: result is always within [min, max] when min <= max', () => {
    fc.assert(
      fc.property(
        fc.double({ noNaN: true }),
        fc.double({ noNaN: true }),
        fc.double({ noNaN: true }),
        (a, b, value) => {
          const min = Math.min(a, b);
          const max = Math.max(a, b);
          const result = clamp(value, min, max);
          return result >= min && result <= max;
        },
      ),
    );
  });

  it('property: clamp is idempotent', () => {
    fc.assert(
      fc.property(
        fc.double({ noNaN: true }),
        fc.double({ noNaN: true }),
        fc.double({ noNaN: true }),
        (a, b, value) => {
          const min = Math.min(a, b);
          const max = Math.max(a, b);
          const once = clamp(value, min, max);
          const twice = clamp(once, min, max);
          return once === twice;
        },
      ),
    );
  });

  it('throws when min > max', () => {
    expect(() => clamp(5, 10, 0)).toThrow(RangeError);
  });
});
