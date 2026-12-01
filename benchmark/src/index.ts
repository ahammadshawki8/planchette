import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { partnerPairs } from '../data/test-sentences.js';
import { loadTestSet } from './data/loader.js';
import { writeCSV } from './output/writeCSV.js';
import { writeMarkdown } from './output/writeMarkdown.js';
import { writeSVG } from './output/writeSVG.js';
import { CachedGroqPhraseProvider } from './providers/CachedGroqPhraseProvider.js';
import { runAblations } from './runner/runAblations.js';

const SEED = 42;
const SAMPLE_SIZE = Number(process.env['BENCH_SAMPLE'] ?? 100);
const PHRASE_MODEL = 'openai/gpt-oss-20b';

async function main(): Promise<void> {
  console.log('Planchette benchmark');
  const resultsDir = fileURLToPath(new URL('../results', import.meta.url));
  if (!existsSync(resultsDir)) mkdirSync(resultsDir, { recursive: true });

  let testSource: 'comm2' | 'fallback' = 'comm2';
  let mainSet: string[];
  try {
    mainSet = loadTestSet('comm2', SEED, SAMPLE_SIZE);
  } catch {
    console.log('COMM2 not found (run npm run fetch-data). Using the fallback test set.');
    testSource = 'fallback';
    mainSet = loadTestSet('fallback', SEED, SAMPLE_SIZE);
  }
  console.log(
    `${String(mainSet.length)} ${testSource} sentences, ${String(partnerPairs.length)} partner pairs`,
  );

  // The key is read from the environment only; answers are cached so reruns need no key.
  const phrases = new CachedGroqPhraseProvider(
    join(resultsDir, 'llm-cache.json'),
    process.env['GROQ_API_KEY'],
    PHRASE_MODEL,
  );
  const results = await runAblations(mainSet, partnerPairs, phrases, (line) => {
    console.log(`  running: ${line}`);
  });
  phrases.save();
  console.log(`LLM calls made this run (not cached): ${String(phrases.uncachedCalls)}`);

  writeCSV(results, join(resultsDir, 'results.csv'));
  writeMarkdown(results, join(resultsDir, 'results.md'), {
    testSource,
    mainSentences: mainSet.length,
    partnerPairs: partnerPairs.length,
    seed: SEED,
    phraseModel: PHRASE_MODEL,
  });
  writeSVG(results, join(resultsDir, 'chart.svg'));
  for (const r of results) {
    const m = r.metrics;
    console.log(
      `${r.set.padEnd(7)} ${m.condition.padEnd(40)} ${m.wordsPerMin.toFixed(2)} wpm  ${m.activationsPerChar.toFixed(2)} act/char  done ${(m.completionRate * 100).toFixed(0)}%`,
    );
  }
}

main().catch((err: unknown) => {
  console.error('Benchmark failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
