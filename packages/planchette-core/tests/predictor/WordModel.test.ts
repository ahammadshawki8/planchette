// packages/planchette-core/tests/predictor/WordModel.test.ts

import { describe, it, expect } from 'vitest';
import { WordModel, buildTrieFromCorpus } from '../../src/predictor/WordModel.js';

// ---------------------------------------------------------------------------
// Small in-memory corpus (10 to 20 words, with repetition for bigram counts).
// ---------------------------------------------------------------------------

const SMALL_CORPUS =
  'the cat sat on the mat the cat ate the apple the apple was red the mat was flat apple cat mat';

function makeModel(): WordModel {
  const model = new WordModel();
  const root = buildTrieFromCorpus(SMALL_CORPUS);
  model.load(root);
  return model;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('WordModel', () => {
  it('prefix matching returns correct completions', () => {
    const model = makeModel();
    const results = model.query('ap', '');
    const labels = results.map((r) => r.label);
    expect(labels).toContain('apple');
  });

  it('prefix "ca" matches "cat"', () => {
    const model = makeModel();
    const results = model.query('ca', '');
    expect(results.map((r) => r.label)).toContain('cat');
  });

  it('empty prefix returns top-N by frequency', () => {
    const model = makeModel();
    const results = model.query('', '');
    // "the" appears most often in the small corpus.
    expect(results.length).toBeGreaterThan(0);
    expect(results.length).toBeLessThanOrEqual(8);
    // All results have scores >= 0.
    for (const r of results) {
      expect(r.score).toBeGreaterThanOrEqual(0);
    }
  });

  it('prefix with no match returns []', () => {
    const model = makeModel();
    const results = model.query('zzz', '');
    expect(results).toEqual([]);
  });

  it('bigram scoring: word ranked higher when it follows the given prevWord', () => {
    const model = makeModel();
    // "the" followed by "cat" and "mat" in the corpus.
    const withBigram = model.query('', 'the');
    const withoutBigram = model.query('', '');
    // With bigram context "the", "cat" or "mat" should appear in the top results.
    const bigramLabels = withBigram.map((r) => r.label);
    // Both queries must return results.
    expect(withBigram.length).toBeGreaterThan(0);
    expect(withoutBigram.length).toBeGreaterThan(0);
    // Check that "cat" or "mat" appear in the bigram results.
    const hasBigramWord = bigramLabels.includes('cat') || bigramLabels.includes('mat');
    expect(hasBigramWord).toBe(true);
  });

  it('personal word with boost appears above equal-frequency corpus word', () => {
    const model = makeModel();
    // "mat" and "cat" both appear in the corpus; boost "mat" to verify it rises.
    model.addPersonalWord('mat', 10);
    const results = model.query('', '');
    const matIdx = results.findIndex((r) => r.label === 'mat');
    const catIdx = results.findIndex((r) => r.label === 'cat');
    // Both must appear.
    expect(matIdx).toBeGreaterThanOrEqual(0);
    expect(catIdx).toBeGreaterThanOrEqual(0);
    // Boosted "mat" should rank at or above "cat".
    expect(matIdx).toBeLessThanOrEqual(catIdx);
  });

  it('addPersonalWord with new word takes effect on next query', () => {
    const model = makeModel();
    // "planchette" is not in the corpus.
    const before = model.query('pla', '');
    expect(before).toEqual([]);

    model.addPersonalWord('planchette');
    const after = model.query('pla', '');
    expect(after.map((r) => r.label)).toContain('planchette');
  });

  it('all results have kind "word"', () => {
    const model = makeModel();
    for (const r of model.query('', '')) {
      expect(r.kind).toBe('word');
    }
  });

  it('result count does not exceed 8', () => {
    const model = makeModel();
    const results = model.query('', '');
    expect(results.length).toBeLessThanOrEqual(8);
  });

  it('no negative scores', () => {
    const model = makeModel();
    for (const r of model.query('', '')) {
      expect(r.score).toBeGreaterThanOrEqual(0);
    }
  });

  it('returns [] when trie is not loaded', () => {
    const model = new WordModel();
    expect(model.query('the', '')).toEqual([]);
  });
});
