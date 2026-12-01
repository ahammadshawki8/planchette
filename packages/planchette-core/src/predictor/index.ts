// packages/planchette-core/src/predictor/index.ts

export { NgramModel, trainNgramModel } from './NgramModel.js';
export { WordModel, buildTrieFromCorpus } from './WordModel.js';
export { PersonalCache } from './PersonalCache.js';
export { NullPhraseProvider } from './NullPhraseProvider.js';
export { MixturePredictor } from './MixturePredictor.js';

export type {
  PredictorContext,
  NgramModelData,
  TrieNode,
  PersonalCacheEntry,
  PersonalCacheData,
  MixtureWeights,
  Predictor,
  PhraseProvider,
  NgramModel as INgramModel,
  WordModel as IWordModel,
} from './types.js';
