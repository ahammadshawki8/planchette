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
import { trainingCorpus } from '../data/trainingCorpus.js';

/**
 * The local predictor. Pass the engine's PersonalCache instance so lines recorded during a session
 * boost predictions immediately (saved data alone would only take effect after a reload).
 */
export function createLocalPredictor(
  cache: PersonalCache | PersonalCacheData | null,
  phraseProvider?: PhraseProvider,
): Predictor {
  const ngramModel = new NgramModel();
  const wordModel = new WordModel();
  const personalCache =
    cache instanceof PersonalCache
      ? cache
      : cache !== null
        ? PersonalCache.deserialize(cache)
        : new PersonalCache();
  const provider = phraseProvider ?? new NullPhraseProvider();

  // Seed corpus plus the generated AAC corpus (+18% words per minute in the benchmark).
  const ngramData = trainNgramModel(trainingCorpus, 5);
  ngramModel.load(ngramData);

  const trieRoot = buildTrieFromCorpus(trainingCorpus);
  wordModel.load(trieRoot);

  const weights = { charWeight: 0.5, wordWeight: 0.3, phraseWeight: 0.2 };
  return new MixturePredictor(ngramModel, wordModel, provider, personalCache, weights);
}
