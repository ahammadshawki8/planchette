/**
 * Seeded pseudo-random number generator (Linear Congruential Generator).
 * Returns a function that produces values in [0, 1).
 */
export function seedRandom(seed: number): () => number {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;

  return (): number => {
    state = (state * 48271) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/**
 * Shuffles an array in place using the Fisher-Yates algorithm with a seeded PRNG.
 */
export function shuffle<T>(array: T[], rng: () => number): void {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [array[i], array[j]] = [array[j]!, array[i]!];
  }
}
