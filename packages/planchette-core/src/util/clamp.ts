/**
 * Clamps a value within the closed interval [min, max].
 * Requires min <= max. When min === max, returns min.
 */
export function clamp(value: number, min: number, max: number): number {
  if (min > max) {
    throw new RangeError(`clamp: min (${min}) must be <= max (${max})`);
  }
  return Math.min(Math.max(value, min), max);
}
