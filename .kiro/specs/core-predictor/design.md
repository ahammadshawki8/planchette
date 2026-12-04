# core-predictor: Design

## Overview

The predictor layer combines three sources (character n-gram, word trie, phrase provider) into
one normalized distribution. Each source is independently testable. The mixture is a pure
function. The phrase provider is the only async component and is bounded by a 1500 ms timeout.

---

## TypeScript Interfaces and Types

```typescript
// packages/planchette-core/src/predictor/types.ts

// Re-uses CandidateKind and Candidate from core-chooser types.
// predictor/types.ts imports from chooser/types.ts.

export interface PredictorContext {
  prefix: string; // characters typed since last word boundary
  sentenceSoFar: string; // the full composition buffer before this word
  partnerUtterance: string; // last transcribed partner speech; "" if none
  hourOfDay: number; // 0 to 23
  privacy: boolean;
}

export interface NgramModelData {
  order: number;
  alphabet: string[];
  // counts[context_key][char_index] = smoothed log-probability
  // context_key is the last (order-1) chars joined; "" for unigram fallback
  counts: Record<string, Float32Array>;
  version: number;
}

export interface TrieNode {
  children: Map<string, TrieNode>;
  word: string | null; // non-null at terminal nodes
  unigramCount: number;
  bigramCounts: Map<string, number>; // prevWord -> count
}

export interface PersonalCacheEntry {
  candidateId: string;
  label: string;
  kind: string;
  selectedAtMs: number;
}

export interface PersonalCache {
  entries: PersonalCacheEntry[]; // circular buffer, max 100
  halfLifeMs: number; // default 86400000 (24 hours)
}

export interface MixtureWeights {
  charWeight: number; // default 0.5
  wordWeight: number; // default 0.3
  phraseWeight: number; // default 0.2
}

export interface Predictor {
  predict(context: PredictorContext): Promise<import('../chooser/types').Candidate[]>;
}

export interface PhraseProvider {
  name: string;
  fetchPhrases(context: PredictorContext): Promise<import('../chooser/types').Candidate[]>;
}

export interface NgramModel {
  /** Returns a probability distribution over alphabet symbols for a given context. */
  query(context: string): Map<string, number>;
  /** Async deserialization from the bundled artifact. Synchronous queries thereafter. */
  load(data: NgramModelData): void;
}

export interface WordModel {
  query(prefix: string, prevWord: string): import('../chooser/types').Candidate[];
  addPersonalWord(word: string, boostFactor?: number): void;
  load(nodes: TrieNode): void;
}
```

---

## Module Layout

```
packages/planchette-core/src/predictor/
  types.ts              -- all types above
  NgramModel.ts         -- character n-gram implementation
  WordModel.ts          -- prefix trie implementation
  PersonalCache.ts      -- recency boost
  MixturePredictor.ts   -- combines sources into one distribution
  NullPhraseProvider.ts -- no-op PhraseProvider for tests and offline mode
  index.ts              -- re-exports public API
```

---

## Character N-gram Model

### Training (build script contract)

The build script `scripts/train-ngram.mjs` accepts:

- `--corpus <path>` a plain UTF-8 text file
- `--order <n>` default 5
- `--out <path>` default `packages/planchette-core/src/predictor/data/ngram5.json`

It computes Kneser-Ney smoothed (or PPM continuation probability) n-gram counts and writes
`NgramModelData` JSON. The output must be 2 MB or less.

### Smoothing: Interpolated Kneser-Ney (sketch)

```
For each context c of length 1 to order-1:
  P_KN(w | c) = max(count(cw) - D, 0) / count(c)
              + lambda(c) * P_KN(w | c[1:])

where:
  D = discount constant (0.75 is typical)
  lambda(c) = D * |{w : count(cw) > 0}| / count(c)
  P_KN(w | "") = unigram continuation probability

Base case (unigram):
  P_KN(w) = |{c : count(cw) > 0}| / sum_w |{c : count(cw) > 0}|
```

After training, the model is serialized as `NgramModelData` with `counts` stored as
`Float32Array` indexed by alphabet position.

### Runtime Query

```
query(context: string): Map<string, number>
  Take the last min(order-1, context.length) characters as the query context.
  Look up counts[contextKey][charIndex] for each alphabet character.
  If contextKey is not in counts, back off one character.
  Apply softmax over log-probabilities to produce a probability vector.
  Return as Map<string, number> (entries sum to 1).
```

The model is loaded once at startup (`NgramModel.load(data)`) and all subsequent queries are
synchronous array lookups.

---

## Word Model: Prefix Trie

### Structure

Each `TrieNode` stores children by character, the word string at terminal nodes, unigram count,
and bigram counts (previous word to count). The trie is built from corpus word frequency data
bundled as a compact JSON artifact alongside the n-gram model.

### Query Algorithm

```
query(prefix, prevWord):
  node = root
  for char in prefix:
    if char not in node.children: return []
    node = node.children[char]

  collect all terminal descendants of node (BFS or DFS)
  for each terminal t:
    unigramScore = t.unigramCount / totalUnigramCount
    bigramScore  = (t.bigramCounts.get(prevWord) ?? 0) / (prevWordCount ?? 1)
    rawScore = alpha * bigramScore + (1-alpha) * unigramScore  // alpha default 0.6
    if word in personalLexicon:
      rawScore *= personalBoostFactor
    add to results

  return top-N results sorted by rawScore descending
```

### Personal Lexicon

Personal words are stored as `Map<string, number>` (word to boost factor). `addPersonalWord`
inserts the word into the trie (or updates the boost) without rebuilding the entire trie.

---

## Mixture Predictor

