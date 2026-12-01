// packages/planchette-core/src/predictor/PersonalCache.ts

import type { PersonalCacheData, PersonalCacheEntry } from './types.js';
import type { Candidate } from '../chooser/types.js';

const MAX_ENTRIES = 100;
const DEFAULT_HALF_LIFE_MS = 86_400_000; // 24 hours

/**
 * Circular buffer of the user's recent selections.
 *
 * `boost()` applies a recency multiplier that starts at 2.0 (just selected)
 * and decays toward 1.0 as the entry ages. The multiplier is always >= 1,
 * so a candidate's score is never reduced below its pre-boost value (REQ-5.5).
 */
export class PersonalCache {
  private entries: PersonalCacheEntry[];
  private halfLifeMs: number;

  constructor(halfLifeMs = DEFAULT_HALF_LIFE_MS) {
    this.entries = [];
    this.halfLifeMs = halfLifeMs;
  }

  /** Forgets everything (the user deleted their personal data). */
  clear(): void {
    this.entries = [];
  }

  /** Replaces the contents in place with imported data (callers keep their reference). */
  restore(data: PersonalCacheData): void {
    const loaded = PersonalCache.deserialize(data);
    this.entries = loaded.entries;
    this.halfLifeMs = loaded.halfLifeMs;
  }

  /**
   * Records a chosen candidate. Evicts the oldest entry when the buffer reaches
   * MAX_ENTRIES.
   *
   * @param candidate - The candidate the user selected.
   */
  record(candidate: Candidate): void {
    const entry: PersonalCacheEntry = {
      candidateId: candidate.id,
      label: candidate.label,
      kind: candidate.kind,
      selectedAtMs: Date.now(),
    };
    this.entries.push(entry);
    if (this.entries.length > MAX_ENTRIES) {
      this.entries.shift();
    }
  }

  /**
   * Applies recency boost to candidates that appear in the cache.
   *
   * The multiplier for an entry is `1 + exp(-age * ln(2) / halfLifeMs)`:
   * - At age 0 (just selected): multiplier = 2.0.
   * - At age = halfLifeMs: multiplier = 1.5.
   * - As age -> infinity: multiplier -> 1.0.
   *
   * Because the multiplier is always >= 1, REQ-5.5 is guaranteed.
   *
   * @param candidates - Mutable array of candidates to boost in place.
   */
  boost(candidates: Candidate[]): Candidate[] {
    if (this.entries.length === 0) return candidates;

    const nowMs = Date.now();

    // Build a map from candidateId to max boost factor (in case the same
    // candidate was selected multiple times).
    const boostMap = new Map<string, number>();
    for (const entry of this.entries) {
      const age = nowMs - entry.selectedAtMs;
      const factor = 1 + Math.exp((-age * Math.LN2) / this.halfLifeMs);
      const existing = boostMap.get(entry.candidateId) ?? 1;
      if (factor > existing) boostMap.set(entry.candidateId, factor);
    }

    return candidates.map((c) => {
      const factor = boostMap.get(c.id);
      if (factor === undefined || factor <= 1) return c;
      // Never reduce score; factor is always >= 1 here.
      return { ...c, score: c.score * factor };
    });
  }

  /**
   * Serializes the cache to a plain JSON-compatible object.
   */
  serialize(): PersonalCacheData {
    return {
      entries: this.entries.slice(),
      halfLifeMs: this.halfLifeMs,
    };
  }

  /**
   * Restores a cache from a serialized object.
   *
   * @param data - Object returned by a previous `serialize()` call.
   */
  static deserialize(data: PersonalCacheData): PersonalCache {
    const cache = new PersonalCache(data.halfLifeMs);
    cache.entries = data.entries.slice(0, MAX_ENTRIES);
    return cache;
  }

  /** Number of entries currently stored. */
  get size(): number {
    return this.entries.length;
  }
}
