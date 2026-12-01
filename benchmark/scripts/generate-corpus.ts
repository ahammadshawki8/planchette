// Generates an original AAC-style training corpus with an LLM (the approach of Vertanen and
// Kristensson 2011, "The imagination of crowds", with an LLM in place of crowd workers).
// Run: GROQ_API_KEY=... npx tsx benchmark/scripts/generate-corpus.ts
// Output: benchmark/data/generated-corpus.txt (one message per line, lowercase a to z and spaces).
// Every response is cached in benchmark/data/generated-corpus.cache.json, so reruns are free.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../data/generated-corpus.txt', import.meta.url));
const CACHE = fileURLToPath(new URL('../data/generated-corpus.cache.json', import.meta.url));
const TEST = fileURLToPath(new URL('../data/external/comm2.txt', import.meta.url));
// A different model from the live app's first choice keeps their daily token quotas apart.
const MODEL = process.env['CORPUS_MODEL'] ?? 'openai/gpt-oss-20b';

const TOPICS = [
  'basic needs: drink, food, toilet, sleep, temperature',
  'comfort and position in bed or a wheelchair',
  'feelings and mood',
  'talking with a spouse or partner',
  'talking with children or grandchildren',
  'talking with a nurse or carer',
  'talking with a doctor about how they feel (no diagnosis, no medical advice)',
  'answering yes or no questions with a short reason',
  'small talk about the weather, news and sport',
  'making plans for today and tomorrow',
  'asking someone to do something for them',
  'thanking people and saying sorry',
  'jokes, teasing and affection',
  'opinions about food, music, films and TV',
  'visitors, phone calls and messages',
  'going outside, travel and appointments',
  'money, bills and shopping lists',
  'memories and stories from the past',
  'technology: phone, computer, TV remote, lights',
  'pets, the garden and the house',
];

const SYSTEM = `You write realistic messages that a person who cannot speak would type on an AAC
communication board in everyday life. Write in the first person, plain everyday English, short and
natural, the way people really talk. Vary length from 2 to 14 words. No emojis, no lists of
alternatives, no medical diagnosis or advice, no names of real public figures. Return JSON:
{ "messages": ["...", "..."] }`;

// Second style, like COMM2's collection method: for a concrete situation, what the person would
// say and what they would ask.
const SITUATIONS_SYSTEM = `You imagine short everyday situations for a person who cannot speak and
uses an AAC board, then write what they would type: statements and questions mixed, first person,
plain everyday English, 2 to 14 words each, no emojis, no medical diagnosis or advice, no names of
real public figures. Return JSON: { "messages": ["...", "..."] }`;

type Cache = Record<string, string[]>;

async function ask(key: string, topic: string, n: number, system = SYSTEM): Promise<string[]> {
  const apiKey = process.env['GROQ_API_KEY'];
  if (apiKey === undefined || apiKey === '') throw new Error('GROQ_API_KEY is not set');
  for (let attempt = 0; attempt < 5; attempt++) {
    let res: Response;
    try {
      res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: MODEL,
          temperature: 1,
          reasoning_effort: 'low',
          max_tokens: 3000,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            {
              role: 'user',
              content: `Topic: ${topic}. Write ${String(n)} different messages. Batch ${key}.`,
            },
          ],
        }),
      });
    } catch {
      // A dropped connection: wait and retry.
      await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
      continue;
    }
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
      continue;
    }
    if (!res.ok) return [];
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    try {
      const parsed = JSON.parse(data.choices?.[0]?.message?.content ?? '{}') as {
        messages?: unknown;
      };
      return Array.isArray(parsed.messages)
        ? parsed.messages.filter((m): m is string => typeof m === 'string')
        : [];
    } catch {
      return [];
    }
  }
  return [];
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z ]+/g, ' ')
    .replace(/ +/g, ' ')
    .trim();
}

async function main(): Promise<void> {
  const cache: Cache = existsSync(CACHE) ? (JSON.parse(readFileSync(CACHE, 'utf-8')) as Cache) : {};
  const rounds = Number(process.env['CORPUS_ROUNDS'] ?? 6);
  for (let round = 0; round < rounds; round++) {
    for (const [i, topic] of TOPICS.entries()) {
      const key = `${String(round)}-${String(i)}`;
      // An empty batch (rate limited or unparsable) is retried on the next run.
      if ((cache[key]?.length ?? 0) > 0) continue;
      cache[key] = await ask(key, topic, 50);
      writeFileSync(CACHE, JSON.stringify(cache) + '\n', 'utf-8');
      console.log(`${key} ${String(cache[key].length)} messages`);
    }
  }
  const situationRounds = Number(process.env['SITUATION_ROUNDS'] ?? 0);
  for (let round = 0; round < situationRounds; round++) {
    for (const [i, topic] of TOPICS.entries()) {
      const key = `s${String(round)}-${String(i)}`;
      // An empty batch (rate limited or unparsable) is retried on the next run.
      if ((cache[key]?.length ?? 0) > 0) continue;
      cache[key] = await ask(
        key,
        `situations about ${topic}; write 3 to 4 messages for each of 12 different situations`,
        45,
        SITUATIONS_SYSTEM,
      );
      writeFileSync(CACHE, JSON.stringify(cache) + '\n', 'utf-8');
      console.log(`${key} ${String(cache[key].length)} messages`);
    }
  }

  // Never train on the test set: drop any message that also appears in COMM2.
  const test = existsSync(TEST)
    ? new Set(
        readFileSync(TEST, 'utf-8')
          .split('\n')
          .map((l) => normalize(l.split('\t')[1] ?? '')),
      )
    : new Set<string>();
  const lines = new Set<string>();
  for (const batch of Object.values(cache)) {
    for (const m of batch) {
      const n = normalize(m);
      if (n.split(' ').length >= 2 && !test.has(n)) lines.add(n);
    }
  }
  writeFileSync(OUT, [...lines].join('\n') + '\n', 'utf-8');
  console.log(`${String(lines.size)} unique messages written to ${OUT}`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
