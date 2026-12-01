import {
  buildTrieFromCorpus,
  MixturePredictor,
  NgramModel,
  NullPhraseProvider,
  PersonalCache,
  trainNgramModel,
  WordModel,
  type ChooserConfig,
  type PhraseProvider,
  type Predictor,
} from '@planchette/core';
import { trainingCorpus } from '../../../apps/seance/src/data/trainingCorpus.js';
import { typeAlphabetical } from '../baselines/AlphabeticalBaseline.js';
import { typeFrequency } from '../baselines/FrequencyBaseline.js';
import { calculateMetrics, type Metrics, type RunCounts } from '../metrics/calculate.js';
import { SimulatedUser, type NoiseModel } from '../user/SimulatedUser.js';

export interface AblationResult {
  /** Which test set the row belongs to. */
  set: 'main' | 'partner' | 'noise';
  metrics: Metrics;
}

/** The chooser settings Seance ships with (SeanceEngine.buildChooserConfig). */
export const SEANCE_CONFIG: ChooserConfig = {
  k: 3,
  dwellMs: 1200,
  minDwellMs: 800,
  maxDwellMs: 2400,
  dwellDecayMs: 50,
  missedCycleBoostMs: 200,
  controlFloorScore: 0.02,
  reducedMotion: false,
};

/** Seance's predictor (same training corpus, order and weights as apps/seance/src/engine/predictor.ts). */
function makePredictor(opts: { words: boolean; phrases: PhraseProvider | null }): Predictor {
  const ngram = new NgramModel();
  ngram.load(trainNgramModel(trainingCorpus, 5));
  const word = new WordModel();
  if (opts.words) word.load(buildTrieFromCorpus(trainingCorpus));
  const weights = opts.words
    ? { charWeight: 0.5, wordWeight: 0.3, phraseWeight: 0.2 }
    : { charWeight: 1, wordWeight: 0, phraseWeight: 0 };
  return new MixturePredictor(
    ngram,
    word,
    opts.phrases ?? new NullPhraseProvider(),
    new PersonalCache(),
    weights,
  );
}

async function simulate(
  predictor: Predictor,
  targets: readonly string[],
  partners: readonly string[] = [],
  acceptIntent = false,
  noise: NoiseModel | null = null,
): Promise<RunCounts[]> {
  const user = new SimulatedUser(predictor, SEANCE_CONFIG);
  const runs: RunCounts[] = [];
  for (const [i, target] of targets.entries()) {
    const sentenceNoise = noise === null ? null : { ...noise, seed: noise.seed + i };
    runs.push(await user.typeTarget(target, partners[i] ?? '', acceptIntent, sentenceNoise));
  }
  return runs;
}

function baselineRuns(targets: readonly string[], type: typeof typeAlphabetical): RunCounts[] {
  return targets.map((t) => {
    const r = type(t);
    return { ...r, chars: t.length, completed: r.typed === t };
  });
}

/**
 * Main set: two classic single-switch baselines and three Planchette conditions. Partner set
 * (questions with expected answers): the same engine with LLM phrases, without and with the
 * partner's question, so the partner-context gain is measured on identical answers.
 */
export async function runAblations(
  mainSet: readonly string[],
  partnerPairs: ReadonlyArray<{ question: string; answer: string }>,
  phrases: PhraseProvider,
  log: (line: string) => void,
): Promise<AblationResult[]> {
  const rows: AblationResult[] = [];

  log('alphabetical row-column scanning');
  const alpha = calculateMetrics(
    'Row-column scanning (alphabetical)',
    baselineRuns(mainSet, typeAlphabetical),
    null,
  );
  rows.push({ set: 'main', metrics: alpha });
  const base = alpha.activationsPerChar;

  log('frequency-ordered linear scanning');
  rows.push({
    set: 'main',
    metrics: calculateMetrics(
      'Linear scanning (frequency order)',
      baselineRuns(mainSet, typeFrequency),
      base,
    ),
  });

  log('planchette: letters only');
  rows.push({
    set: 'main',
    metrics: calculateMetrics(
      'Planchette: letters only',
      await simulate(makePredictor({ words: false, phrases: null }), mainSet),
      base,
    ),
  });

  log('planchette: letters + words');
  rows.push({
    set: 'main',
    metrics: calculateMetrics(
      'Planchette: + word cards',
      await simulate(makePredictor({ words: true, phrases: null }), mainSet),
      base,
    ),
  });

  log('planchette: letters + words + LLM phrases');
  rows.push({
    set: 'main',
    metrics: calculateMetrics(
      'Planchette: + AI phrases',
      await simulate(makePredictor({ words: true, phrases }), mainSet),
      base,
    ),
  });

  const answers = partnerPairs.map((p) => p.answer);
  const questions = partnerPairs.map((p) => p.question);
  const partnerBase = calculateMetrics(
    'base',
    baselineRuns(answers, typeAlphabetical),
    null,
  ).activationsPerChar;

  // B4: switch noise. Accidental presses per scan step and missed presses, recovered with UNDO.
  for (const rate of [0.02, 0.05, 0.1]) {
    log(`noise ${String(rate * 100)}%`);
    const noise: NoiseModel = { falseRate: rate, missRate: rate, seed: 7 };
    rows.push({
      set: 'noise',
      metrics: calculateMetrics(
        `Planchette with ${String(rate * 100)}% false and missed presses`,
        await simulate(makePredictor({ words: true, phrases: null }), mainSet, [], false, noise),
        base,
      ),
    });
  }

  log('partner set: AI phrases without the question');
  rows.push({
    set: 'partner',
    metrics: calculateMetrics(
      'AI phrases, no partner context',
      await simulate(makePredictor({ words: true, phrases }), answers, [], true),
      partnerBase,
    ),
  });

  log('partner set: AI phrases with the question');
  rows.push({
    set: 'partner',
    metrics: calculateMetrics(
      'AI phrases + partner question',
      await simulate(makePredictor({ words: true, phrases }), answers, questions, true),
      partnerBase,
    ),
  });

  return rows;
}
