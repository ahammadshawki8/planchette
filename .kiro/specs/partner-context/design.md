# partner-context: Design

Requirement references are to partner-context/requirements.md.

---

## Overview

Partner context adds two Worker routes (`/api/phrases`, `/api/transcribe`), a client
`FetchPhraseProvider` for the core predictor, and a Listen toggle in the Seance UI for partner
speech input. When a caregiver or family member asks a question (transcribed by Web Speech API or
Groq Whisper), the predictor ranks likely replies using Groq `openai/gpt-oss-20b`.

```
 Listen toggle -> Web Speech API (primary)
                  or MediaRecorder -> /api/transcribe -> Whisper
                        |
                        v
                  partnerUtterance in engine state
                        |
                        v
 predictor.predict() -> FetchPhraseProvider -> /api/phrases -> Groq chat
                        |
                        v
                  phrase candidates ranked by context
```

---

## Worker routes

### POST /api/phrases

**Input** (JSON):

```ts
interface PhrasesRequest {
  partnerUtterance: string; // max 500 chars
  sentenceSoFar: string; // max 500 chars
  prefix: string; // max 500 chars
  recentLines: string[]; // max 5 items, each max 500 chars
  hourOfDay: number; // 0 to 23
}
```

**Validation:**

- 400 if body is not JSON, any field is missing, any string exceeds 500 chars, or recentLines has
  more than 5 items.
- 413 if the total body size exceeds 4 KB.

**Rate limit:** 30 requests per minute per IP. Use an in-memory `Map<string, { count: number, resetAt: number }>` with a 60s window, cleaned up on every request to avoid unbounded growth.

**Cache:** Use Cloudflare Cache API with a key `phrases:v1:<hash>` where hash is the SHA-256 hex of
the normalized JSON (fields sorted alphabetically, no extra whitespace). TTL 10 minutes.

**Upstream call:**

```
POST https://api.groq.com/openai/v1/chat/completions
Authorization: Bearer ${env.GROQ_API_KEY}
Content-Type: application/json

{
  "model": "openai/gpt-oss-20b",
  "temperature": 0.4,
  "max_tokens": 300,
  "response_format": { "type": "json_object" },
  "messages": [
    { "role": "system", "content": SYSTEM_PROMPT },
    { "role": "user", "content": USER_PROMPT }
  ]
}
```

**System prompt:**

```
You are helping a person who cannot speak. They use a communication board to reply. Given a
question or statement from a family member or caregiver, and the person's current partial reply,
suggest 6 to 8 short first-person replies they would likely choose. Each reply must be:
- Under 60 characters
- Plain everyday English
- A complete thought or phrase
- No medical advice or clinical language
Return JSON: { "phrases": [{ "text": "...", "score": 0.9 }, ...] }
Scores should sum to 1 and reflect likelihood.
```

**User prompt:**

```
Partner said: "${partnerUtterance}"
Recent conversation: ${recentLines.join('; ')}
Current reply so far: "${sentenceSoFar}"
Current word prefix: "${prefix}"
Hour: ${hourOfDay}
```

**Timeout:** 2.5 seconds with AbortController.

**Response:**

```ts
interface PhrasesResponse {
  phrases: Array<{ text: string; score: number }>;
  degraded?: boolean;
}
```

Strip non-ASCII printable characters from each `text` (keep 0x20 to 0x7E only). Normalize scores to
sum 1. If the upstream call fails, times out, returns 429, or the key is missing, return
`{ phrases: [], degraded: true }`.

---

### POST /api/transcribe

**Input:** multipart/form-data with file field `file` (audio/webm, audio/ogg, audio/wav,
audio/mp4), max 1 MB.

**Validation:**

- 415 if Content-Type is not one of the four audio types.
- 413 if size exceeds 1 MB.

**Rate limit:** same 30 requests per minute per IP as /api/phrases, shared state.

**Upstream call:**

```
POST https://api.groq.com/openai/v1/audio/transcriptions
Authorization: Bearer ${env.GROQ_API_KEY}
Content-Type: multipart/form-data

file=<binary>
model=whisper-large-v3-turbo
language=en
```

**Response:**

```ts
interface TranscribeResponse {
  text: string;
  degraded?: boolean;
}
```

If the upstream fails, return `{ text: '', degraded: true }`.

---

## Client FetchPhraseProvider

```ts
// apps/seance/src/engine/phraseProvider.ts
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
  private cache = new Map<string, Candidate[]>(); // LRU, max 20 entries
  private cacheOrder: string[] = [];

  constructor(
    private readonly baseURL: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async fetchPhrases(context: PredictorContext): Promise<Candidate[]> {
    if (context.privacy) return [];

    const request: FetchPhrasesRequest = {
      partnerUtterance: context.partnerUtterance,
      sentenceSoFar: context.sentenceSoFar,
      prefix: context.prefix,
      recentLines: [], // populated by engine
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

      if (!res.ok) return [];

      const data = (await res.json()) as FetchPhrasesResponse;
      if (data.degraded) return [];

      const candidates: Candidate[] = data.phrases.map((p, i) => ({
        id: `phrase:${i}`,
        label: p.text,
        kind: 'phrase',
        score: p.score,
      }));

      this.putCache(cacheKey, candidates);
      return candidates;
    } catch {
      return [];
    } finally {
      clearTimeout(timeoutId);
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
```

