// Speed experiments: one factor at a time, same 100 COMM2 test messages as the main benchmark.
// Run: npx tsx benchmark/src/experiments.ts   (no API key needed)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  buildTrieFromCorpus,
  MixturePredictor,
  NgramModel,
  NullPhraseProvider,
  PersonalCache,
  trainNgramModel,
  WordModel,
  type ChooserConfig,
  type Predictor,
} from '@planchette/core';
import { seedCorpus } from '../../apps/seance/src/data/seedCorpus.js';
import { calculateMetrics } from './metrics/calculate.js';
import { SEANCE_CONFIG } from './runner/runAblations.js';
import { normalizeText, SimulatedUser } from './user/SimulatedUser.js';
import { seedRandom, shuffle } from './util/prng.js';

const path = fileURLToPath(new URL('../data/external/comm2.txt', import.meta.url));
const all = readFileSync(path, 'utf-8')
  .split('\n')
  .map((l) => normalizeText(l.split('\t')[1] ?? '').trim())
  .filter((l) => l.length > 0);
shuffle(all, seedRandom(42));
const test = all.slice(0, 100);
const train = all.slice(100).join('\n');

function predictor(corpus: string, words: boolean): Predictor {
  const ngram = new NgramModel();
  ngram.load(trainNgramModel(corpus, 5));
  const word = new WordModel();
  if (words) word.load(buildTrieFromCorpus(corpus));
  return new MixturePredictor(
    ngram,
    word,
    new NullPhraseProvider(),
    new PersonalCache(),
    words
      ? { charWeight: 0.5, wordWeight: 0.3, phraseWeight: 0.2 }
      : { charWeight: 1, wordWeight: 0, phraseWeight: 0 },
  );
}

/** Hides the words before the current one, to measure what sentence context is worth. */
function prefixOnly(p: Predictor): Predictor {
  return { predict: (ctx) => p.predict({ ...ctx, sentenceSoFar: '' }) };
}

async function run(
  name: string,
  p: Predictor,
  config: ChooserConfig = SEANCE_CONFIG,
): Promise<void> {
  const user = new SimulatedUser(p, config);
  const runs = [];
  for (const t of test) runs.push(await user.typeTarget(t));
  const m = calculateMetrics(name, runs, null);
  console.log(
    `${name.padEnd(52)} ${m.wordsPerMin.toFixed(2)} wpm  ${m.activationsPerChar.toFixed(2)} act/char  ${m.scanStepsPerChar.toFixed(2)} steps/char  done ${(m.completionRate * 100).toFixed(0)}%`,
  );
}

const seedOnly = seedCorpus;
const comm2Train = train;
const both = `${seedCorpus}\n${train}`;

const GENERATED = fileURLToPath(new URL('../data/generated-corpus.txt', import.meta.url));
const generated = readFileSync(GENERATED, 'utf-8');
const shippable = `${seedCorpus}
${generated}`;

await run('seed corpus (today), k=2', predictor(seedOnly, true));
await run('seed + generated corpus (shippable), k=2', predictor(shippable, true));
await run('seed + generated corpus (shippable), k=3', predictor(shippable, true), {
  ...SEANCE_CONFIG,
  k: 3,
});
await run('seed + COMM2-train (in-domain upper bound), k=3', predictor(both, true), {
  ...SEANCE_CONFIG,
  k: 3,
});
await run('COMM2-train only, sentence context, k=2', predictor(comm2Train, true));
await run('seed corpus, prefix-only context, k=2', prefixOnly(predictor(seedOnly, true)));
