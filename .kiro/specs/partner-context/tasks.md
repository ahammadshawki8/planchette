# partner-context: Tasks

Each task is independently buildable and testable. Requirement references are to requirements.md;
design references are to design.md.

---

- [x] **TASK-PC-1: Worker POST /api/phrases route with Groq integration, rate limiting, caching**
      Add the /api/phrases route to `apps/seance/worker/index.ts` with request validation (400 on
      invalid input, 413 over 4 KB), the Groq chat completion call (model `openai/gpt-oss-20b`,
      temperature 0.4, max_tokens 300, response_format json_object, system and user prompts from
      design.md), 2.5 s upstream timeout with AbortController, score normalization, per-IP rate
      limiting (30 requests per minute, in-memory Map), Cache API cache keyed by SHA-256 hash of
      normalized body for 10 minutes, and degraded response (200 with an empty phrase list and degraded set to true) on missing key, upstream error, timeout or 429. Strip non-ASCII printable characters
      from phrase text. Never log request bodies or the key.
      Unit tests in `apps/seance/worker/index.test.ts` with a mocked fetch to Groq: valid request,
      invalid body (missing field, oversize string, oversize body), upstream timeout, upstream 500,
      missing key, rate limit hit, cache hit.
      Satisfies: REQ-PC-1, REQ-PC-2, REQ-PC-3, REQ-PC-4, REQ-PC-5, REQ-PC-6, REQ-PC-7, REQ-PC-27.

- [x] **TASK-PC-2: Worker POST /api/transcribe route with Groq Whisper integration**
      Add the /api/transcribe route to `apps/seance/worker/index.ts` accepting audio (audio/webm,
      audio/ogg, audio/wav, audio/mp4) up to 1 MB, forwarding it as multipart to Groq
      `https://api.groq.com/openai/v1/audio/transcriptions` with model `whisper-large-v3-turbo`,
      language `en`, returning `{ text }`. Return 413 over 1 MB, 415 for other MIME types, apply
      the same 30 requests per minute rate limit (shared state with /api/phrases), and degraded
      `{ text: '', degraded: true }` on upstream failure.
      Unit tests: valid audio, oversize, unsupported MIME type, upstream error, rate limit hit.
      Satisfies: REQ-PC-8, REQ-PC-9, REQ-PC-10, REQ-PC-11.

- [x] **TASK-PC-3: FetchPhraseProvider client implementation with LRU cache**
      Create `apps/seance/src/engine/phraseProvider.ts` with the `FetchPhraseProvider` class from
      design.md, implementing the core `PhraseProvider` interface. POSTs to /api/phrases, aborts
      after 1500 ms with AbortController, returns phrase candidates with ids `phrase:<n>`, returns
      [] when privacy is on, offline, degraded or on any error. In-memory LRU cache (20 entries)
      keyed by JSON.stringify of the normalized request. Inject fetch for tests.
      Unit tests: abort after 1500 ms with fake timers, privacy mode returns [] without fetch,
      degraded response returns [], error returns [], cache hit, cache eviction.
      Property test P-PC-1: for any response body (including malformed, NaN scores, duplicate ids),
      the provider returns well-formed candidates (unique ids, finite non-negative scores, kind
      'phrase').
      Satisfies: REQ-PC-12, REQ-PC-13, REQ-PC-14, REQ-PC-15.

- [x] **TASK-PC-4: Wire FetchPhraseProvider to engine and update privacy mode default**
      Update `createLocalPredictor` in `apps/seance/src/engine/predictor.ts` to accept an optional
      `PhraseProvider` parameter (default `NullPhraseProvider`). Update `createBrowserEngine` in
      `apps/seance/src/engine/createEngine.ts` to pass a `FetchPhraseProvider` instance with
      `window.location.origin`. Add `partnerUtterance: string` field to `EngineState`, default ''.
      Update `SeanceEngine.requestPrediction` to pass `partnerUtterance` and
      `recentLines: state.history.slice(0, 5).map(line => line.text)` to the predictor. Clear
      `partnerUtterance` in `handleChosen` when `control:SPEAK` is confirmed. Change
      `DEFAULT_SETTINGS.privacyMode` from `true` to `false` in `apps/seance/src/data/defaults.ts`.
      Unit test: engine passes partnerUtterance to the predictor, and clears it after speaking.
      Property test P-PC-2: when settings.privacyMode is true, the predictor context has
      privacy=true and the phrase provider returns [] without calling fetch.
      Satisfies: REQ-PC-16, REQ-PC-17, REQ-PC-25.

- [x] **TASK-PC-5: Listen toggle with Web Speech API and MediaRecorder fallback**
      Create `apps/seance/src/compose/ListenToggle.tsx` with a Listen button (accessible name
      "Listen to partner") that uses Web Speech API (SpeechRecognition / webkitSpeechRecognition,
      lang en-US, interim off) as the primary STT. Fallback when unavailable: MediaRecorder records
      up to 8 s and POSTs to /api/transcribe. The transcript shows as "The question: <text>" above
      the compose bar (a new `PartnerQuestion` component in the compose area), is stored as
      partnerUtterance in engine state via a new `setPartnerUtterance(text)` method on
      SeanceEngine, triggers a fresh prediction, and is cleared after the user speaks a reply.
      A visible recording indicator while listening (no flashing). Inject the recognizer and
      recorder for tests. Respect calm mode and reduced motion. Add a `setPartnerUtterance` method
      to SeanceEngine and wire the ListenToggle in `ComposeBar.tsx`.
      Component test: ListenToggle with a fake recognizer, verify start/stop, verify onTranscript
      is called.
      Satisfies: REQ-PC-18, REQ-PC-19, REQ-PC-20, REQ-PC-21, REQ-PC-22, REQ-PC-23, REQ-PC-24.

- [x] **TASK-PC-6: Tests for Worker routes, FetchPhraseProvider, Listen component, engine
      integration**
      Complete unit tests for TASK-PC-1 and TASK-PC-2 (Worker routes with mocked Groq fetch),
      TASK-PC-3 (FetchPhraseProvider with fake timers, privacy, degraded, error, cache), TASK-PC-5
      (ListenToggle with fake recognizer), and TASK-PC-4 (engine integration: partnerUtterance
      passed to predictor and cleared after speaking). Property tests P-PC-1 and P-PC-2.
      Satisfies: all correctness properties.
