import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import { testSentences } from '../../data/test-sentences.js';
import { seedRandom, shuffle } from '../util/prng.js';

/**
 * Loads a test set from COMM2 corpus or fallback test sentences.
 * Normalizes each line to lowercase a-z and spaces, then returns a seeded random sample.
 */
export function loadTestSet(source: 'comm2' | 'fallback', seed: number, count: number): string[] {
  const raw = source === 'comm2' ? loadComm2() : testSentences;
  const normalized = raw.map(normalize);
  return sampleRandom(normalized, count, seed);
}

function loadComm2(): string[] {
  // Anchored to this file, so it works from any working directory.
  const path = fileURLToPath(new URL('../../data/external/comm2.txt', import.meta.url));
  if (!existsSync(path)) {
    throw new Error(
      `COMM2 corpus not found at ${path}. Run 'npm run fetch-data -w @planchette/benchmark' to download it.`,
    );
  }
  const text = readFileSync(path, 'utf8');
  return text
    .split('\n')
    .map((line) => {
      const parts = line.split('\t');
      return parts[1] ?? '';
    })
    .filter((line) => line.length > 0);
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .split('')
    .map((ch) => (/[a-z ]/.test(ch) ? ch : ' '))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

function sampleRandom(items: string[], count: number, seed: number): string[] {
  const rng = seedRandom(seed);
  const copy = [...items];
  shuffle(copy, rng);
  return copy.slice(0, Math.min(count, copy.length));
}
