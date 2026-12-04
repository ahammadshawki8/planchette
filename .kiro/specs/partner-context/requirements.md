# partner-context: Requirements

Covers partner listening (S4) and the AI phrase model from the project plan, tier 2. Extends the Seance app
with contextual phrase ranking based on partner speech and recent conversation.

---

## 1. AI phrase model (Worker route)

**REQ-PC-1** WHEN the user is composing a reply, THE SYSTEM SHALL request contextual phrases from
the Worker route `/api/phrases` with the partner utterance, the sentence so far, the prefix, the
last 5 spoken lines, and the hour of day.

**REQ-PC-2** THE WORKER SHALL validate the request body (5 strings, each max 500 chars, total body
max 4 KB) and SHALL return 400 on invalid input or 413 on oversize.

**REQ-PC-3** THE WORKER SHALL call the Groq chat completion API (model `openai/gpt-oss-20b`,
temperature 0.4, max_tokens 300, response_format json_object) with a system prompt asking for 6 to
8 short first-person replies a person who cannot speak would choose, each under 60 characters,
plain everyday English, no medical advice, as JSON `{ "phrases": [{ "text", "score" }] }`.

**REQ-PC-4** THE WORKER SHALL timeout upstream requests at 2.5 seconds with an AbortController and
SHALL normalize returned scores to sum 1.

**REQ-PC-5** THE WORKER SHALL rate-limit by IP (30 requests per minute, in-memory Map in the
isolate) returning 429, and SHALL cache responses by a hash of the normalized body for 10 minutes
using the Cache API.

**REQ-PC-6** WHEN the Groq key is missing, the upstream call fails, times out, or returns 429, THEN
THE WORKER SHALL return 200 with `{ phrases: [], degraded: true }` so the client falls back
silently.

**REQ-PC-7** THE WORKER SHALL NOT log request bodies or the Groq API key.

---

## 2. Transcription (Worker route)

**REQ-PC-8** THE WORKER SHALL accept `POST /api/transcribe` with audio (audio/webm, audio/ogg,
audio/wav, audio/mp4) up to 1 MB.

**REQ-PC-9** THE WORKER SHALL forward audio as multipart to Groq
`https://api.groq.com/openai/v1/audio/transcriptions` with model `whisper-large-v3-turbo`,
language `en`, and SHALL return `{ text }`.

**REQ-PC-10** THE WORKER SHALL return 413 for audio over 1 MB, 415 for other MIME types, and SHALL
apply the same 30 requests per minute rate limit.

**REQ-PC-11** WHEN the upstream transcription fails, THE WORKER SHALL return 200 with
`{ text: '', degraded: true }`.

---

## 3. Client phrase provider

**REQ-PC-12** THE SYSTEM SHALL implement a `FetchPhraseProvider` that POSTs to `/api/phrases`,
aborts after 1500 ms with an AbortController, and returns phrase candidates with ids `phrase:<n>`.

**REQ-PC-13** WHEN privacy mode is on, offline, or degraded, THEN THE PROVIDER SHALL return an
empty list without making a network call.

**REQ-PC-14** THE PROVIDER SHALL cache the last 20 responses in an in-memory LRU cache keyed by the
normalized request.

**REQ-PC-15** THE PROVIDER SHALL inject fetch for tests.

---

## 4. Engine integration

**REQ-PC-16** THE SYSTEM SHALL wire the FetchPhraseProvider to the predictor in `createEngine.ts`,
passing partnerUtterance from engine state and the last 5 spoken lines.

**REQ-PC-17** THE SYSTEM SHALL change the default privacyMode to false now that the API exists.

---

## 5. Partner listening UI

**REQ-PC-18** THE SYSTEM SHALL show a Listen toggle button in the compose area with the accessible
name "Listen to partner".

**REQ-PC-19** WHEN activated, THE SYSTEM SHALL use the Web Speech API (SpeechRecognition, lang
en-US, interim off) as the primary STT.

**REQ-PC-20** WHEN Web Speech API is unavailable, THE SYSTEM SHALL fall back to MediaRecorder
recording up to 8 seconds and posting to `/api/transcribe`.

**REQ-PC-21** WHEN a transcript is received, THE SYSTEM SHALL show it as "The question: <text>"
above the compose bar, store it as partnerUtterance in engine state, trigger a fresh prediction,
and clear it after the user speaks a reply.

**REQ-PC-22** THE SYSTEM SHALL show a visible recording indicator while listening (no flashing).

**REQ-PC-23** THE SYSTEM SHALL inject the recognizer and recorder for tests.

**REQ-PC-24** THE SYSTEM SHALL respect calm mode and reduced motion.

---

## 6. Safety and performance

**REQ-PC-25** THE SYSTEM SHALL make no network call when privacyMode is true (enforced client-side
in the provider).

**REQ-PC-26** THE PHRASE function p95 latency SHALL be under 1500 ms (timeout enforced client-side).

**REQ-PC-27** THE WORKER SHALL strip anything from phrase text that is not plain ASCII printable
text.
