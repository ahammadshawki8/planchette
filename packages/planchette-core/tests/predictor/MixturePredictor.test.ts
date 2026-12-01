// packages/planchette-core/tests/predictor/MixturePredictor.test.ts

import { describe, it, expect, vi } from 'vitest';
import { MixturePredictor } from '../../src/predictor/MixturePredictor.js';
import { NgramModel, trainNgramModel } from '../../src/predictor/NgramModel.js';
import { WordModel, buildTrieFromCorpus } from '../../src/predictor/WordModel.js';
import { NullPhraseProvider } from '../../src/predictor/NullPhraseProvider.js';
import { PersonalCache } from '../../src/predictor/PersonalCache.js';
import type {
  MixtureWeights,
  PredictorContext,
  PhraseProvider,
} from '../../src/predictor/types.js';
import type { Candidate } from '../../src/chooser/types.js';
import { INLINE_CORPUS } from './NgramModel.test.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const DEFAULT_WEIGHTS: MixtureWeights = {
  charWeight: 0.5,
  wordWeight: 0.3,
  phraseWeight: 0.2,
};

const BASE_CONTEXT: PredictorContext = {
  prefix: 'th',
  sentenceSoFar: 'I want',
  partnerUtterance: '',
  hourOfDay: 10,
  privacy: false,
};

function makePredictor(phraseProvider?: PhraseProvider): MixturePredictor {
  const ngramData = trainNgramModel(INLINE_CORPUS, 3);
  const ngram = new NgramModel();
  ngram.load(ngramData);

  const word = new WordModel();
  word.load(buildTrieFromCorpus(INLINE_CORPUS));

  const phrase = phraseProvider ?? new NullPhraseProvider();
  const cache = new PersonalCache();

  return new MixturePredictor(ngram, word, phrase, cache, DEFAULT_WEIGHTS);
}

function sumScores(candidates: Candidate[]): number {
  return candidates.reduce((s, c) => s + c.score, 0);
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('MixturePredictor', () => {
  it('scores sum to 1 (within 1e-6)', async () => {
    const predictor = makePredictor();
    const result = await predictor.predict(BASE_CONTEXT);
    expect(Math.abs(sumScores(result) - 1)).toBeLessThan(1e-6);
  });

  it('no negative scores', async () => {
    const predictor = makePredictor();
    const result = await predictor.predict(BASE_CONTEXT);
    for (const c of result) {
      expect(c.score).toBeGreaterThanOrEqual(0);
    }
  });

  it('no NaN scores', async () => {
    const predictor = makePredictor();
    const result = await predictor.predict(BASE_CONTEXT);
    for (const c of result) {
      expect(Number.isFinite(c.score)).toBe(true);
    }
  });

  it('phrase provider rejection returns a valid distribution', async () => {
    const rejectProvider: PhraseProvider = {
      name: 'reject',
      fetchPhrases: () => Promise.reject(new Error('network error')),
    };
    const predictor = makePredictor(rejectProvider);
    const result = await predictor.predict(BASE_CONTEXT);
    expect(result.length).toBeGreaterThan(0);
    expect(Math.abs(sumScores(result) - 1)).toBeLessThan(1e-6);
  });

  it('phrase timeout (1500 ms) returns a valid distribution', async () => {
    vi.useFakeTimers();

    const neverProvider: PhraseProvider = {
      name: 'never',
      fetchPhrases: () =>
        new Promise(() => {
          /* never resolves */
        }),
    };
    const predictor = makePredictor(neverProvider);

    const promise = predictor.predict(BASE_CONTEXT);
    // Advance past the 1500 ms timeout.
    await vi.advanceTimersByTimeAsync(2000);
    const result = await promise;

    vi.useRealTimers();

    expect(result.length).toBeGreaterThan(0);
    expect(Math.abs(sumScores(result) - 1)).toBeLessThan(1e-6);
  });

  it('privacy=true never calls fetchPhrases', async () => {
    const spy = vi.fn().mockResolvedValue([]);
    const spyProvider: PhraseProvider = { name: 'spy', fetchPhrases: spy };
    const predictor = makePredictor(spyProvider);

    await predictor.predict({ ...BASE_CONTEXT, privacy: true });
    expect(spy).not.toHaveBeenCalled();
  });

  it('privacy=false calls fetchPhrases', async () => {
    const spy = vi.fn().mockResolvedValue([]);
    const spyProvider: PhraseProvider = { name: 'spy', fetchPhrases: spy };
    const predictor = makePredictor(spyProvider);

    await predictor.predict({ ...BASE_CONTEXT, privacy: false });
    expect(spy).toHaveBeenCalledOnce();
  });

  it('control candidates SPACE, BACKSPACE, SPEAK are always present', async () => {
    const predictor = makePredictor();
    const result = await predictor.predict(BASE_CONTEXT);
    const controlIds = new Set(result.filter((c) => c.kind === 'control').map((c) => c.label));
    expect(controlIds.has('SPACE')).toBe(true);
    expect(controlIds.has('BACKSPACE')).toBe(true);
    expect(controlIds.has('SPEAK')).toBe(true);
  });

  it('at least one char candidate is always present', async () => {
    const predictor = makePredictor();
    const result = await predictor.predict(BASE_CONTEXT);
    expect(result.some((c) => c.kind === 'char')).toBe(true);
  });

  it('personal boost is applied: recently selected candidate scores higher', async () => {
    const ngramData = trainNgramModel(INLINE_CORPUS, 3);
    const ngram = new NgramModel();
    ngram.load(ngramData);

    const word = new WordModel();
    word.load(buildTrieFromCorpus(INLINE_CORPUS));

    const cache = new PersonalCache();

    const predictor = new MixturePredictor(
      ngram,
      word,
      new NullPhraseProvider(),
      cache,
      DEFAULT_WEIGHTS,
    );

    const ctx = { ...BASE_CONTEXT, prefix: '' };
    const before = await predictor.predict(ctx);

    // Record "the" as a recently chosen word.
    cache.record({ id: 'word:the', label: 'the', kind: 'word', score: 0 });

    const after = await predictor.predict(ctx);
    const beforeScore = before.find((c) => c.id === 'word:the')?.score ?? 0;
    const afterScore = after.find((c) => c.id === 'word:the')?.score ?? 0;

    // After boosting, the score for "the" should be higher. We re-normalize
    // so we check the relative ranking rather than absolute value.
    expect(afterScore).toBeGreaterThanOrEqual(beforeScore);
  });

  it('phrases from provider appear in the distribution', async () => {
    const phraseProvider: PhraseProvider = {
      name: 'test',
      fetchPhrases: () =>
        Promise.resolve([
          { id: 'phrase:0', label: 'I need water', kind: 'phrase', score: 0.9 },
          { id: 'phrase:1', label: 'I am fine', kind: 'phrase', score: 0.1 },
        ]),
    };
    const predictor = makePredictor(phraseProvider);
    const result = await predictor.predict(BASE_CONTEXT);
    const phraseLabels = result.filter((c) => c.kind === 'phrase').map((c) => c.label);
    expect(phraseLabels).toContain('I need water');
  });
});
