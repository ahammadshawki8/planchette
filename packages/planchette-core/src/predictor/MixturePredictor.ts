// packages/planchette-core/src/predictor/MixturePredictor.ts

import type {
  Predictor,
  PredictorContext,
  MixtureWeights,
  NgramModel,
  WordModel,
  PhraseProvider,
} from './types.js';
import type { Candidate } from '../chooser/types.js';
import type { PersonalCache } from './PersonalCache.js';

/** Default floor score for control candidates (SPACE, BACKSPACE, SPEAK). */
const DEFAULT_CONTROL_FLOOR = 0.02;

/** Control candidates always present in the distribution. */
const CONTROL_LABELS = ['SPACE', 'BACKSPACE', 'SPEAK'] as const;

/**
 * Races a promise against a timeout, resolving with `fallback` if the promise
 * does not settle within `ms` milliseconds. Errors from the promise also
 * resolve with `fallback`.
 */
function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  const timeout = new Promise<T>((resolve) => {
    const id = setTimeout(() => resolve(fallback), ms);
    // Avoid keeping Node.js alive in test environments.
    if (typeof id === 'object' && 'unref' in id) {
      (id as { unref(): void }).unref();
    }
  });
  return Promise.race([promise.catch(() => fallback), timeout]);
}

/** Normalize a candidate array so scores sum to 1. NaN treated as 0. */
function normalize(candidates: Candidate[]): Candidate[] {
  const sanitized = candidates.map((c) => ({
    ...c,
    score: Number.isFinite(c.score) && c.score >= 0 ? c.score : 0,
  }));
  const total = sanitized.reduce((s, c) => s + c.score, 0);
  if (total <= 0) {
    const p = 1 / sanitized.length;
    return sanitized.map((c) => ({ ...c, score: p }));
  }
  return sanitized.map((c) => ({ ...c, score: c.score / total }));
}

/**
 * Extracts the last word from sentenceSoFar for bigram scoring.
 */
function lastWord(sentenceSoFar: string): string {
  const words = sentenceSoFar.trim().split(/\s+/);
  return words[words.length - 1] ?? '';
}

/**
 * Converts a character probability map to Candidate[].
 */
function ngramToCandidates(dist: Map<string, number>): Candidate[] {
  const result: Candidate[] = [];
  for (const [ch, score] of dist) {
    result.push({
      id: `char:${ch}`,
      label: ch === ' ' ? 'SPACE' : ch === '\n' ? 'NEWLINE' : ch,
      kind: 'char',
      score,
    });
  }
  return result;
}

/**
 * Merges candidates from multiple sources using weighted combination.
 * Candidates with the same id accumulate their weighted scores.
 *
 * phraseEmpty === true means the phrase weight is redistributed proportionally
 * to char and word.
 */
function mix(
  chars: Candidate[],
  words: Candidate[],
  phrases: Candidate[],
  weights: MixtureWeights,
  phraseEmpty: boolean,
): Candidate[] {
  const effectivePhraseWeight = phraseEmpty ? 0 : weights.phraseWeight;
  const rawTotal = weights.charWeight + weights.wordWeight + effectivePhraseWeight;
  const total = rawTotal > 0 ? rawTotal : 1;

  const charW = weights.charWeight / total;
  const wordW = weights.wordWeight / total;
  const phraseW = effectivePhraseWeight / total;

  const merged = new Map<string, Candidate>();

  const addWeighted = (candidates: Candidate[], weight: number) => {
    for (const c of candidates) {
      const existing = merged.get(c.id);
      if (existing !== undefined) {
        merged.set(c.id, { ...existing, score: existing.score + c.score * weight });
      } else {
        merged.set(c.id, { ...c, score: c.score * weight });
      }
    }
  };

  addWeighted(chars, charW);
  addWeighted(words, wordW);
  addWeighted(phrases, phraseW);

  return Array.from(merged.values());
}

/**
 * Ensures SPACE, BACKSPACE, and SPEAK control candidates exist and have at
 * least `floorScore` score. Existing candidates are only upgraded, never
 * downgraded.
 */
function addControls(candidates: Candidate[], floorScore: number): Candidate[] {
  const result = candidates.slice();
  for (const label of CONTROL_LABELS) {
    const id = `control:${label}`;
    const existing = result.find((c) => c.id === id);
    if (existing === undefined) {
      result.push({ id, label, kind: 'control', score: floorScore });
    } else if (existing.score < floorScore) {
      const idx = result.indexOf(existing);
      result[idx] = { ...existing, score: floorScore };
    }
  }
  return result;
}

/**
 * Combines the character n-gram model, word trie, and phrase provider into one
 * normalized candidate distribution.
 *
 * - Char and word models run synchronously.
 * - Phrase provider is awaited with a 1500 ms timeout; failures resolve with [].
 * - Privacy mode skips the phrase provider entirely.
 * - Control candidates (SPACE, BACKSPACE, SPEAK) always appear with a floor score.
 * - The final distribution always sums to 1 within 1e-9 and contains no NaN or
 *   negative scores.
 */
export class MixturePredictor implements Predictor {
  private readonly controlFloorScore: number;

  constructor(
    private readonly ngram: NgramModel,
    private readonly word: WordModel,
    private readonly phrase: PhraseProvider,
    private readonly cache: PersonalCache,
    private readonly weights: MixtureWeights,
    controlFloorScore = DEFAULT_CONTROL_FLOOR,
  ) {
    this.controlFloorScore = controlFloorScore;
  }

  /**
   * Produces a normalized probability distribution over candidates.
   *
   * @param context - Current predictor context.
   */
  async predict(context: PredictorContext): Promise<Candidate[]> {
    // 1. Run char and word models synchronously.
    // The character model conditions on the whole message so far (sentenceSoFar is the text
    // before the current word), so the first letter of a word is predicted from the words before it.
    const charCandidates = ngramToCandidates(
      this.ngram.query(context.sentenceSoFar + context.prefix),
    );
    const prevW = lastWord(context.sentenceSoFar);
    const wordCandidates = this.word.query(context.prefix, prevW);

    // 2. Fetch phrases with timeout; never block char/word on failure.
    let phraseCandidates: Candidate[] = [];
    if (!context.privacy) {
      phraseCandidates = await withTimeout(this.phrase.fetchPhrases(context), 1500, []);
    }

    // 3. Mix.
    const mixed = mix(
      charCandidates,
      wordCandidates,
      phraseCandidates,
      this.weights,
      phraseCandidates.length === 0,
    );

    // 4. Apply personal recency boost.
    const boosted = this.cache.boost(mixed);

    // 5. Add control candidates with floor score.
    const withControls = addControls(boosted, this.controlFloorScore);

    // 6. Normalize.
    return normalize(withControls);
  }
}
