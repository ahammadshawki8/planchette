/** Per-sentence counts every condition produces (simulated user or baseline). */
export interface RunCounts {
  chars: number;
  activations: number;
  scanSteps: number;
  timeMs: number;
  completed: boolean;
}

export interface Metrics {
  condition: string;
  sentences: number;
  completionRate: number;
  activationsPerChar: number;
  scanStepsPerChar: number;
  charsPerMin: number;
  wordsPerMin: number;
  /** 1 - activations per char / the alphabetical baseline's activations per char. */
  activationSavings: number;
}

/** Five characters (including the space) count as one word, the usual text-entry convention. */
export const CHARS_PER_WORD = 5;

/** Aggregates runs over a test set; per-character rates use completed sentences only. */
export function calculateMetrics(
  condition: string,
  runs: readonly RunCounts[],
  baselineActivationsPerChar: number | null,
): Metrics {
  const done = runs.filter((r) => r.completed);
  const chars = done.reduce((s, r) => s + r.chars, 0);
  const activations = done.reduce((s, r) => s + r.activations, 0);
  const scanSteps = done.reduce((s, r) => s + r.scanSteps, 0);
  const timeMs = done.reduce((s, r) => s + r.timeMs, 0);
  const activationsPerChar = chars > 0 ? activations / chars : 0;
  const charsPerMin = timeMs > 0 ? chars / (timeMs / 60_000) : 0;
  return {
    condition,
    sentences: runs.length,
    completionRate: runs.length > 0 ? done.length / runs.length : 0,
    activationsPerChar,
    scanStepsPerChar: chars > 0 ? scanSteps / chars : 0,
    charsPerMin,
    wordsPerMin: charsPerMin / CHARS_PER_WORD,
    activationSavings:
      baselineActivationsPerChar !== null && baselineActivationsPerChar > 0
        ? 1 - activationsPerChar / baselineActivationsPerChar
        : 0,
  };
}
