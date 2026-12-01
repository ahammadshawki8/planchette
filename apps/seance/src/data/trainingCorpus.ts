import { generatedCorpus } from './generatedCorpus.js';
import { seedCorpus } from './seedCorpus.js';

/** Everything the local letter and word models learn from. */
export const trainingCorpus = `${seedCorpus}
${generatedCorpus}`;