---

## Engine integration

Update `createLocalPredictor` signature:

```ts
export function createLocalPredictor(
  cacheData: PersonalCacheData | null,
  phraseProvider?: PhraseProvider,
): Predictor {
  const provider = phraseProvider ?? new NullPhraseProvider();
  // ... rest unchanged
  return new MixturePredictor(ngramModel, wordModel, provider, personalCache, weights);
}
```

Update `createBrowserEngine` in `createEngine.ts`:

```ts
const phraseProvider = new FetchPhraseProvider(window.location.origin);
const predictor = createLocalPredictor(null, phraseProvider);
```

Update `SeanceEngine` to pass `recentLines` in the predict call:

```ts
// In requestPrediction():
const recentLines = state.history.slice(0, 5).map((line) => line.text);
this.deps.predictor.predict({
  prefix,
  sentenceSoFar: state.compose.text,
  partnerUtterance: state.partnerUtterance ?? '',
  hourOfDay: new Date().getHours(),
  privacy: state.settings.privacyMode,
});
```

Add `partnerUtterance: string` to `EngineState` and clear it in `handleChosen` when
`control:SPEAK` is confirmed.

Change `DEFAULT_SETTINGS.privacyMode` from `true` to `false`.

---

## Listen toggle UI

```tsx
// apps/seance/src/compose/ListenToggle.tsx
interface ListenToggleProps {
  onTranscript: (text: string) => void;
  recognizer?: SpeechRecognitionLike;
  recorder?: MediaRecorderLike;
}

export function ListenToggle({ onTranscript, recognizer, recorder }: ListenToggleProps) {
  const [listening, setListening] = useState(false);
  const [recording, setRecording] = useState(false);

  const start = () => {
    if (recognizer) {
      recognizer.start();
      setListening(true);
    } else if (recorder) {
      recorder.start();
      setRecording(true);
      setTimeout(() => {
        recorder.stop();
      }, 8000);
    }
  };

  const stop = () => {
    recognizer?.stop();
    recorder?.stop();
    setListening(false);
    setRecording(false);
  };

  return (
    <button
      aria-label="Listen to partner"
      onClick={() => (listening || recording ? stop() : start())}
    >
      {listening || recording ? <MicOff /> : <Mic />}
      {(listening || recording) && <span className="indicator" aria-hidden />}
    </button>
  );
}
```

Wire in `ComposeBar.tsx`: when a transcript is received, call `engine.setPartnerUtterance(text)`.

---

## Error states

| Situation                  | Behavior                                                       |
| -------------------------- | -------------------------------------------------------------- |
| /api/phrases timeout       | provider returns [], predictor uses char + word models only    |
| /api/phrases 429 or 500    | degraded: true, provider returns []                            |
| Groq key missing           | degraded: true, provider returns []                            |
| Web Speech API unavailable | ListenToggle uses MediaRecorder fallback                       |
| MediaRecorder unavailable  | ListenToggle is disabled                                       |
| /api/transcribe fails      | degraded: true, text: '', no partner utterance stored          |
| privacy mode on            | provider.fetchPhrases() returns [] immediately without a fetch |
| offline (fetch fails)      | provider returns [], predictor uses local models               |

---

## Correctness Properties

- **P-PC-1 (phrase provider well-formed):** for any response body from /api/phrases, the provider
  returns candidates with unique ids, finite non-negative scores, and kind 'phrase'.
- **P-PC-2 (privacy enforcement):** when context.privacy is true, fetchPhrases returns [] without
  calling fetch.
- **P-PC-3 (timeout enforced):** a fetch that takes longer than 1500 ms is aborted and returns [].
- **P-PC-4 (partner utterance cleared):** after the user speaks a reply, partnerUtterance is empty
  in the next prediction.

---

## Sequence: partner asks, user replies

1. Caregiver activates the Listen toggle.
2. Web Speech API transcribes "Do you want tea or water?" (interim=false).
3. `onTranscript` stores it as `partnerUtterance` in engine state.
4. Engine calls `predictor.predict({ ..., partnerUtterance })`.
5. MixturePredictor calls `phraseProvider.fetchPhrases(context)`.
6. FetchPhraseProvider POSTs to /api/phrases with the normalized body.
7. Worker checks cache (miss), calls Groq, returns `{ phrases: [{ text: "Water please", score: 0.5
}, ...] }`.
8. Provider maps phrases to candidates, caches, returns them.
9. MixturePredictor mixes phrase, word, char scores (phrase weight 0.2).
10. prepareCandidates keeps top 3 phrases by score.
11. User selects "Water please" in 1 to 3 activations (acceptance criterion).
12. SPEAK is confirmed, the reply is spoken, `partnerUtterance` is cleared.
