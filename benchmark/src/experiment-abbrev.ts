// Abbreviation expansion experiment (SpeakFaster-style, Cai et al. 2024): the user types only the
// first letter of each word, then picks the LLM's expansion. A miss falls back to normal typing,
// and its cost is added. Run: GROQ_API_KEY=... npx tsx benchmark/src/experiment-abbrev.ts
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  buildTrieFromCorpus,
  MixturePredictor,
  NgramModel,
  NullPhraseProvider,
  PersonalCache,
  trainNgramModel,
  transition,
  WordModel,
  type Candidate,
  type ChooserState,
  type Predictor,
} from '@planchette/core';
import { seedCorpus } from '../../apps/seance/src/data/seedCorpus.js';
import { calculateMetrics, type RunCounts } from './metrics/calculate.js';
import { SEANCE_CONFIG } from './runner/runAblations.js';
import { HOLD_MS, normalizeText, sameIntent, SimulatedUser } from './user/SimulatedUser.js';
import { seedRandom, shuffle } from './util/prng.js';

const COMM2 = fileURLToPath(new URL('../data/external/comm2.txt', import.meta.url));
const GENERATED = fileURLToPath(new URL('../data/generated-corpus.txt', import.meta.url));
const CACHE = fileURLToPath(new URL('../results/abbrev-cache.json', import.meta.url));
const all = readFileSync(COMM2, 'utf-8')
  .split('\n')
  .map((l) => normalizeText(l.split('\t')[1] ?? '').trim())
  .filter((l) => l.length > 0);
shuffle(all, seedRandom(42));
const test = all.slice(0, Number(process.env['ABBREV_N'] ?? 100));

// The shipped-product training text: the seed corpus plus the generated corpus when present.
const corpus = existsSync(GENERATED)
  ? `${seedCorpus}\n${readFileSync(GENERATED, 'utf-8')}`
  : seedCorpus;
const initials = (s: string): string =>
  s
    .split(' ')
    .map((w) => w.charAt(0))
    .join('');

function predictor(text: string): Predictor {
  const ngram = new NgramModel();
  ngram.load(trainNgramModel(text, 5));
  const word = new WordModel();
  word.load(buildTrieFromCorpus(text));
  return new MixturePredictor(ngram, word, new NullPhraseProvider(), new PersonalCache(), {
    charWeight: 0.5,
    wordWeight: 0.3,
    phraseWeight: 0.2,
  });
}

// Initials are typed with a letter model trained on initials of the same corpus.
const initialsModel = (() => {
  const ngram = new NgramModel();
  ngram.load(
    trainNgramModel(
      corpus
        .split('\n')
        .map((l) => initials(normalizeText(l).trim()))
        .join('\n'),
      5,
    ),
  );
  return new MixturePredictor(
    ngram,
    new WordModel(),
    new NullPhraseProvider(),
    new PersonalCache(),
    {
      charWeight: 1,
      wordWeight: 0,
      phraseWeight: 0,
    },
  );
})();

type Cache = Record<string, string[]>;
const cache: Cache = existsSync(CACHE) ? (JSON.parse(readFileSync(CACHE, 'utf-8')) as Cache) : {};

async function expand(abbrev: string): Promise<string[]> {
  const hit = cache[abbrev];
  if (hit !== undefined) return hit;
  const key = process.env['GROQ_API_KEY'];
  if (key === undefined || key === '') return [];
  for (let attempt = 0; attempt < 5; attempt++) {
    let res: Response;
    try {
      res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'openai/gpt-oss-20b',
          temperature: 0,
          reasoning_effort: 'low',
          max_tokens: 800,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'A person who cannot speak typed only the first letter of each word of a short everyday message. Give the 5 most likely full messages, most likely first, each with exactly one word per letter in order. Return JSON {"expansions": ["..."]}.',
            },
            { role: 'user', content: `Letters: ${abbrev.split('').join(' ')}` },
          ],
        }),
      });
    } catch {
      // A dropped connection: wait and retry.
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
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
        expansions?: unknown;
      };
      const list = Array.isArray(parsed.expansions)
        ? parsed.expansions.filter((e): e is string => typeof e === 'string').slice(0, 5)
        : [];
      cache[abbrev] = list;
      writeFileSync(CACHE, JSON.stringify(cache, null, 1), 'utf-8');
      return list;
    } catch {
      return [];
    }
  }
  return [];
}

