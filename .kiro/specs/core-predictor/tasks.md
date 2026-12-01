# core-predictor: Tasks

Each task is independently buildable and testable. No task may leave `npm run check` failing.
Requirement references are to core-predictor/requirements.md.

---

- [x] **TASK-PRE-1: Define predictor types**
      Create `packages/planchette-core/src/predictor/types.ts` exporting `PredictorContext`,
      `NgramModelData`, `TrieNode`, `PersonalCacheEntry`, `PersonalCache`, `MixtureWeights`,
      `Predictor`, `PhraseProvider`, `NgramModel`, and `WordModel` exactly as specified in
      design.md.
      Write a compile-only test importing every exported type.
      Satisfies: REQ-1.1, REQ-1.2, REQ-4.1.

- [x] **TASK-PRE-2: Implement NullPhraseProvider**
      Create `packages/planchette-core/src/predictor/NullPhraseProvider.ts`.
      Export class `NullPhraseProvider` implementing `PhraseProvider` that always resolves
      with an empty array.
      Write a one-line unit test verifying it resolves with [].
      Satisfies: REQ-4.5.

- [x] **TASK-PRE-3: Implement NgramModel**
      Create `packages/planchette-core/src/predictor/NgramModel.ts`.
      Export class `NgramModel` implementing the `NgramModel` interface from types.ts.
      `load(data: NgramModelData)` deserializes counts from the JSON artifact.
      `query(context: string): Map<string, number>` performs interpolated back-off lookup
      returning a full-alphabet distribution (all positive scores summing to 1).
      Returns uniform distribution if model is not loaded yet.
      Satisfies: REQ-2.1, REQ-2.4, REQ-2.5.

- [x] **TASK-PRE-4: Unit and property tests for NgramModel**
      Create `packages/planchette-core/tests/predictor/NgramModel.test.ts` and
      `NgramModel.property.test.ts`.
      Bundle the small inline corpus (at minimum 500 characters) directly in the test file.
      Train a minimal NgramModelData fixture from that corpus.
      Unit: query returns positive scores for every alphabet char; scores sum to 1; back-off
      fires when context not found.
      Property: verify P-PRE-3 (full-alphabet coverage) over arbitrary context strings with
      fast-check.
      Satisfies: REQ-2.1, REQ-2.5, REQ-2.6.

- [x] **TASK-PRE-5: Implement WordModel**
      Create `packages/planchette-core/src/predictor/WordModel.ts`.
      Export class `WordModel` implementing the `WordModel` interface from types.ts.
      `load(root: TrieNode)` stores the trie root.
      `query(prefix, prevWord)` traverses the trie, scores completions with bigram+unigram
      blend, applies personal boost, returns top 8.
      `addPersonalWord(word, boostFactor)` inserts the word into the trie without rebuilding.
      Satisfies: REQ-3.1, REQ-3.2, REQ-3.3, REQ-3.4, REQ-3.5, REQ-3.6.

- [x] **TASK-PRE-6: Unit tests for WordModel**
      Create `packages/planchette-core/tests/predictor/WordModel.test.ts`.
      Build a small in-memory trie fixture (10 to 20 words).
      Cover: prefix matching returns correct completions; bigram scoring ranks words correctly;
      personal word with boost appears above equal-frequency corpus word; empty prefix returns
      top-N by frequency; prefix with no match returns []; addPersonalWord takes effect on
      next query.
      Satisfies: REQ-3.2, REQ-3.3, REQ-3.4, REQ-3.5.

- [x] **TASK-PRE-7: Implement PersonalCache**
      Create `packages/planchette-core/src/predictor/PersonalCache.ts`.
      Export class `PersonalCache` with methods: `record(candidate)`, `boost(candidates)`,
      `serialize(): object`, `static deserialize(data: object): PersonalCache`.
      Circular buffer capped at 100 entries.
      `boost()` applies the decaying multiplier formula from design.md, never reducing any
      score below its pre-boost value.
      Satisfies: REQ-5.3, REQ-5.4, REQ-5.5, REQ-5.6.

- [x] **TASK-PRE-8: Unit and property tests for PersonalCache**
      Create `packages/planchette-core/tests/predictor/PersonalCache.test.ts` and
      `PersonalCache.property.test.ts`.
      Unit: boost increases score of a recently recorded candidate; boost factor decays with
      age; circular buffer evicts oldest entry after 100; serialize/deserialize round-trip.
      Property: verify P-PRE-5 (personal boost never removes or reduces a candidate) with
      fast-check over arbitrary candidate lists and cache states.
      Satisfies: REQ-5.4, REQ-5.5, REQ-5.6.

- [x] **TASK-PRE-9: Implement MixturePredictor**
      Create `packages/planchette-core/src/predictor/MixturePredictor.ts`.
      Export class `MixturePredictor` implementing `Predictor`.
      Constructor: `(ngram, word, phrase, cache, weights, controlFloorScore)`.
      `predict()`: run char and word synchronously, await phrase with 1500 ms timeout
      (catching all errors), mix with weights, apply personal boost, add control candidates
      with floor score, normalize.
      `privacy === true` skips phrase provider entirely.
      Satisfies: REQ-1.1, REQ-1.3, REQ-1.4, REQ-1.5, REQ-4.2, REQ-4.3, REQ-4.4, REQ-5.1,
      REQ-5.2, REQ-6.1, REQ-6.2, REQ-6.3.

- [x] **TASK-PRE-10: Unit tests for MixturePredictor**
      Create `packages/planchette-core/tests/predictor/MixturePredictor.test.ts`.
      Cover: scores sum to 1; no negative scores; phrase provider rejection returns valid
      distribution; phrase timeout (fake timers, 1500 ms) returns valid distribution;
      privacy=true never calls fetchPhrases; control candidates present in every result;
      at least one char candidate always present; personal boost applied.
      Satisfies: REQ-1.1, REQ-1.3, REQ-1.4, REQ-1.5, REQ-4.2, REQ-4.3, REQ-4.4,
      REQ-6.1, REQ-6.2, REQ-6.3.

- [x] **TASK-PRE-11: Property-based tests for MixturePredictor**
      Create `packages/planchette-core/tests/predictor/MixturePredictor.property.test.ts`.
      Verify P-PRE-1, P-PRE-2, P-PRE-4, P-PRE-6 from design.md using fast-check arbitraries
      over PredictorContext values and mixture weight combinations.
      Satisfies: REQ-1.4, REQ-1.5, REQ-6.1.

- [x] **TASK-PRE-12: Document build script contract**
      Create `packages/planchette-core/src/predictor/data/README.md` (the only doc file
      permitted in this path) describing the interface contract for `scripts/train-ngram.mjs`:
      accepted flags (`--corpus`, `--order`, `--out`), input format, output `NgramModelData`
      schema, and size budget (2 MB max).
      This task does NOT implement the script; it specifies the contract so a later task can
      implement it.
      Satisfies: REQ-2.3.

- [x] **TASK-PRE-13: Export public API**
      Create `packages/planchette-core/src/predictor/index.ts` re-exporting
      `MixturePredictor`, `NgramModel`, `WordModel`, `PersonalCache`, `NullPhraseProvider`,
      and all types from `types.ts`.
      Add predictor to root `src/index.ts`.
      Verify that `import { MixturePredictor } from "@planchette/core"` resolves correctly.
      Satisfies: REQ-1.1.
