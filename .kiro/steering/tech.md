---
inclusion: always
---

# Tech stack

## Exact versions (from package.json)

| Package                            | Version                         |
| ---------------------------------- | ------------------------------- |
| Node                               | >= 22 (`.nvmrc` pins 24)        |
| TypeScript                         | ^5.7.2                          |
| React                              | ^19.3.0                         |
| react-dom                          | ^19.3.0                         |
| Vite                               | ^8.4.0                          |
| @vitejs/plugin-react               | ^6.3.0                          |
| Vitest                             | ^5.1.0                          |
| fast-check                         | ^4.11.0                         |
| ESLint                             | ^10.16.0                        |
| typescript-eslint                  | ^8.74.0                         |
| Prettier                           | ^3.10.0                         |
| Atkinson Hyperlegible Next, Outfit | @fontsource (seance)            |
| @testing-library/react             | ^16.3.0                         |
| @mediapipe/tasks-vision            | blink detection (core)          |
| kokoro-js                          | ^1.2.1 on-device voice (seance) |
| lucide-react                       | ^0.469.0 icons                  |
| Wrangler                           | v4 (Cloudflare Worker)          |

Language: TypeScript strict everywhere. `"strict": true` is set in `tsconfig.base.json`.
Package manager: npm workspaces. No pnpm, no yarn.

## LLM and API rules

Groq is the only LLM provider. It is called only through the Cloudflare Worker (`/api/phrases`,
`/api/transcribe`, `/api/speak`). The key is a Worker secret (`GROQ_API_KEY`). It is never bundled in the
browser, never logged, never committed.

Active models on our key (verified 2026-12-01):

- `openai/gpt-oss-20b` (fast phrase model, default)
- `openai/gpt-oss-120b` (benchmark comparison)
- `qwen/qwen3.8-27b` (benchmark comparison)
- `whisper-large-v3-turbo` (partner speech transcription, default)
- `whisper-large-v3` (higher accuracy fallback)
- `canopylabs/orpheus-v1-english` (AI voice through `/api/speak`; needs the model terms accepted
  in the Groq console, otherwise the Worker answers 503 and the on-device voice speaks)

Google Gemini is an optional second provider, off by default (its free tier may use prompts for
training).

## Free-tier-only rule

Use only free tiers that never bill. No credit card on file anywhere. No AWS.

- Cloudflare free plan: 100,000 requests/day for the Worker, resets daily, never pauses.
- Groq free tier: roughly 30 requests/min, 1,000+ requests/day for large models. Verify limits in
  the console before each release.

## Offline fallback rule

Every feature that depends on a server call must degrade gracefully to an offline mode:

- The phrase model falls back to the local n-gram + word model when the Worker quota is exhausted
  or the fetch times out (1.5 s timeout).
- Partner transcription falls back to Web Speech API, then fails silently (the Listen toggle shows
  an error state; the board remains usable).
- Speech: Orpheus AI voice, then Kokoro-82M on the device (a background worker; works offline and in
  privacy mode), then the best device voice.
- Keyboard/switch mode is always available without a camera or server.

## Performance budgets (from the project plan, section 15)

- Select event to planchette move: under 100 ms.
- Phrase function p95 latency: under 1,500 ms.
- Char n-gram model bundle: 2 MB or less.
- Vitest unit + property test run: fast enough for a save-triggered hook (target under 30 s for
  the core workspace).
