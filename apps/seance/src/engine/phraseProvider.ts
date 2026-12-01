import type { PhraseProvider, PredictorContext, Candidate } from '@planchette/core';

interface FetchPhrasesRequest {
  partnerUtterance: string;
  sentenceSoFar: string;
  prefix: string;
  recentLines: string[];
  hourOfDay: number;
}

interface FetchPhrasesResponse {
  phrases: Array<{ text: string; score: number }>;
  degraded?: boolean;
}

export class FetchPhraseProvider implements PhraseProvider {
  readonly name = 'FetchPhraseProvider';
  private cache = new Map<string, Candidate[]>();
  private cacheOrder: string[] = [];

  constructor(
    private readonly baseURL: string,
    // Wrapped: a detached window.fetch throws "Illegal invocation" in browsers.
    private readonly fetchImpl: typeof fetch = (input, init) => fetch(input, init),
  ) {}

  async fetchPhrases(context: PredictorContext): Promise<Candidate[]> {
    if (context.privacy) return [];

    const request: FetchPhrasesRequest = {
      partnerUtterance: context.partnerUtterance,
      sentenceSoFar: context.sentenceSoFar,
      prefix: context.prefix,
      recentLines: [],
      hourOfDay: context.hourOfDay,
    };

    const cacheKey = JSON.stringify(request);
    const cached = this.cache.get(cacheKey);
    if (cached) {
      this.touchCache(cacheKey);
      return cached;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1500);

    try {
      const res = await this.fetchImpl(`${this.baseURL}/api/phrases`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!res.ok) return [];

      const data = (await res.json()) as FetchPhrasesResponse;
      if (data.degraded) return [];

      const candidates: Candidate[] = data.phrases.map((p, i) => ({
        id: `phrase:${i}`,
        label: p.text,
        kind: 'phrase',
        score: Number.isFinite(p.score) && p.score >= 0 ? p.score : 0,
      }));

      this.putCache(cacheKey, candidates);
      return candidates;
    } catch {
      clearTimeout(timeoutId);
      return [];
    }
  }

  private putCache(key: string, value: Candidate[]): void {
    if (this.cache.has(key)) {
      this.touchCache(key);
      return;
    }
    if (this.cacheOrder.length >= 20) {
      const oldest = this.cacheOrder.shift();
      if (oldest) this.cache.delete(oldest);
    }
    this.cache.set(key, value);
    this.cacheOrder.push(key);
  }

  private touchCache(key: string): void {
    const idx = this.cacheOrder.indexOf(key);
    if (idx !== -1) {
      this.cacheOrder.splice(idx, 1);
      this.cacheOrder.push(key);
    }
  }
}
