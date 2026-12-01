import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FetchPhraseProvider } from '../src/engine/phraseProvider.js';
import type { PredictorContext } from '@planchette/core';
import * as fc from 'fast-check';

describe('FetchPhraseProvider', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  const mockContext: PredictorContext = {
    prefix: 'w',
    sentenceSoFar: 'I want',
    partnerUtterance: 'Do you want tea?',
    hourOfDay: 10,
    privacy: false,
  };

  it('returns empty array when privacy is true', async () => {
    const mockFetch = vi.fn();
    const provider = new FetchPhraseProvider('http://localhost', mockFetch);

    const result = await provider.fetchPhrases({ ...mockContext, privacy: true });

    expect(result).toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('fetches phrases from /api/phrases', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          phrases: [
            { text: 'Water please', score: 0.6 },
            { text: 'Tea please', score: 0.4 },
          ],
        }),
        { status: 200 },
      ),
    );
    const provider = new FetchPhraseProvider('http://localhost', mockFetch);

    const result = await provider.fetchPhrases(mockContext);

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({
      id: 'phrase:0',
      label: 'Water please',
      kind: 'phrase',
      score: 0.6,
    });
    expect(mockFetch).toHaveBeenCalledWith(
      'http://localhost/api/phrases',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  });

  it('aborts after 1500 ms with fake timers', async () => {
    // A slow server that, like real fetch, rejects when the request is aborted.
    let aborted = false;
    const mockFetch = vi.fn().mockImplementation(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            aborted = true;
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );
    const provider = new FetchPhraseProvider('http://localhost', mockFetch);

    const promise = provider.fetchPhrases(mockContext);
    await vi.advanceTimersByTimeAsync(1500);
    const result = await promise;

    expect(aborted).toBe(true);
    expect(result).toEqual([]);
  });

  it('returns empty array on degraded response', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ phrases: [], degraded: true }), { status: 200 }),
      );
    const provider = new FetchPhraseProvider('http://localhost', mockFetch);

    const result = await provider.fetchPhrases(mockContext);

    expect(result).toEqual([]);
  });

  it('returns empty array on fetch error', async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error('Network error'));
    const provider = new FetchPhraseProvider('http://localhost', mockFetch);

    const result = await provider.fetchPhrases(mockContext);

    expect(result).toEqual([]);
  });

  it('returns empty array on non-ok response', async () => {
    const mockFetch = vi.fn().mockResolvedValue(new Response('error', { status: 500 }));
    const provider = new FetchPhraseProvider('http://localhost', mockFetch);

    const result = await provider.fetchPhrases(mockContext);

    expect(result).toEqual([]);
  });

  it('caches responses', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ phrases: [{ text: 'Cached', score: 1.0 }] }), {
        status: 200,
      }),
    );
    const provider = new FetchPhraseProvider('http://localhost', mockFetch);

    await provider.fetchPhrases(mockContext);
    const result = await provider.fetchPhrases(mockContext);

    expect(result).toHaveLength(1);
    expect(result[0]?.label).toBe('Cached');
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('evicts oldest entry when cache exceeds 20', async () => {
    const mockFetch = vi.fn().mockImplementation((url, opts) => {
      const body = JSON.parse((opts as { body: string }).body) as { prefix: string };
      return Promise.resolve(
        new Response(JSON.stringify({ phrases: [{ text: `Phrase ${body.prefix}`, score: 1.0 }] }), {
          status: 200,
        }),
      );
    });
    const provider = new FetchPhraseProvider('http://localhost', mockFetch);

    // Fill cache with 20 entries
    for (let i = 0; i < 20; i++) {
      await provider.fetchPhrases({ ...mockContext, prefix: `prefix${i}` });
    }

    // Add 21st entry
    await provider.fetchPhrases({ ...mockContext, prefix: 'new' });

    // First entry should be evicted
    mockFetch.mockClear();
    await provider.fetchPhrases({ ...mockContext, prefix: 'prefix0' });

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('touches cache on hit, moving entry to end', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ phrases: [{ text: 'First', score: 1.0 }] }), { status: 200 }),
      );
    const provider = new FetchPhraseProvider('http://localhost', mockFetch);

    await provider.fetchPhrases(mockContext);

    // Fill cache with 19 more entries
    for (let i = 0; i < 19; i++) {
      await provider.fetchPhrases({ ...mockContext, prefix: `other${i}` });
    }

    // Access first entry again (cache hit)
    mockFetch.mockClear();
    await provider.fetchPhrases(mockContext);
    expect(mockFetch).not.toHaveBeenCalled();

    // Add 21st entry; first entry should NOT be evicted because it was touched
    await provider.fetchPhrases({ ...mockContext, prefix: 'newest' });

    mockFetch.mockClear();
    await provider.fetchPhrases(mockContext);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('sanitizes NaN and negative scores', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          phrases: [
            { text: 'Valid', score: 0.5 },
            { text: 'NaN', score: NaN },
            { text: 'Negative', score: -1 },
            { text: 'Infinity', score: Infinity },
          ],
        }),
        { status: 200 },
      ),
    );
    const provider = new FetchPhraseProvider('http://localhost', mockFetch);

    const result = await provider.fetchPhrases(mockContext);

    expect(result[0]?.score).toBe(0.5);
    expect(result[1]?.score).toBe(0);
    expect(result[2]?.score).toBe(0);
    expect(result[3]?.score).toBe(0);
  });
});

describe('Property: P-PC-1 (phrase provider well-formed)', () => {
  it('returns well-formed candidates for any response body', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({
            text: fc.string({ minLength: 1, maxLength: 60 }),
            score: fc.oneof(fc.double(), fc.constant(NaN), fc.constant(-1), fc.constant(Infinity)),
          }),
        ),
        async (phrases) => {
          const mockFetch = vi
            .fn()
            .mockResolvedValue(new Response(JSON.stringify({ phrases }), { status: 200 }));
          const provider = new FetchPhraseProvider('http://localhost', mockFetch);

          const result = await provider.fetchPhrases({
            prefix: '',
            sentenceSoFar: '',
            partnerUtterance: '',
            hourOfDay: 0,
            privacy: false,
          });

          // All ids are unique
          const ids = result.map((c) => c.id);
          expect(new Set(ids).size).toBe(ids.length);

          // All scores are finite and non-negative
          for (const c of result) {
            expect(Number.isFinite(c.score)).toBe(true);
            expect(c.score).toBeGreaterThanOrEqual(0);
            expect(c.kind).toBe('phrase');
          }
        },
      ),
      { numRuns: 50 },
    );
  });
});
