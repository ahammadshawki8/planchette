// packages/planchette-core/src/predictor/NullPhraseProvider.ts

import type { PhraseProvider, PredictorContext } from './types.js';
import type { Candidate } from '../chooser/types.js';

/**
 * No-op PhraseProvider. Used as the default when no server is configured,
 * in privacy mode, and in tests.
 */
export class NullPhraseProvider implements PhraseProvider {
  readonly name = 'null';

  fetchPhrases(_context: PredictorContext): Promise<Candidate[]> {
    return Promise.resolve([]);
  }
}
