# core-predictor: Requirements

Covers features C5, C6, C7 (interface), and C8 (interface) from the project plan, section 9.1
and the prediction mixture design in Section 11.2.

---

## 1. Predictor Interface

**REQ-1.1** THE SYSTEM SHALL define a `Predictor` interface with a method
`predict(context: PredictorContext): Promise<Candidate[]>` that returns a normalized
probability distribution over candidates of kinds char, word, phrase, and control.

**REQ-1.2** THE SYSTEM SHALL define a `PredictorContext` type carrying: the current text
prefix (characters typed so far in the current word), the sentence so far, the partner's last
utterance (may be empty), the time of day (hour 0 to 23), and a privacy flag.

**REQ-1.3** WHEN `privacy` is `true` in `PredictorContext`, THE SYSTEM SHALL return a
distribution sourced only from the character n-gram model and the word model, with no network
calls.

**REQ-1.4** THE SYSTEM SHALL guarantee that the returned `Candidate[]` has scores that sum to
1.0 within 1e-6 and contains no negative or NaN scores.

**REQ-1.5** WHEN any sub-predictor (phrase, word, or char) throws or times out, THE SYSTEM
SHALL return a valid distribution sourced from the remaining sub-predictors, never rejecting
the outer promise.

---

## 2. Character N-gram Model

**REQ-2.1** THE SYSTEM SHALL implement a character-level n-gram model of order 5 using
interpolated smoothing (Kneser-Ney or PPM-style continuation probability) so that every
character in the alphabet is assigned a non-zero probability regardless of context.

**REQ-2.2** THE SYSTEM SHALL serialize the trained model to a JSON or binary format of 2 MB
or less (the project plan, section 15) for bundling with the application.

**REQ-2.3** THE SYSTEM SHALL define a build script specification (not the script itself, only
the interface contract) for training the n-gram model offline from a plain-text corpus file,
producing the serialized model artifact.

**REQ-2.4** THE SYSTEM SHALL load and query the n-gram model synchronously after an initial
async deserialization step, so that character predictions add no async overhead per keystroke.

**REQ-2.5** WHEN queried with a given context string, THE SYSTEM SHALL return a probability
distribution over the full alphabet (every printable ASCII character plus a space and a
newline token) with all scores positive and summing to 1.

**REQ-2.6** THE SYSTEM SHALL include a small inline test corpus (at minimum 500 characters of
English prose) bundled in the test file so that the character model can be trained and tested
in isolation without an external dataset.

---

## 3. Word Completion Model

**REQ-3.1** THE SYSTEM SHALL implement a prefix trie storing unigram and bigram frequency
counts loaded from the same training corpus as the character model.

**REQ-3.2** WHEN queried with a prefix string (zero or more characters), THE SYSTEM SHALL
return the top N completions (N configurable, default 8) ordered by a score combining bigram
probability given the previous word and unigram frequency.

**REQ-3.3** THE SYSTEM SHALL support a personal lexicon: a user-supplied set of words with
optional frequency boosts that are merged into the trie and ranked above corpus words of equal
frequency.

**REQ-3.4** WHEN a personal lexicon word matches the current prefix, THE SYSTEM SHALL boost
its score by a configurable `personalBoostFactor` (default 2.0) relative to its raw frequency
score.

**REQ-3.5** THE SYSTEM SHALL return an empty array for a prefix that matches no word in the
trie or personal lexicon, without throwing.

**REQ-3.6** THE SYSTEM SHALL load the trie from a serialized format and answer prefix queries
in O(prefix length + result count) time.

---

## 4. Phrase Provider Interface

**REQ-4.1** THE SYSTEM SHALL define a `PhraseProvider` interface with a method
`fetchPhrases(context: PredictorContext): Promise<Candidate[]>` and a `name` string property
identifying the provider implementation.

**REQ-4.2** WHEN `fetchPhrases` is called, THE SYSTEM SHALL apply a timeout of 1500 ms
(the project plan, section 11.2). If the fetch has not resolved within that time, THE SYSTEM SHALL
resolve with an empty array and log a warning; it SHALL NOT reject.

**REQ-4.3** THE SYSTEM SHALL ensure that phrase fetch failures (network errors, non-2xx
responses, JSON parse errors) resolve with an empty array rather than rejecting.

**REQ-4.4** WHEN `privacy` is `true` in `PredictorContext`, THE SYSTEM SHALL skip calling
`fetchPhrases` entirely and return an empty array immediately.

**REQ-4.5** THE SYSTEM SHALL provide a `NullPhraseProvider` implementation that always
resolves with an empty array, used as the default when no server is configured and in tests.

---

## 5. Mixture and Personal Cache

**REQ-5.1** THE SYSTEM SHALL combine the outputs of the character model, word model, and
phrase provider into one normalized distribution using configurable mixture weights
(charWeight, wordWeight, phraseWeight), with the constraint that all weights are non-negative
and need not sum to 1 before normalization.

**REQ-5.2** WHEN a phrase provider returns an empty array, THE SYSTEM SHALL redistribute its
weight proportionally across the remaining sources, so the total distribution still sums to 1.

**REQ-5.3** THE SYSTEM SHALL maintain a `PersonalCache` of the user's recent selections: a
circular buffer of the last 100 chosen candidates with timestamps.

**REQ-5.4** WHEN a candidate from the personal cache appears in the current distribution,
THE SYSTEM SHALL apply a recency boost that decays exponentially with time (half-life
configurable, default 24 hours).

**REQ-5.5** THE SYSTEM SHALL ensure the personal boost never reduces a candidate's score below
its pre-boost value and never removes a candidate from the distribution (REQ-1.4 is preserved).

**REQ-5.6** THE SYSTEM SHALL serialize the personal cache to and from plain JSON so it persists
across sessions.

---

## 6. Safety, Privacy, and Quality

**REQ-6.1** WHEN `privacy` is `true`, THE SYSTEM SHALL make no outbound network requests.
No phrase provider, no server call of any kind.

**REQ-6.2** THE SYSTEM SHALL always include at least one candidate of kind `char` in the
returned distribution, so that letter-by-letter spelling is never blocked by a failed sub-
predictor.

**REQ-6.3** THE SYSTEM SHALL include the control candidates SPACE, BACKSPACE, and SPEAK in
every distribution with a minimum score so they are always selectable.

**REQ-6.4** THE SYSTEM SHALL return results in under 50 ms for the character and word models
combined (the phrase provider is async and non-blocking; its latency is bounded by the 1500 ms
timeout in REQ-4.2).
