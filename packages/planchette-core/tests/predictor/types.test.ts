// packages/planchette-core/tests/predictor/types.test.ts
// Compile-only test: imports every type exported from predictor/types.ts
// and predictor/index.ts. No runtime assertions needed; a compile error
// is the failure signal.

import { describe, it, expect } from 'vitest';

import type {
  PredictorContext,
  NgramModelData,
  TrieNode,
  PersonalCacheEntry,
  PersonalCacheData,
  MixtureWeights,
  Predictor,
  PhraseProvider,
  INgramModel,
  IWordModel,
} from '../../src/predictor/index.js';

import {
  MixturePredictor,
  NgramModel,
  WordModel,
  PersonalCache,
  NullPhraseProvider,
} from '../../src/predictor/index.js';

describe('predictor types (compile)', () => {
  it('all types are importable', () => {
    // Type aliases used as local variables to prove compile-time presence.
    const _ctx: PredictorContext = {
      prefix: 'he',
      sentenceSoFar: 'I want',
      partnerUtterance: '',
      hourOfDay: 10,
      privacy: false,
    };

    const _data: NgramModelData = {
      order: 2,
      alphabet: ['a', 'b'],
      counts: { '': [Math.log(0.5), Math.log(0.5)] },
      version: 1,
    };

    const _node: TrieNode = {
      children: {},
      word: null,
      unigramCount: 0,
      bigramCounts: {},
    };

    const _entry: PersonalCacheEntry = {
      candidateId: 'char:a',
      label: 'a',
      kind: 'char',
      selectedAtMs: Date.now(),
    };

    const _cacheData: PersonalCacheData = {
      entries: [_entry],
      halfLifeMs: 86_400_000,
    };

    const _weights: MixtureWeights = {
      charWeight: 0.5,
      wordWeight: 0.3,
      phraseWeight: 0.2,
    };

    // Prove that NgramModel, WordModel, PhraseProvider, and Predictor are
    // structurally compatible with the class implementations.
    const ngram: INgramModel = new NgramModel();
    const word: IWordModel = new WordModel();
    const phrase: PhraseProvider = new NullPhraseProvider();
    const cache = new PersonalCache();
    const predictor: Predictor = new MixturePredictor(ngram, word, phrase, cache, _weights);

    expect(ngram).toBeDefined();
    expect(word).toBeDefined();
    expect(phrase).toBeDefined();
    expect(predictor).toBeDefined();
    expect(_ctx).toBeDefined();
    expect(_data).toBeDefined();
    expect(_node).toBeDefined();
    expect(_cacheData).toBeDefined();
    expect(_weights).toBeDefined();
  });

  it('NullPhraseProvider resolves with []', async () => {
    const provider = new NullPhraseProvider();
    const ctx: PredictorContext = {
      prefix: '',
      sentenceSoFar: '',
      partnerUtterance: '',
      hourOfDay: 0,
      privacy: false,
    };
    const result = await provider.fetchPhrases(ctx);
    expect(result).toEqual([]);
  });
});
