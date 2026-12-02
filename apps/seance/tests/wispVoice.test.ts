import { describe, expect, it } from 'vitest';
import { syllables } from '../src/sound/wispVoice.js';

describe("Wisp's murmur", () => {
  it('turns words into syllables with the vowels actually written', () => {
    const parts = syllables('Hi, I am Wisp.');
    expect(parts.map((p) => p.vowel).join('')).toBe('iiai');
  });

  it('pauses between words, longer at commas and full stops, and rises on questions', () => {
    const gaps = syllables('Hello there, friend. Ready?').map((p) => p.gap);
    expect(gaps).toEqual(['none', 'word', 'none', 'comma', 'stop', 'none', 'question']);
  });

  it('hums "m" for a word with no vowels', () => {
    expect(syllables('Hmm.')).toEqual([{ vowel: 'm', gap: 'stop' }]);
  });
});
