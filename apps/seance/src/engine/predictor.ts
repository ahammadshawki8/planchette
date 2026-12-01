import {
  NgramModel,
  trainNgramModel,
  WordModel,
  buildTrieFromCorpus,
  PersonalCache,
  NullPhraseProvider,
  MixturePredictor,
} from '@planchette/core';
import type { Predictor, PersonalCacheData, PhraseProvider } from '@planchette/core';
import { seedCorpus } from '../data/seedCorpus.js';

export function createLocalPredictor(
  cacheData: PersonalCacheData | null,
  phraseProvider?: PhraseProvider,
): Predictor {
  const ngramModel = new NgramModel();
  const wordModel = new WordModel();
  const personalCache = cacheData ? PersonalCache.deserialize(cacheData) : new PersonalCache();
  const provider = phraseProvider ?? new NullPhraseProvider();

  // Train from seed corpus
  const ngramData = trainNgramModel(seedCorpus, 5);
  ngramModel.load(ngramData);

  const trieRoot = buildTrieFromCorpus(seedCorpus);
  wordModel.load(trieRoot);

  const weights = { charWeight: 0.5, wordWeight: 0.3, phraseWeight: 0.2 };
  return new MixturePredictor(ngramModel, wordModel, provider, personalCache, weights);
}
