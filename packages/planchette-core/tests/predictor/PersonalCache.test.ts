// packages/planchette-core/tests/predictor/PersonalCache.test.ts

import { describe, it, expect, vi } from 'vitest';
import { PersonalCache } from '../../src/predictor/PersonalCache.js';
import type { Candidate } from '../../src/chooser/types.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function cand(id: string, score: number): Candidate {
  return { id, label: id, kind: 'char', score };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('PersonalCache', () => {
  it('boost increases score of a recently recorded candidate', () => {
    const cache = new PersonalCache();
    const c = cand('char:a', 0.1);
    cache.record(c);

    const [result] = cache.boost([c]);
    expect(result?.score).toBeGreaterThan(c.score);
  });

  it('boost factor is exactly 2.0 at age 0 (score doubled)', () => {
    // We control Date.now() to freeze time at t=0.
    vi.useFakeTimers();
    vi.setSystemTime(1000);

    const cache = new PersonalCache(86_400_000);
    const c = cand('char:b', 0.1);
    cache.record(c);
    // Still at the same timestamp.
    const [result] = cache.boost([c]);

    vi.useRealTimers();

    // 1 + exp(0) = 2.0 -> score * 2.0
    expect(result?.score).toBeCloseTo(0.2, 10);
  });

  it('boost factor decays with age: at half-life the multiplier is 1.5', () => {
    vi.useFakeTimers();
    const halfLifeMs = 10_000;
    vi.setSystemTime(0);

    const cache = new PersonalCache(halfLifeMs);
    const c = cand('char:c', 0.1);
    cache.record(c);

    // Advance to exactly one half-life.
    vi.setSystemTime(halfLifeMs);
    const [result] = cache.boost([c]);

    vi.useRealTimers();

    // 1 + exp(-ln(2)) = 1 + 0.5 = 1.5 -> score * 1.5
    expect(result?.score).toBeCloseTo(0.15, 8);
  });

  it('boost never reduces a score below its pre-boost value', () => {
    const cache = new PersonalCache(1); // halfLife = 1 ms (decays fast)
    const c = cand('char:d', 0.5);
    // Record, then wait effectively "forever" by using a very old timestamp.
    // We simulate this by directly serializing + deserializing with an old entry.
    const serialized = cache.serialize();
    serialized.entries.push({
      candidateId: 'char:d',
      label: 'd',
      kind: 'char',
      selectedAtMs: Date.now() - 1_000_000, // 1000 s ago, halfLife=1ms => factor ~= 1
    });
    const restoredCache = PersonalCache.deserialize(serialized);
    const [result] = restoredCache.boost([c]);
    expect(result?.score).toBeGreaterThanOrEqual(c.score);
  });

  it('circular buffer evicts oldest entry after 100 selections', () => {
    const cache = new PersonalCache();
    for (let i = 0; i < 101; i++) {
      cache.record(cand(`char:${i}`, 0.01));
    }
    expect(cache.size).toBe(100);
  });

  it('serialize / deserialize round-trip preserves entries and halfLifeMs', () => {
    const cache = new PersonalCache(12_000);
    cache.record(cand('word:hello', 0.2));
    cache.record(cand('char:a', 0.05));

    const data = cache.serialize();
    const restored = PersonalCache.deserialize(data);

    expect(restored.size).toBe(2);
    // Boost should still work after round-trip.
    const c = cand('word:hello', 0.2);
    const [boosted] = restored.boost([c]);
    expect(boosted?.score).toBeGreaterThanOrEqual(c.score);
  });

  it('boost is a no-op for candidates not in the cache', () => {
    const cache = new PersonalCache();
    const c = cand('char:z', 0.42);
    const [result] = cache.boost([c]);
    expect(result?.score).toBe(0.42);
  });

  it('empty cache: boost returns candidates unchanged', () => {
    const cache = new PersonalCache();
    const candidates = [cand('a', 0.3), cand('b', 0.7)];
    const result = cache.boost(candidates);
    expect(result[0]?.score).toBe(0.3);
    expect(result[1]?.score).toBe(0.7);
  });

  it('multiple records for the same candidate use the max (most recent) boost', () => {
    vi.useFakeTimers();
    const halfLifeMs = 10_000;
    const cache = new PersonalCache(halfLifeMs);
    const c = cand('char:e', 0.1);

    vi.setSystemTime(0);
    cache.record(c); // older selection

    vi.setSystemTime(halfLifeMs); // 1 half-life later
    cache.record(c); // newer selection

    // At current time (halfLifeMs), the newer entry has age 0 -> factor 2.0.
    const [result] = cache.boost([c]);

    vi.useRealTimers();

    expect(result?.score).toBeCloseTo(0.2, 8);
  });
});
