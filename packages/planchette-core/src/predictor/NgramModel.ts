// packages/planchette-core/src/predictor/NgramModel.ts

import type { NgramModel as INgramModel, NgramModelData } from './types.js';

/**
 * Character n-gram model with interpolated back-off.
 *
 * Load once with `load(data)` then call `query(context)` synchronously.
 * Returns a uniform distribution if the model has not been loaded yet.
 */
export class NgramModel implements INgramModel {
  private data: NgramModelData | null = null;

  /**
   * Deserializes model data. All subsequent queries are synchronous.
   *
   * @param data - NgramModelData produced by the build script.
   */
  load(data: NgramModelData): void {
    this.data = data;
  }

  /**
   * Returns a probability distribution over every character in the alphabet.
   * Back-off: if the full context key is absent, progressively shorter suffixes
   * are tried until "" (the unigram fallback).
   * All scores are positive and sum to 1 within 1e-9.
   *
   * @param context - Characters typed so far (prefix). May be any length.
   */
  query(context: string): Map<string, number> {
    if (this.data === null) {
      return this.uniformDistribution([]);
    }

    const { order, alphabet, counts } = this.data;

    if (alphabet.length === 0) {
      return new Map();
    }

    // Try contexts from longest to shortest, then unigram ("").
    const maxCtxLen = order - 1;
    for (let len = Math.min(maxCtxLen, context.length); len >= 0; len--) {
      const key = context.slice(context.length - len);
      const row = counts[key];
      if (row !== undefined && row.length === alphabet.length) {
        return this.rowToDistribution(alphabet, row);
      }
    }

    // Model has an alphabet but no entries at all; return uniform.
    return this.uniformDistribution(alphabet);
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private rowToDistribution(alphabet: string[], row: number[]): Map<string, number> {
    // The stored values are log-probabilities. Convert to probabilities and
    // normalize to handle any floating-point drift.
    const probs = row.map((lp) => {
      const p = Math.exp(lp);
      return Number.isFinite(p) && p > 0 ? p : 0;
    });

    const total = probs.reduce((s, p) => s + p, 0);

    // If all entries are non-positive after exponentiation, treat them as
    // log-probabilities that may already be in linear space (allow fallback).
    if (total <= 0) {
      return this.uniformDistribution(alphabet);
    }

    const dist = new Map<string, number>();
    for (let i = 0; i < alphabet.length; i++) {
      const ch = alphabet[i];
      const p = probs[i];
      if (ch !== undefined && p !== undefined) {
        dist.set(ch, p / total);
      }
    }
    return dist;
  }

  private uniformDistribution(alphabet: string[]): Map<string, number> {
    const chars = alphabet.length > 0 ? alphabet : (this.data?.alphabet ?? []);
    if (chars.length === 0) return new Map();
    const p = 1 / chars.length;
    const dist = new Map<string, number>();
    for (const ch of chars) {
      dist.set(ch, p);
    }
    return dist;
  }
}

// ---------------------------------------------------------------------------
// Build-time helper: train a minimal NgramModelData from a plain-text corpus.
// Used only in tests and the build script; not part of the runtime bundle.
// ---------------------------------------------------------------------------

/**
 * Trains an interpolated Kneser-Ney style n-gram model from a plain-text corpus.
 * Returns an NgramModelData that can be passed to NgramModel.load().
 *
 * This is NOT the full offline build script; it is a convenience for tests and
 * small corpora. The offline script (scripts/train-ngram.mjs) uses the same
 * algorithm at scale.
 *
 * @param corpus   - Plain UTF-8 text.
 * @param order    - N-gram order (default 5).
 * @param alphabet - Characters to include. Defaults to a-z, space and newline.
 */
export function trainNgramModel(corpus: string, order = 5, alphabet?: string[]): NgramModelData {
  const alpha: string[] = alphabet ?? buildDefaultAlphabet();
  const alphaSet = new Set(alpha);

  // Normalize corpus: keep only alphabet characters.
  const text = corpus
    .split('')
    .map((ch) => (alphaSet.has(ch) ? ch : ' '))
    .join('');

  // Count raw n-grams.
  // ngCounts[contextKey][char] = raw count
  const ngCounts = new Map<string, Map<string, number>>();

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === undefined || !alphaSet.has(ch)) continue;
    // Add to all context lengths from 0 to order-1.
    for (let len = 0; len < order && len <= i; len++) {
      const key = text.slice(i - len, i);
      let ctxMap = ngCounts.get(key);
      if (ctxMap === undefined) {
        ctxMap = new Map();
        ngCounts.set(key, ctxMap);
      }
      ctxMap.set(ch, (ctxMap.get(ch) ?? 0) + 1);
    }
  }

  // Compute continuation counts for unigram Kneser-Ney base:
  // |{c : count(c, w) > 0}|
  const continuation = new Map<string, number>();
  for (const [ctx, charMap] of ngCounts) {
    if (ctx.length !== order - 1 || order < 2) continue;
    for (const [ch] of charMap) {
      continuation.set(ch, (continuation.get(ch) ?? 0) + 1);
    }
  }
  const contTotal = Array.from(continuation.values()).reduce((s, v) => s + v, 0);

  // Compute smoothed log-probabilities using interpolated Kneser-Ney.
  const D = 0.75;
  const counts: Record<string, number[]> = {};

  // For each context length, compute the distribution.
  const contextKeys = new Set<string>();
  contextKeys.add(''); // unigram fallback always present
  for (const key of ngCounts.keys()) {
    contextKeys.add(key);
  }

  // Interpolated probabilities per context, memoized: each context interpolates its own
  // discounted counts with the (already computed) distribution of its one-shorter suffix.
  const memo = new Map<string, number[]>();
  const interpolated = (ctx: string): number[] => {
    const cached = memo.get(ctx);
    if (cached !== undefined) return cached;
    const lower =
      ctx.length === 0
        ? alpha.map((ch) =>
            contTotal > 0 ? (continuation.get(ch) ?? 0) / contTotal : 1 / alpha.length,
          )
        : interpolated(ctx.slice(1));
    const ctxMap = ngCounts.get(ctx);
    let total = 0;
    if (ctxMap !== undefined) for (const v of ctxMap.values()) total += v;
    let result = lower;
    if (total > 0 && ctxMap !== undefined) {
      const lambda = (D * ctxMap.size) / total;
      result = alpha.map(
        (ch, i) => Math.max((ctxMap.get(ch) ?? 0) - D, 0) / total + lambda * lower[i]!,
      );
    }
    memo.set(ctx, result);
    return result;
  };

  for (const key of contextKeys) {
    counts[key] = interpolated(key).map((p) => Math.log(Math.max(p, 1e-10)));
  }

  return { order, alphabet: alpha, counts, version: 1 };
}

/** Default alphabet: lowercase a-z, space, newline. */
function buildDefaultAlphabet(): string[] {
  const alpha: string[] = [];
  for (let c = 97; c <= 122; c++) alpha.push(String.fromCharCode(c));
  alpha.push(' ', '\n');
  return alpha;
}