/** Picks a card from expansion cards plus "none of these" through the real chooser. */
function pick(
  cards: string[],
  targetIndex: number,
): { activations: number; ticks: number; timeMs: number } {
  const cands: Candidate[] = [...cards, 'none of these'].map((label, i) => ({
    id: `phrase:${String(i)}`,
    kind: 'phrase',
    label,
    score: 1 / (i + 2),
  }));
  const goal = `phrase:${String(targetIndex)}`;
  let state: ChooserState = transition(
    {
      phase: 'scanning',
      groups: [],
      highlightedGroupIndex: 0,
      dwellMs: 1200,
      missedCycles: 0,
      history: [],
      chosen: null,
    },
    { kind: 'RESET', candidates: cands },
    SEANCE_CONFIG,
  ).state;
  let activations = 0;
  let ticks = 0;
  let timeMs = 0;
  for (let guard = 0; guard < 500; guard++) {
    const g = state.groups[state.highlightedGroupIndex];
    if (g?.candidates.some((c) => c.id === goal) === true) {
      activations++;
      timeMs += HOLD_MS;
      const out = transition(state, { kind: 'SELECT', confirmedIntentional: true }, SEANCE_CONFIG);
      state = out.state;
      if (out.kind === 'CHOSEN') break;
    } else {
      ticks++;
      timeMs += state.dwellMs;
      state = transition(state, { kind: 'DWELL_TICK' }, SEANCE_CONFIG).state;
    }
  }
  return { activations, ticks, timeMs };
}

async function main(): Promise<void> {
  const full = predictor(corpus);
  const runsFull: RunCounts[] = [];
  const runsAbbrev: RunCounts[] = [];
  let exactHits = 0;
  let intentHits = 0;
  for (const target of test) {
    const normal = await new SimulatedUser(full, SEANCE_CONFIG).typeTarget(target);
    runsFull.push(normal);

    const abbrev = initials(target);
    const typed = await new SimulatedUser(initialsModel, SEANCE_CONFIG).typeTarget(abbrev);
    const cards = (await expand(abbrev)).map((e) => normalizeText(e).trim());
    let idx = cards.findIndex((c) => c === target);
    if (idx >= 0) exactHits++;
    else {
      idx = cards.findIndex((c) => sameIntent(c, target));
      if (idx >= 0) intentHits++;
    }
    // EXPAND is one more selection; then a card, or "none of these" and normal typing.
    const expandCost = { activations: 1, timeMs: HOLD_MS + 1200 };
    const choice = pick(cards, idx >= 0 ? idx : cards.length);
    const fallback = idx >= 0 ? null : normal;
    runsAbbrev.push({
      chars: target.length,
      activations:
        typed.activations +
        expandCost.activations +
        choice.activations +
        (fallback?.activations ?? 0),
      scanSteps: typed.scanSteps + choice.ticks + (fallback?.scanSteps ?? 0),
      timeMs: typed.timeMs + expandCost.timeMs + choice.timeMs + (fallback?.timeMs ?? 0),
      completed: true,
    });
  }
  writeFileSync(CACHE, JSON.stringify(cache, null, 1) + '\n', 'utf-8');
  const a = calculateMetrics('normal typing (seed + generated corpus)', runsFull, null);
  const b = calculateMetrics('initials + LLM expansion, fallback to typing', runsAbbrev, null);
  for (const m of [a, b]) {
    console.log(
      `${m.condition.padEnd(48)} ${m.wordsPerMin.toFixed(2)} wpm  ${m.activationsPerChar.toFixed(2)} act/char`,
    );
  }
  console.log(
    `expansion hits: exact ${String(exactHits)}, same meaning ${String(intentHits)}, of ${String(test.length)}`,
  );
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
