// packages/planchette-core/tests/predictor/MixturePredictor.property.test.ts

import { describe, it } from 'vitest';
import * as fc from 'fast-check';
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
import { INLINE_CORPUS } from './NgramModel.test.js';

// ---------------------------------------------------------------------------
// Shared models (trained once).
// ---------------------------------------------------------------------------

const ngramData = trainNgramModel(INLINE_CORPUS, 3);

function freshPredictor(
  phraseProvider?: PhraseProvider,
  weights?: MixtureWeights,
): MixturePredictor {
  const ngram = new NgramModel();
  ngram.load(ngramData);
  const word = new WordModel();
  word.load(buildTrieFromCorpus(INLINE_CORPUS));
  const phrase = phraseProvider ?? new NullPhraseProvider();
  const cache = new PersonalCache();
  return new MixturePredictor(
    ngram,
    word,
    phrase,
    cache,
    weights ?? { charWeight: 0.5, wordWeight: 0.3, phraseWeight: 0.2 },
  );
}

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

const contextArb: fc.Arbitrary<PredictorContext> = fc.record({
  prefix: fc.string({ minLength: 0, maxLength: 8 }),
  sentenceSoFar: fc.string({ minLength: 0, maxLength: 40 }),
  partnerUtterance: fc.string({ minLength: 0, maxLength: 40 }),
  hourOfDay: fc.integer({ min: 0, max: 23 }),
  privacy: fc.boolean(),
});

const weightsArb: fc.Arbitrary<MixtureWeights> = fc.record({
  charWeight: fc.double({ min: 0, max: 10, noNaN: true, noDefaultInfinity: true }),
  wordWeight: fc.double({ min: 0, max: 10, noNaN: true, noDefaultInfinity: true }),
  phraseWeight: fc.double({ min: 0, max: 10, noNaN: true, noDefaultInfinity: true }),
});

// ---------------------------------------------------------------------------
// P-PRE-1: Distribution sums to 1
// ---------------------------------------------------------------------------

describe('MixturePredictor property tests', () => {
  it('P-PRE-1: scores sum to 1 within 1e-6 for any context', async () => {
    const predictor = freshPredictor();
    await fc.assert(
      fc.asyncProperty(contextArb, async (context) => {
        const result = await predictor.predict(context);
        const sum = result.reduce((s, c) => s + c.score, 0);
        return Math.abs(sum - 1) < 1e-6;
      }),
      { numRuns: 100 },
    );
  });

  // ---------------------------------------------------------------------------
  // P-PRE-2: No negative or NaN scores
  // ---------------------------------------------------------------------------

  it('P-PRE-2: no score is negative or NaN for any context', async () => {
    const predictor = freshPredictor();
    await fc.assert(
      fc.asyncProperty(contextArb, async (context) => {
        const result = await predictor.predict(context);
        return result.every((c) => Number.isFinite(c.score) && c.score >= 0);
      }),
      { numRuns: 100 },
    );
  });

  // ---------------------------------------------------------------------------
  // P-PRE-4: Failed phrase source does not invalidate distribution
  // ---------------------------------------------------------------------------

  it('P-PRE-4: rejecting phrase provider still yields a valid distribution', async () => {
    const rejectProvider: PhraseProvider = {
      name: 'reject',
      fetchPhrases: () => Promise.reject(new Error('simulated network failure')),
    };
    const predictor = freshPredictor(rejectProvider);

    await fc.assert(
      fc.asyncProperty(
        contextArb.filter((c) => !c.privacy),
        async (context) => {
          const result = await predictor.predict(context);
          const sum = result.reduce((s, c) => s + c.score, 0);
          const noNegative = result.every((c) => Number.isFinite(c.score) && c.score >= 0);
          return noNegative && Math.abs(sum - 1) < 1e-6;
        },
      ),
      { numRuns: 50 },
    );
  });

  // ---------------------------------------------------------------------------
  // P-PRE-6: Privacy mode makes no network requests
  // ---------------------------------------------------------------------------

  it('P-PRE-6: privacy=true never calls fetchPhrases', async () => {
    let callCount = 0;
    const spyProvider: PhraseProvider = {
      name: 'spy',
      fetchPhrases: () => {
        callCount++;
        return Promise.resolve([]);
      },
    };
    const predictor = freshPredictor(spyProvider);

    await fc.assert(
      fc.asyncProperty(
        contextArb.map((c) => ({ ...c, privacy: true })),
        async (context) => {
          const before = callCount;
          await predictor.predict(context);
          return callCount === before;
        },
      ),
      { numRuns: 50 },
    );
  });

  // ---------------------------------------------------------------------------
  // Distribution stays valid across arbitrary mixture weight combinations.
  // ---------------------------------------------------------------------------

  it('distribution sums to 1 for arbitrary mixture weights', async () => {
    await fc.assert(
      fc.asyncProperty(contextArb, weightsArb, async (context, weights) => {
        const predictor = freshPredictor(new NullPhraseProvider(), weights);
        const result = await predictor.predict(context);
        const sum = result.reduce((s, c) => s + c.score, 0);
        return Math.abs(sum - 1) < 1e-6;
      }),
      { numRuns: 80 },
    );
  });
});
