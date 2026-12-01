import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Candidate, PhraseProvider, PredictorContext } from '@planchette/core';

type CacheFile = Record<string, Array<{ text: string; score: number }>>;

const SYSTEM_PROMPT = `You are helping a person who cannot speak. They use a communication board to reply.
Given what their conversation partner said and the start of their reply, suggest 6 to 8 short
first-person replies they would likely choose, each under 60 characters, plain everyday English,
no medical advice. Return JSON: { "phrases": [{ "text": "...", "score": 0.9 }] }.`;

/**
 * The benchmark's phrase model: the same Groq model and prompt shape as the Seance Worker, called
 * only at word boundaries (where Seance shows phrase cards), with every answer cached on disk so the
 * benchmark is reproducible. Without a key it answers from the cache only.
 */
export class CachedGroqPhraseProvider implements PhraseProvider {
  readonly name = 'groq-cached';
  private readonly cache: CacheFile;
  private misses = 0;

  constructor(
    private readonly cachePath: string,
    private readonly apiKey: string | undefined,
    private readonly model = 'openai/gpt-oss-20b',
  ) {
    this.cache = existsSync(cachePath)
      ? (JSON.parse(readFileSync(cachePath, 'utf-8')) as CacheFile)
      : {};
  }

  get uncachedCalls(): number {
    return this.misses;
  }

  save(): void {
    writeFileSync(this.cachePath, JSON.stringify(this.cache, null, 1) + '\n', 'utf-8');
  }

  async fetchPhrases(context: PredictorContext): Promise<Candidate[]> {
    if (context.privacy || context.prefix !== '') return [];
    const key = JSON.stringify([
      this.model,
      context.partnerUtterance,
      context.sentenceSoFar.trim(),
    ]);
    let phrases = this.cache[key];
    if (phrases === undefined) {
      if (this.apiKey === undefined || this.apiKey === '') return [];
      this.misses++;
      phrases = await this.ask(context);
      this.cache[key] = phrases;
    }
    return phrases.map((p, i) => ({
      id: `phrase:${String(i)}`,
      kind: 'phrase',
      label: p.text,
      score: p.score,
    }));
  }

  private async ask(context: PredictorContext): Promise<Array<{ text: string; score: number }>> {
    const user = `Partner said: "${context.partnerUtterance}"\nReply so far: "${context.sentenceSoFar.trim()}"`;
    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey ?? ''}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0,
          reasoning_effort: 'low',
          max_tokens: 800,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: user },
          ],
        }),
      });
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
        continue;
      }
      if (!res.ok) return [];
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      try {
        const parsed = JSON.parse(data.choices?.[0]?.message?.content ?? '{}') as {
          phrases?: Array<{ text?: unknown; score?: unknown }>;
        };
        const list = (parsed.phrases ?? [])
          .filter(
            (p): p is { text: string; score: number } =>
              typeof p.text === 'string' && typeof p.score === 'number',
          )
          .map((p) => ({
            text: p.text.replace(/[^\x20-\x7e]/g, '').slice(0, 60),
            score: Math.max(0, p.score),
          }));
        const total = list.reduce((s, p) => s + p.score, 0);
        return total > 0 ? list.map((p) => ({ text: p.text, score: p.score / total })) : [];
      } catch {
        return [];
      }
    }
    return [];
  }
}
