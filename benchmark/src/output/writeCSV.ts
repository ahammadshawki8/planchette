import { writeFileSync } from 'node:fs';
import type { AblationResult } from '../runner/runAblations.js';

/** Writes one row per condition with every metric. */
export function writeCSV(results: readonly AblationResult[], path: string): void {
  const header =
    'set,condition,sentences,completion_rate,activations_per_char,scan_steps_per_char,chars_per_min,words_per_min,activation_savings_vs_row_column';
  const rows = results.map(({ set, metrics: m }) =>
    [
      set,
      `"${m.condition}"`,
      m.sentences,
      m.completionRate.toFixed(3),
      m.activationsPerChar.toFixed(3),
      m.scanStepsPerChar.toFixed(3),
      m.charsPerMin.toFixed(2),
      m.wordsPerMin.toFixed(2),
      m.activationSavings.toFixed(3),
    ].join(','),
  );
  writeFileSync(path, [header, ...rows].join('\n') + '\n', 'utf8');
}