```typescript
class MixturePredictor implements Predictor {
  constructor(
    private ngram: NgramModel,
    private word: WordModel,
    private phrase: PhraseProvider,
    private cache: PersonalCache,
    private weights: MixtureWeights,
  ) {}

  async predict(context: PredictorContext): Promise<Candidate[]> {
    // 1. Run char and word models synchronously
    const charCandidates = ngramToCandidates(ngram.query(context.prefix));
    const wordCandidates = word.query(context.prefix, lastWord(context.sentenceSoFar));

    // 2. Fetch phrases with timeout; never block char/word on failure
    let phraseCandidates: Candidate[] = [];
    if (!context.privacy) {
      phraseCandidates = await withTimeout(phrase.fetchPhrases(context), 1500, []);
    }

    // 3. Mix
    const mixed = mix(
      charCandidates,
      wordCandidates,
      phraseCandidates,
      weights,
      phraseCandidates.length === 0,
    );

    // 4. Apply personal recency boost
    const boosted = applyPersonalBoost(mixed, cache);

    // 5. Add control candidates with floor score
    const withControls = addControls(boosted);

    // 6. Normalize
    return normalize(withControls);
  }
}
```

### mix() algorithm

```
mix(chars, words, phrases, weights, phraseEmpty):
  effectivePhraseWeight = phraseEmpty ? 0 : weights.phraseWeight
  charW  = weights.charWeight
  wordW  = weights.wordWeight
  total  = charW + wordW + effectivePhraseWeight
  if total === 0: total = 1

  merged = Map<id, { candidate, score }>
  for each c in chars:   merged.set(c.id, c.score * charW / total)
  for each c in words:   merged.set(c.id, (merged.get(c.id) ?? 0) + c.score * wordW / total)
  for each c in phrases: merged.set(c.id, (merged.get(c.id) ?? 0) + c.score * phraseW / total)

  return Array.from(merged.values())
```

Candidates appearing in multiple sources accumulate their weighted scores.

### withTimeout() helper

```
function withTimeout<T>(promise, ms, fallback):
  return Promise.race([
    promise,
    new Promise<T>(resolve => setTimeout(() => resolve(fallback), ms))
  ])
```

---

## Personal Cache and Recency Boost

```
applyPersonalBoost(candidates, cache):
  nowMs = Date.now()
  for each entry in cache.entries:
    candidate = candidates.find(c => c.id === entry.candidateId)
    if candidate exists:
      age = nowMs - entry.selectedAtMs
      boostFactor = exp(-age * ln(2) / cache.halfLifeMs)
      candidate.score = max(candidate.score * boostFactor, candidate.score)
      // max() ensures the boost never reduces the score (REQ-5.5)
  return candidates
```

Strictly: `boostFactor >= 1` only when `age = 0` and decays toward 1 as age grows. Wait: at
age 0 the factor is `exp(0) = 1`, not an amplifier. The boost factor is therefore
`1 + exp(-age * ln(2) / halfLifeMs)`, i.e. the score is multiplied by a factor that starts
at 2.0 and decays toward 1.0 over `halfLifeMs`. The REQ-5.5 guarantee holds because the
multiplier is always >= 1.

---

## NullPhraseProvider

```typescript
export class NullPhraseProvider implements PhraseProvider {
  name = 'null';
  fetchPhrases(_context: PredictorContext): Promise<Candidate[]> {
    return Promise.resolve([]);
  }
}
```

---

## Error Handling

| Failure                       | Behavior                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------- |
| `phrase.fetchPhrases` rejects | `withTimeout` catches via `.catch(() => fallback)` before the race; resolves with []. |
| Phrase fetch times out        | `withTimeout` resolves with [] after 1500 ms.                                         |
| Ngram model not loaded        | Query returns uniform distribution over alphabet; logs warning.                       |
| Word trie not loaded          | Returns []; logs warning.                                                             |
| NaN in a score                | Treated as 0 during normalization.                                                    |
| All sources return empty      | Control candidates guarantee at least SPACE, BACKSPACE, SPEAK.                        |

---

## Performance Budgets

- Character + word model combined: synchronous, target under 5 ms for a 500-word trie
  and order-5 n-gram (project plan, section 15 target under 50 ms for the local models per REQ-6.4).
- Phrase provider: bounded at 1500 ms; non-blocking.
- N-gram model bundle: 2 MB or less (project plan, section 15; REQ-2.2).
- Vitest test run for the core workspace: under 30 s (project plan, section 15).

---

## Correctness Properties (fast-check)

All properties live in
`packages/planchette-core/tests/predictor/`.

**P-PRE-1: Distribution sums to 1**
For any `PredictorContext` (with `NullPhraseProvider` and a small inline corpus), the returned
`Candidate[]` scores sum to a value in [1 - 1e-6, 1 + 1e-6].

**P-PRE-2: No negative or NaN scores**
Every score in the returned distribution is a finite number >= 0.

**P-PRE-3: Char model full-alphabet coverage**
For any context string, `NgramModel.query()` assigns a positive probability to every character
in the model's alphabet (smoothing guarantee; REQ-2.1).

**P-PRE-4: Failed phrase source does not invalidate distribution**
If the phrase provider is replaced with a provider that always rejects, the distribution
returned by `MixturePredictor.predict()` still satisfies P-PRE-1 and P-PRE-2.

**P-PRE-5: Personal boost never removes a candidate**
For any distribution and personal cache, every candidate present before `applyPersonalBoost`
is also present after, with a score no lower than before.

**P-PRE-6: Privacy mode no network**
When `context.privacy = true`, `fetchPhrases` is never called (verify by counting calls on a
spy provider using fast-check).
