import { describe, it, expect } from 'vitest';
import { testSentences, partnerPairs } from '../data/test-sentences.js';

describe('Test Sentences', () => {
  it('contains no emojis', () => {
    const emojiRegex = /[\p{Emoji_Presentation}\p{Extended_Pictographic}]/u;
    for (const sentence of testSentences) {
      expect(sentence).not.toMatch(emojiRegex);
    }
  });

  it('contains no em or en dashes', () => {
    const dashRegex = /[\u2013\u2014]/;
    for (const sentence of testSentences) {
      expect(sentence).not.toMatch(dashRegex);
    }
    for (const pair of partnerPairs) {
      expect(pair.question).not.toMatch(dashRegex);
      expect(pair.answer).not.toMatch(dashRegex);
    }
  });

  it('has at least 120 sentences', () => {
    expect(testSentences.length).toBeGreaterThanOrEqual(120);
  });

  it('has 30 partner Q/A pairs', () => {
    expect(partnerPairs.length).toBe(30);
  });
});
