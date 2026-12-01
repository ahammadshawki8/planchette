import { writeFileSync } from 'node:fs';
import type { Metrics } from '../metrics/calculate.js';
import type { AblationResult } from '../runner/runAblations.js';

export interface RunInfo {
  testSource: 'comm2' | 'fallback';
  mainSentences: number;
  partnerPairs: number;
  seed: number;
  phraseModel: string;
}

function table(rows: readonly Metrics[], savingsLabel: string): string {
  const head = `| Condition | Words/min | Activations/char | Scan steps/char | ${savingsLabel} | Completed |\n|---|---|---|---|---|---|`;
  const body = rows.map(
    (m) =>
      `| ${m.condition} | ${m.wordsPerMin.toFixed(2)} | ${m.activationsPerChar.toFixed(2)} | ${m.scanStepsPerChar.toFixed(2)} | ${(m.activationSavings * 100).toFixed(0)}% | ${(m.completionRate * 100).toFixed(0)}% |`,
  );
  return [head, ...body].join('\n');
}

/** Writes the results tables with the method notes a reader needs to trust them. */
export function writeMarkdown(
  results: readonly AblationResult[],
  path: string,
  info: RunInfo,
): void {
  const source =
    info.testSource === 'comm2'
      ? `${String(info.mainSentences)} sentences sampled (seed ${String(info.seed)}) from COMM2: Keith Vertanen, "A Collection of Conversational AAC-like Communications", ASSETS 2013 (not redistributed; fetched with \`npm run fetch-data -w @planchette/benchmark\`)`
      : `${String(info.mainSentences)} sentences from the original fallback test set (COMM2 not present)`;
  const main = results.filter((r) => r.set === 'main').map((r) => r.metrics);
  const partner = results.filter((r) => r.set === 'partner').map((r) => r.metrics);
  const noisy = results.filter((r) => r.set === 'noise').map((r) => r.metrics);

  const md = `# Planchette benchmark results

A simulated single-switch user who knows the target sentence waits until the highlighted group
holds the best next item (a matching AI phrase, else a word card, else the next letter) and
selects it. Planchette rows use the real core chooser, Seance's candidate preparation and
composition rules, and Seance's chooser settings (dwell 1200 ms adapting between 800 and 2400 ms).
Baselines use a fixed 1200 ms dwell. Every selection adds a 400 ms hold. Words per minute counts
five characters as one word.

## Everyday messages

Test set: ${source}.

${table(main, 'Fewer activations than row-column')}

## With switch noise

The same Planchette setup (letters and word cards) when the switch also fires by accident and
misses presses at the given rate per scan step and per press. The user recovers every accidental
selection with UNDO (a 1.1 s long hold), so every message still comes out exactly right.

${table(noisy, 'Fewer activations than row-column')}

## Answering a partner's question

${String(info.partnerPairs)} partner questions with an expected short answer (original set). The
same engine with AI phrases, without and with the partner's question as context. Here the user
accepts an AI card that means the same as the expected answer: it holds every content word of the
answer, adds at most three, and adds no negation (so "Water, thanks." answers "water please").

${table(partner, 'Fewer activations than row-column')}

AI phrases come from \`${info.phraseModel}\` on Groq with the Seance Worker's prompt, requested at
word boundaries only, and every answer is cached in \`benchmark/results/llm-cache.json\` so the run is
reproducible.
`;
  writeFileSync(path, md, 'utf8');
}
