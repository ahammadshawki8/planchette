# Planchette: Project Plan (single source of truth)

> Spirit boards were for hearing the dead. We built one for the living.

This file is the persistent memory of the project. Any agent or human starting a session reads this file first, then continues from **Section 21: Current Status**. Update Section 21 after every completed task. Do not create other planning or summary documents.

---

## 1. Rules (non-negotiable)

1. **No emojis and no long dashes anywhere.**
   - This applies to docs, code, comments, UI copy, commit messages, the Devpost text and the video captions.
   - Do not use the em dash or en dash characters. Use a colon, comma, hyphen or a new sentence.
   - For visual markers, use icons (Lucide line icons) and favicons, never emoji.
2. **No AI-slop UI.** Follow Section 13 (Design Language). Specifically, none of the following:
   - purple/blue gradient heroes, glassmorphism card grids, generic SaaS landing layouts
   - sparkle "AI" icons, default shadcn look, lorem-style filler copy
   - Every screen must look intentionally designed for this product.
3. **Git and GitHub.**
   - The public GitHub repo is the source of record. Commit and push at every meaningful, working milestone (at least once per completed task).
   - Every commit is authored strictly as `ahammadshawki8` using the GitHub noreply email already in the global git config.
   - Never commit as, or add trailers for, Kiro or any agent or bot: no `Co-authored-by`, no "Generated with" lines. Branch names, tags and messages contain no agent names.
   - Commit messages are plain English, imperative mood, e.g. `Add blink signal adapter with calibration`.
4. **No unnecessary docs.**
   - Do not create summary, report, changelog or "what I did" files after tasks.
   - The only docs are: `Plan.md`, `README.md`, `LICENSE`, files under `.kiro/`, and inline code comments where they add real value.
   - Progress goes in Section 21 of this file only.
5. **Kiro builds every feature task; the reviewer fixes review failures.**
   - The organizer ruled that work done through another AI coding tool does not count as using Kiro.
   - The reviewer (senior agent) plans, writes Kiro prompts, reviews, tests and verifies.
   - Workflow (owner decision, 2026-12-01): give Kiro one task, review it when done, fix the review failures directly (no Kiro fix rounds, they waste credits and time), commit, then give Kiro the next task.
   - Every reviewer fix is listed in the README tooling disclosure.
   - The README honestly discloses that an AI assistant was used for planning and review.
   - **Rate-limit fallback (owner instruction):** if Kiro is throttled, politely ask it to continue up to 2 more times, 3 minutes apart (`research/kiro-sessions/run-kiro.sh` automates this).
     - If all 3 attempts are throttled, the reviewer completes that task itself, keeps the change minimal, and logs it in Section 21.
     - The README tooling disclosure must list any such task. The next task goes back to Kiro.
6. **Never break submission compliance.**
   - The repo is public with an OSI license detected in the GitHub About sidebar.
     - Owner decision 2026-12-01: the repo is PRIVATE during development. Make it public again (`gh repo edit ahammadshawki8/planchette --visibility public --accept-visibility-change-consequences`) before pressing Submit on Devpost, so judges never hit a 404. This is a hard gate on the submission checklist.
   - `/.kiro` stays at the root and is never gitignored.
   - The two apps live in two separate folders.
   - All code is created after Oct 30, 2026.
   - Disclose any third-party code or datasets.
7. **No secrets in git.** Keys live in `.env` (gitignored) and in hosting provider env vars. Scan before every push.
8. **Safety first for users who cannot speak.**
   - Nothing is spoken, sent, or executed without explicit user confirmation.
   - Letter-by-letter spelling is always reachable.
   - An undo is always available.
9. **Accessibility.**
   - WCAG 2.2 AA minimum.
   - Every feature is operable with a single switch (keyboard key) without a webcam.
   - Respect `prefers-reduced-motion`.
10. **Verify before claiming done.** A task is done only when its acceptance criteria pass, with the actual command output shown (tests, build, lint, type-check, e2e where relevant).
11. **Small, reviewable steps.** One Kiro task = one coherent change with tests. No giant unreviewable dumps.
12. **Dependencies.**
   - Only permissively licensed dependencies (MIT, Apache-2.0, BSD, ISC).
   - Verify dataset licenses before bundling, and record them in the README.
13. **Keep it alive, and keep it free.** Hosted apps and API keys must keep working until judging ends on Jan 29, 2027.
   - Use only free tiers that never bill: no credit card on file anywhere (no AWS).
   - Every external call is rate-limited and cached so that free quotas cannot run out during judging.
14. **English first.** Shipping a polished English product is the top priority (owner decision, 2026-12-01). Bangla and any other language are an optional stretch, built only after every English P0 and the submission package are done. All submission materials are in English.
15. **Copy and messaging.** No medical claims. Say "communication aid", never "medical device". Keep claims backed by our own benchmark or cited research.
16. **Brand.** Follow the owner's poster `assets/brand/poster.png`: the logo, the "Planchette" wordmark, the tagline "Where Every Blink Becomes a Conversation.", and the spooky night-and-ember palette (Section 13).

---

## 2. How to resume a session

1. Read this whole file. Section 21 shows what is done and the next task.
2. Run `git status` and `git log --oneline -15` to confirm the repo matches Section 21.
3. Continue with the next unchecked task in Section 21, using the Kiro prompt template in Section 3.
4. After finishing a task:
   - tick it in Section 21
   - add one line to the Status Log
   - commit and push.

---

## 3. Roles and workflow

| Role | Who | Responsibilities |
|---|---|---|
| Senior engineer / reviewer | AI assistant (planning and review) | Planning, research, writing Kiro prompts, reviewing diffs, running tests, browser verification, updating Plan.md, git hygiene checks. Never writes product code. |
| Implementer | Kiro (IDE, CLI v3, Crew) | Writes all product code, specs, steering, hooks, tests. Executes spec tasks. |
| Owner | Ahammad Shawki (student) | Approvals, account and credential setup, the Devpost form (team representative), recording the demo video, real-user testing, final submission. |
| Teammate | Nourin (student) | Advises outside this device (suggestions, reviews, ideas). Never assign her tasks and never block work waiting on her; all project tasks are done on this device by the owner, the reviewer and Kiro. |

**Loop per task:**
1. The reviewer writes a Kiro prompt.
2. The reviewer runs it with Kiro CLI:
   - Command: `kiro-cli chat --no-interactive --trust-workspace --trust-tools=<minimal set>`, in the background, logging the transcript.
   - IDE-only work (spec mode visuals, hook demos for the video) is done in the Kiro IDE by the owner, or by the reviewer in a desktop computer-use session.
3. Kiro implements.
4. The reviewer reviews the diff, runs the verification commands, and checks the UI in a browser.
5. If there are issues, the reviewer writes a fix prompt for Kiro and the loop repeats.
6. When it is clean: commit, push, update Section 21.

**Kiro prompt template** (every prompt to Kiro uses this structure):

```
CONTEXT: Read Plan.md sections <N, M>. Relevant spec: .kiro/specs/<name>/.
TASK: <one coherent change>
SCOPE: Files/folders you may touch: <list>. Do not touch: <list>.
REQUIREMENTS:
- <bullet list, testable>
ACCEPTANCE CRITERIA:
- <observable results>
TESTS: <unit / property-based / e2e expected>
CONSTRAINTS: Follow Plan.md Section 1 rules (no emojis, no long dashes, no AI-slop UI, no new docs).
VERIFY: Run <commands> and show the output.
DONE WHEN: All acceptance criteria pass. Do not commit; the reviewer commits.
```

---

## 4. Elevator pitch (193 characters)

Planchette is a spirit board for the living: people who can't speak or move just blink, and AI guides the planchette to what they mean. One webcam, no $10k device. They can even code with Kiro.

**Tagline (official, from the poster):** Where Every Blink Becomes a Conversation.

---

## 5. Description

Planchette is an open-source **skeleton** for building interfaces that are controlled by a **single signal**: a blink, an eyebrow raise, a cheek twitch, a sound, or one physical switch.
- Instead of making the user step through every letter, a prediction engine moves the planchette toward what the user most likely means.
- One blink can choose a letter, a word, or a whole sentence.
- New boards are built from a one-page spec, and Kiro hooks wire them into the engine automatically.

Two distinct applications are built from the same skeleton:

1. **Seance** (App 1, hosted web app): a communication board for people with ALS/MND, locked-in syndrome, or anyone temporarily voiceless (for example intubated ICU patients).
   - It listens to the question a family member asks and ranks likely answers before the user blinks.
   - It speaks the result aloud.
   - It ships in English. Bangla is an optional stretch goal.
2. **Possession** (App 2, Kiro Crew app): lets a developer who can no longer type **drive the Kiro agent by blinking**. They can:
   - pick a spec task
   - answer the agent's questions
   - approve or reject its actions.
   - It talks to Kiro through the Agent Client Protocol (`kiro-cli acp`).
   - It also hosts **Familiar**, a nightly Crew agent that learns the user's personal phrases and sends a morning summary to a caregiver.

A third board, **Voodoo** (an ICU pain map: where does it hurt, how much), is generated from a one-page spec by the `board-smith` Kiro agent during the demo, as proof that the skeleton is versatile.

---

## 6. Problem statement

**Who:** people who can think and understand perfectly but cannot speak or move: ALS/MND, locked-in syndrome, brainstem stroke, high spinal injury, and intubated ICU patients.

**What happens today:**
- Low-tech letter boards: a caregiver points at letters one by one while the patient blinks. Slow, exhausting, and the caregiver must be present.
- Eye-gaze typing averages about **8 to 10 words per minute**, against roughly 150 for speech.
- Dedicated eye-tracking AAC systems cost **$5,000 to $10,000**.
- Free apps (e.g. Google Look to Speak) only choose among a few preset phrases.
- In the ICU, many voiceless patients report extreme difficulty communicating, which leads to anxiety, panic and anger.

**Why it matters:** every blink costs effort, and fatigue is real. When communication is slow, the person is left out of their own conversations and their own care decisions. Developers and knowledge workers who lose motor function also lose their livelihood.

**Our bet:** combine one reliable signal with a prediction engine that knows the conversation, so each blink carries far more information. Make it run on a normal laptop webcam, free and open source.

---

## 7. Competition targets and compliance

**Hackathon:** Kiroween 2026 (Devpost, sponsor AWS/Kiro).
- **Deadline:** Fri Dec 4, 2026, 2:00 PM PT (= Sat Dec 5, 4:00 AM GMT+6). No extensions. No edits after the deadline.
- **Our internal deadline:** submit by Dec 4, 10:00 PM GMT+6.
- **Judging:** Dec 16, 2026 to Jan 29, 2027. Winners are announced around Feb 3, 2027.

**Category:** Skeleton Crew.

**Prize targets:**
- 1st Overall ($30k). The fallback is Best Skeleton Crew ($5k); a project can win one Overall or one Category prize.
- Best Student Project: Skeleton Crew ($1.5k + 1 year of Kiro Pro Max). All team members must be students.
- Best Demo ($1k): the highest Presentation score within the top 10% overall.
- Best Kiro Crew App ($1k): link to `apps/possession`; a subfolder is allowed per the organizer.
- Bonus Blog Prize (2,000 credits) and Social Blitz (3 months of Kiro Pro+).

**Judging criteria** (equal weight, 10 points each):
- **Potential Impact:** a real problem, a real audience, would someone use it.
- **Technological Implementation:** how thoroughly and skillfully Kiro is used; variety; experimentation.
- **Design:** a complete, coherent, polished product, not a proof of concept.
- **Innovation/Idea:** novel; unusual technologies or public datasets combined.
- **Presentation:** the video shows it working end to end; the pitch says what, who, and why; memorable.
- Stage One is pass/fail on theme fit and sufficient Kiro use. Insufficient Kiro use means disqualification.

**Hard compliance checklist:**
- [ ] Public GitHub repo (flip it back from private first), OSI license visible in the About sidebar
- [ ] `/.kiro` at the root, not gitignored (specs, hooks, steering, agents, settings)
- [ ] Two separate app folders: `apps/seance`, `apps/possession`
- [ ] Working app URL (Seance hosted); test instructions in the private judges field
- [ ] Public YouTube video under 3:00, no copyrighted music, no Kiro logo misuse
- [ ] Text description plus a Kiro usage writeup answering all 8 prompts (Section 12)
- [ ] Student details for every member; Crew app URL; blog URL; social URL
- [ ] All materials in English; no secrets in the repo

---

## 8. Research and evidence

**Problem and need**
- Eye-gaze typing averages 8 to 10 words per minute. Google SpeakFaster: https://research.google/blog/speakfaster-revolutionizing-communication-for-people-with-severe-motor-impairments/
- LLM abbreviation expansion raised text-entry rates for two ALS eye-gaze users by 29 to 60% (Cai et al., Nature Communications 2024): https://research.google/pubs/using-large-language-models-to-accelerate-communication-for-eye-gaze-typing-users-with-als/
- Commercial eye-gaze AAC (Tobii DynaVox) costs $5,000 to $10,000 (Microsoft Research GazeSpeak paper): https://microsoft.com/en-us/research/uploads/prod/2017/01/gazespeakUpdated.pdf
- ALS prevalence is about 4.4 per 100,000 worldwide, roughly 300k to 400k people (meta-analysis): https://pubmed.ncbi.nlm.nih.gov/31797084/
- Voiceless ICU patients: 49% face extreme communication difficulty, causing anxiety, panic, frustration and anger (Brambilla 2025): https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11969292/
- In late-stage ALS, eye movement can also degrade, so alternative inputs matter (Frontiers 2020): https://frontiersin.org/articles/10.3389/fnhum.2020.595890/pdf

**Approach (scientific basis)**
- LLM character predictions for AAC; LLM-driven Dasher-style interfaces are listed as future work (Gaines and Vertanen, arXiv 2501.10582): https://arxiv.org/abs/2501.10582
- Noise-resilient single-switch scanning model (arXiv 1712.10073): https://arxiv.org/pdf/1712.10073
- Partner context: using the conversation partner's words improves AAC predictions (Vertanen, ASSETS 2017): https://www.keithv.com/pub/aacdialogue/VertanenDialogueAAC.pdf
- Partner speech recognition for AAC prediction (Adhikary et al. 2019): https://aclanthology.org/W19-1706.pdf
- Public AAC-like corpora: https://keithv.com/pub/comm2 and https://keithv.com/pub/aacdialogue
- Multilingual AAC datasets (Vertanen, MRL 2026): https://aclanthology.org/2026.mrl-1.31/, data at https://osf.io/bnfdv.
  - **Bengali is included** (34 languages in total).
  - Three of the four datasets allow commercial use under CC licenses: Multilingual COMM2, Turk, Imagine. Multilingual DailyDialog is CC BY-NC-SA, so do NOT use it.
- **Training corpora** (English, all CC BY 4.0 per aactext.org; credit them in the README):
  - COMM2 (1,506 communications): http://aactext.org/comm2/comm2.txt
  - Turk dialogues (1,419 dialogues; use the filtered version): http://aactext.org/turk/turk-dialogues-filtered.txt (cite Vertanen 2017 and Adhikary et al. 2019)
  - Imagine (about 6,100 communications): http://www.aactext.org/imagine/aac_comm.zip (cite Vertanen and Kristensson, EMNLP 2011)
  - Do not use `lm_test_switch.txt` or `lm_test_comm.txt` from the imagine zip; they have no stated license.

**Prior art and how we differ**

| Prior art | What it does | Our difference |
|---|---|---|
| Google Look to Speak | Gaze left/right/up to choose preset phrases | Open vocabulary; letters, words and phrases; a prediction engine; partner context |
| OptiKey, Windows Eye Control | Eye-gaze keyboards (need an eye tracker for best use) | Single-signal; works with a blink on a webcam, or with any switch |
| Dasher | Continuous zooming text entry driven by a character model | Single-switch, discrete, noise-robust; LLM and partner-context priors; spirit-board UX |
| Devpost blink apps (Glance, Blink Speech, Eye Select, VisionKey) | Blink or gaze to choose phrases or letters | Probability-driven planchette, partner listening, benchmarked efficiency, blink-driven Kiro (Possession) |
| SpeakFaster (Google research) | LLM abbreviation expansion for gaze typists | Integrated with single-switch selection; open source; no eye tracker |
| Voiceye, OptiKey for coding | Keystroke-level coding by gaze | Intent-level agentic coding: blink to approve and steer the Kiro agent |

**Kiro platform facts we rely on**
- Kiro CLI exposes ACP: `kiro-cli acp`, JSON-RPC over stdio. https://kiro.dev/docs/cli/acp/
- Kiro Crew apps:
  - an `app.json` manifest with agents, skills, crons and UI pages (React + Vite ESM built against `@kirocrew/app-sdk`)
  - an optional backend (`node` or `python` type; `exec` is refused on native Windows)
  - the gateway runs on localhost:5476.
  - Docs: https://kiro.dev/docs/crew/apps/
- Native Crew channels: Slack, Discord, Teams, WhatsApp, Feishu, and the dashboard notifications panel. Email, SMS and Telegram are not native.
- Kiro powers: `plugin.json` + skills + `mcp.json`; partner powers include Netlify, Supabase, Figma, Stripe, Postman, Neon, Datadog, Dynatrace, Strands, Aurora. https://kiro.dev/docs/powers/

---

## 9. Features

Priority: **P0** = must ship for submission; **P1** = strongly wanted; **P2** = stretch.

### 9.1 planchette-core (the skeleton)

| ID | Feature | Pri |
|---|---|---|
| C1 | Signal adapter interface plus adapters: keyboard/switch (any key, USB switches), blink (MediaPipe FaceLandmarker blendshapes) | P0 |
| C2 | More adapters: eyebrow raise (`browInnerUp`), cheek puff, mouth open, sound/puff (mic amplitude) | P1 |
| C3 | Calibration: per-user thresholds, intentional vs natural blink (duration), fatigue-aware adaptive dwell | P0 |
| C4 | Chooser: probability-balanced group scanning (Section 11.3) with undo, confirm, and a noise model | P0 |
| C5 | Predictor interface plus character n-gram model (English) | P0 |
| C6 | Word completion model with a personal lexicon (names, places) | P0 |
| C7 | Phrase model via LLM (server function), with partner-context conditioning | P0 |
| C8 | Mixture and personal adaptation (recency cache, imported personal priors) | P1 |
| C9 | Board definition format (a board = option sources + layout + output actions), validated with a schema | P0 |
| C10 | Output actions: speak (TTS), copy, send to a callback/API | P0 |
| C11 | Bangla: grapheme-cluster aware character model and board layout (stretch, only after English is complete) | P2 |
| C12 | Event log (local, private) for personalization and the benchmark | P1 |

### 9.2 Seance (App 1, `apps/seance`)

| ID | Feature | Pri |
|---|---|---|
| S1 | Spirit-board UI: letter arcs, YES/NO, GOODBYE (= speak/finish), phrase cards, animated planchette | P0 |
| S2 | First-run calibration flow (camera permission, blink calibration, switch test); usable without a camera | P0 |
| S3 | Compose bar with the sentence so far; speak aloud on confirm; history of spoken lines | P0 |
| S4 | Partner listening: a "Listen" toggle transcribes the partner's question and pre-ranks answers | P0 |
| S5 | Quick phrases (needs: water, pain, toilet, adjust position, call nurse, I love you), editable | P0 |
| S6 | Calm mode: high contrast, no ornament, no flicker; large type; reduced motion | P0 |
| S7 | Caregiver settings: dwell time, signal type, voice, language, personal lexicon, privacy mode (local only) | P0 |
| S8 | Bangla UI and speech (stretch, only after English is complete) | P2 |
| S9 | Export/import of personal data (phrases, lexicon, priors) as a JSON file | P1 |
| S10 | "Judge mode" quick tour, so a first-time visitor understands it in 30 seconds | P0 |

### 9.3 Possession (App 2, `apps/possession`, a Kiro Crew app)

| ID | Feature | Pri |
|---|---|---|
| P1 | Crew app packaging: `app.json`, UI page(s), node backend, agent, skill, crons | P0 |
| P2 | ACP bridge in the backend: spawn `kiro-cli acp`, initialize, new session in a chosen project folder, prompt, stream updates, handle permission requests, cancel | P0 |
| P3 | Spec task picker: parse `.kiro/specs/*/tasks.md`, list open tasks as board options, and send "implement task X" | P0 |
| P4 | Permission requests shown as YES/NO on the board; agent questions answered with predicted replies or spelling | P0 |
| P5 | Readable progress cards plus optional spoken status | P1 |
| P6 | Familiar: a nightly cron agent builds personal phrase priors from imported Seance logs | P1 |
| P7 | Familiar: a morning caregiver summary through a Crew channel (WhatsApp or Slack if configured, otherwise the dashboard) | P1 |

### 9.4 Benchmark (`benchmark/`)

| ID | Feature | Pri |
|---|---|---|
| B1 | Simulated single-switch user typing target sentences from public AAC corpora | P0 |
| B2 | Baselines: alphabetical row-column scanning, frequency-ordered scanning | P0 |
| B3 | Ablations: char only, + word, + LLM phrases, + partner context (dialogue corpus) | P0 |
| B4 | Noise injection (false and missed activations) and recovery cost | P1 |
| B5 | Output: CSV, a markdown table and a chart image used in the README and video | P0 |

### 9.5 Showcase

| ID | Feature | Pri |
|---|---|---|
| V1 | `board-smith` Kiro custom agent: one-page board spec in, a working board (config, wiring, tests) out | P1 |
| V2 | Voodoo board (ICU pain map) generated by board-smith for the demo | P1 |

---

## 10. Architecture

```
                         +--------------------------------------------------+
                         |                 planchette-core                  |
                         |  (TypeScript library, used by every app)         |
                         |                                                  |
  Webcam ---> [Signal adapters] -> [Signal processor] -> intent events      |
  Key/Switch->|  blink, brow,   |   | debounce, dwell, |   (SELECT/UNDO)    |
  Mic ------->|  key, sound     |   | calibration      |        |           |
                         |                                      v           |
                         |  [Predictor mixture] ---------> [Chooser]         |
                         |   char n-gram | word model      groups, dwell,    |
                         |   phrase LLM  | personal cache  noise model       |
                         |   (via proxy) |                                   |
                         |        ^                             |            |
                         |        | context                     v            |
                         |  [Context providers]          [Board runtime]     |
                         |   partner speech, history,     board schema,      |
                         |   time, personal profile       output actions     |
                         +--------------------------------------------------+
                                  |                                 |
          +-----------------------+                                 +-------------------------+
          v                                                                                   v
+-------------------------------+                                      +--------------------------------------+
| apps/seance (web, Cloudflare) |                                      | apps/possession (Kiro Crew app)      |
| React + Vite PWA              |                                      | UI page (React, @kirocrew/app-sdk)   |
| Spirit board UI, TTS          |                                      | Node backend:                        |
| Local storage (IndexedDB)     |                                      |   ACP bridge <-> kiro-cli acp        |
|        |                      |                                      |   spec task parser                   |
|        v                      |                                      | Familiar: agent + skill + crons      |
| Cloudflare Worker (free)      |                                      |   nightly priors, morning summary    |
|  /api/phrases -> Groq LLM     |                                      |   -> Crew channels (WhatsApp/Slack)  |
|  /api/transcribe -> Groq      |                                      +--------------------------------------+
|     Whisper (partner speech)  |
|  rate limit + cache           |
+-------------------------------+
                                                                                       |
                                                                                       v
                                                                         Kiro agent working in a target repo

benchmark/ (Node CLI) uses planchette-core with simulated users on public AAC corpora.
.kiro/ (specs, steering, hooks, agents, settings) drives development, and ships with the skeleton.
```

**Tech stack**
- **Language:** TypeScript (strict) everywhere; Node 24 locally; npm workspaces.
- **Seance:**
  - React 19 + Vite, plain CSS with design tokens (CSS custom properties, CSS Modules). No UI kit defaults.
  - Lucide icons; Web Speech API for STT and TTS, with fallbacks noted in Section 11.
- **Vision:** `@mediapipe/tasks-vision` FaceLandmarker with blendshapes, running in the browser (GPU delegate, CPU fallback).
- **LLM:** **Groq free tier** (no credit card), called only through our Cloudflare Worker. The key is a Worker secret.
  - Models confirmed available on our key (2026-12-01): `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, `whisper-large-v3`, `whisper-large-v3-turbo`, `canopylabs/orpheus-v1-english` (TTS), plus guard models.
  - Phrase model: start with `openai/gpt-oss-20b` (fast); compare with `qwen/qwen3.8-27b` and `openai/gpt-oss-120b` in the benchmark. Choose by quality, latency and the free-tier limits shown in the Groq console.
  - Optional English TTS voice: `canopylabs/orpheus-v1-english` (P2; the browser TTS is the default).
  - Free-tier limits are per organization, roughly 30 requests/min and 1,000+ requests/day for larger models. Verify in the console.
  - Optional second provider behind a flag: Google Gemini free tier. Note that its free tier may use prompts for training, so it is off by default.
  - The Worker does per-IP rate limiting and caching (Cloudflare Cache API). When the quota is exhausted it falls back gracefully to the offline n-gram mode.
- **Possession:**
  - Kiro Crew app; UI built as an ESM library with Vite (externals: react, react-dom, react/jsx-runtime, lucide-react, `@kirocrew/app-sdk`).
  - Backend type `node`; the committed `ui/dist/index.mjs` is required.
- **Testing:** Vitest + fast-check (property-based), Playwright (e2e), axe-core (a11y).
- **Hosting:** **Cloudflare free plan**: a Worker serving the Seance static assets plus `/api/*`. 100,000 requests/day, resets daily, never bills; over the limit it errors, it does not pause the account. Deploy with `wrangler`, with Cloudflare's official MCP servers for docs.
  - Rejected: Netlify (2026 reports of free sites stuck paused) and Vercel Hobby (30-day pause on overage, non-commercial only).
- **CI:** GitHub Actions: type-check, lint, unit + property tests, build.

**Repo structure**
```
/.kiro/            specs/, steering/, hooks/, agents/, settings/mcp.json
/packages/planchette-core/
/apps/seance/
/apps/possession/  app.json, ui/, backend/, agents/, skills/
/benchmark/        harness, dataset fetch script (datasets not committed unless license allows), results/
/Plan.md  /README.md  /LICENSE
```
The local `research/` folder (competition notes) stays out of git through `.gitignore`.

---

## 11. Key technical designs

### 11.1 Signal pipeline
- **Adapters** emit raw samples. For example, blink: per-frame `eyeBlinkLeft` and `eyeBlinkRight` scores from FaceLandmarker blendshapes, about 30 fps.
- The **processor** turns samples into intent events:
  - An **intentional blink** = both eyes above the calibrated threshold for at least `minHoldMs`, default 300 ms. Natural blinks are about 100 to 150 ms and are ignored.
  - A long hold (default 1,000 ms or more) = UNDO.
  - A refractory period after each event prevents double triggers.
- **Calibration:**
  - Record the open-eye baseline and 3 deliberate blinks.
  - Set the threshold at the midpoint between the open-eye and closed-eye score distributions.
  - Re-check if the false-trigger rate rises (fatigue).
- **Keyboard/switch adapter:** keydown = SELECT, long press = UNDO. This mode is always available.

### 11.2 Prediction mixture
- **Char model:** interpolated character n-gram (order 5, Kneser-Ney or PPM-style). Trained offline on public AAC corpora; shipped as a compact JSON/binary of about 2 MB or less; deterministic and fast.
- **Word model:** prefix trie with unigram and bigram frequencies from the same corpora, plus the personal lexicon with a boost.
- **Phrase model:**
  - Runs as Groq through the Cloudflare Worker `/api/phrases`.
  - Input: partner's last utterance, the user's recent lines, the current prefix, time of day, profile facts the user allowed.
  - Output: JSON with 6 to 8 candidate replies and scores.
  - 1.5 s timeout; cached; never blocks letter or word mode.
- **Combination:**
  - Candidates at each step = phrase cards (at the start of an utterance, or when partner context is present) + word completions for the current prefix + next characters.
  - Scores are normalized into one distribution with mixture weights tuned on the benchmark.
- **Privacy mode:** no server calls; char + word models only.

### 11.3 Chooser (single-switch probabilistic scanning)
- Input: the candidate distribution, plus control items (UNDO, SPEAK, LETTERS, SPACE) with floor probabilities.
- **Partition** candidates into k ordered groups (k = 2 to 4) with roughly equal probability mass, using a greedy Huffman-like k-ary split. Groups are ordered by descending mass.
- **Scanning:**
  - The planchette visits each group for `dwellMs` (adaptive, default 1,200 ms).
  - SELECT picks the highlighted group; selection recurses until one item remains.
  - Committing SPEAK requires a confirm step.
- **Noise:**
  - After every selection, UNDO is offered first for one dwell (escape hatch).
  - A missed full cycle restarts with a longer dwell.
  - The design follows the noise-resilient scanning literature (Section 8).
- **Property-based invariants** (fast-check):
  - every candidate is reachable
  - expected scan steps are never worse than uniform linear scanning on the same set
  - UNDO always restores the previous state
  - group masses sum to 1
  - no empty groups
  - the partition is deterministic for equal inputs.

### 11.4 Partner context
- A **Listen** toggle (caregiver tap, or auto with voice activity detection).
- **STT:**
  - Primary: the Web Speech API (`en-US`, `bn-BD`) where the browser supports it.
  - Secondary: a short audio clip is sent to `/api/transcribe`, which calls Groq Whisper (`whisper-large-v3-turbo`; free tier about 2,000 requests/day; Bengali supported).
  - Offline Whisper via transformers.js is P2.
- The transcript appears as "The question" on the board and feeds the phrase model.

### 11.5 Possession ACP bridge
- The backend spawns `kiro-cli acp` (v3 engine) with cwd = the user-selected project.
- It speaks JSON-RPC over stdio: `initialize`, `session/new`, `session/prompt`, `session/update` (notifications), `session/request_permission`, `session/cancel`.
  - Verify the exact method names and payloads against the docs with Context7 MCP before implementing.
- The UI gets events through the Crew app proxy (`/apps/<name>/api/*`). Use SSE if the gateway proxy passes it through; otherwise use short polling.
  - Verify the request signature with the HMAC proxy check.
- Mapping to the board:
  - a permission request becomes YES/NO
  - an agent question becomes predicted replies plus spelling
  - a task list becomes options
  - streamed agent text becomes readable progress cards.

### 11.6 Familiar (Crew agent)
- The Seance export (JSON) is imported into the Possession app data dir. There is no cloud sync; only file import, for privacy.
- **Nightly cron** (`0 3 * * *`): the agent rebuilds personal priors JSON (frequent phrases by time of day, new names). Seance can import the result.
- **Morning cron** (`0 8 * * *`): the agent writes a short, kind caregiver summary, e.g. "Asked for water 6 times yesterday; mentioned pain twice in the evening". It goes out through the configured Crew channel.

### 11.7 Benchmark
- A **simulated user** knows the target text. At each step it selects the group containing the next correct item, and counts scan steps and activations.
- **Metrics:**
  - activations per character
  - scan steps per character
  - estimated words per minute at a given dwell
  - keystroke savings
  - recovery cost under injected noise.
- **Test sets:** public AAC communications; dialogue corpus for the partner-context ablation. Use a fixed random sample with a seed.
- LLM calls are cached on disk so the results are reproducible.

### 11.8 Bangla (stretch goal, English ships first)
- Text is handled as grapheme clusters (`Intl.Segmenter`).
- The board layout groups independent vowels, consonants, vowel signs (kar) and common conjuncts.
- TTS: browser Bangla voices where available (verify on Chrome Windows). STT: `bn-BD` via the Web Speech API.

---

## 12. Kiro usage plan (evidence map for the writeup)

| Writeup prompt | Our planned evidence |
|---|---|
| IDE, CLI, Web, Crew | CLI v3 (same harness as the IDE since 3.0): the main implementation surface. The reviewer drives it headless with `kiro-cli chat --no-interactive`, and every session transcript is kept as evidence. It is also the ACP runtime inside Possession. IDE: spec authoring and review, file-event hooks, and the video shots of spec tasks and hooks firing. Crew: Possession + Familiar app, crons, channels. Web: run at least one background task in Kiro Web and document how it differed. |
| Custom agents | `board-smith` (generates boards from a spec), `a11y-reviewer` (reviews UI diffs against Section 13 and WCAG), the Familiar agent in Crew |
| Agent hooks | Run property tests on save in core; auto-wire a new board file; a11y audit on UI component save; lint rule blocking emojis and long dashes; secrets scan before commit; README feature-table sync on spec completion |
| Spec-driven development | One spec per component: `core-signal`, `core-chooser`, `core-predictor`, `seance-app`, `possession-crew-app`, `familiar`, `benchmark`, `bangla`. EARS requirements, design, tasks. Compare with vibe-coded spikes in the writeup. |
| Steering docs | `product.md`, `tech.md`, `structure.md`, `design-language.md` (Section 13), `accessibility-and-safety.md` (Rules 8 and 9), `testing.md` (PBT rules), `writing-style.md` (Rule 1) |
| MCP | Context7 (MediaPipe, ACP, Crew SDK, Groq docs), Playwright MCP (e2e and screenshots), Cloudflare docs MCP (Workers, wrangler) |
| Property-based testing | Chooser invariants, n-gram probabilities sum to 1, grapheme segmentation round-trips, signal processor never emits SELECT for holds under `minHoldMs` |
| Kiro powers | Create and publish our own `planchette` power (board-building skill + steering + MCP) so others can build boards; use the Postman power to test the `/api/*` contract; optionally the Figma power for design exploration |

Record evidence as we go: screenshots of hooks firing, spec task progress, and the ACP session in Possession. Collect them under Section 21's evidence list for the video and writeup.

---

## 13. Design language (anti-AI-slop)

Source of truth: the owner's poster `assets/brand/poster.png`. Tokens live in `.kiro/steering/design-language.md`.

- **Concept:** a spirit board at night, lit by one ember. Near-black night background, a warm ember-orange glow for the planchette and every point of focus, dusty mauve for secondary text, off-white for primary text. Spooky through atmosphere (darkness, candlelight warmth, a faint ghost and cobweb at the edges), never through gore or jump scares.
- **Palette (sampled from the poster):**
  - Night background `#08060a`, raised surface `#141019`, border `#2a2130`, ghost watermark `#2c212e`.
  - Ember: deep `#fe690e`, core `#fe7a22`, light `#ffa23a`. The ember gradient (deep to light) is the only gradient allowed.
  - Mauve `#a795a7` for secondary text and the first tagline line. Off-white `#fcfbfc` for primary text.
- **Logo:** an upward-pointing rounded triangle (a planchette) filled with the ember gradient, with a round window cut out just below its center. The wordmark "Planchette" is a bold geometric sans in off-white next to it. The same mark is the favicon.
- **Tagline:** "Where Every Blink Becomes a Conversation." Line 1 in mauve, line 2 in the ember gradient, with a thin ember swoosh beneath on the landing and judge tour only.
- **Typography:**
  - Wordmark, headings and board glyphs: Outfit (geometric sans, OFL, self-hosted), weight 600 to 700.
  - **Atkinson Hyperlegible** for all UI and composed text (designed for low vision).
- **Layout:** the board is the hero and fills the screen. The compose bar is fixed at the bottom. Settings are in a side drawer. No marketing hero, no card grids.
- **Motion:**
  - The planchette glides with physical spring easing and carries a soft ember glow.
  - Focus glow is the only flourish. The ghost watermark may drift very slowly on the landing only.
  - `prefers-reduced-motion` and calm mode remove all ornament (no ghost, no cobweb, no glow pulse, no gradient).
- **Contrast:** AA minimum everywhere; AAA for board glyphs (off-white on night is about 19:1). The board must be readable from 2 meters.
- **Icons:** Lucide line icons only. The favicon is the planchette logo mark.
- **Copy:** warm, plain, respectful. Spooky in the story, the landing and the judge tour, never in patient-facing messages or quick phrases.
- **Banned:** purple or blue gradients (the only gradient is ember orange), glassmorphism, emoji, sparkle icons, stock 3D blobs, cartoon mascots on the board, generic "Get started" heroes, centered single-card layouts, default component library styling.

---

## 14. Safety, privacy, ethics

- Nothing is spoken, sent, or executed without confirmation. The AI only suggests.
- Spelling is always reachable. An undo is always available.
- Privacy mode keeps everything local. The default sends only the minimal context to the phrase function. No logs are stored server-side.
- No voice cloning in scope.
- The Ouija framing is used for storytelling. Patient mode defaults to calm and neutral. Copy is reviewed for sensitivity.
- No medical claims. It is a communication aid; it does not replace clinical AAC assessment.
- In Possession, an ACP permission request is never auto-approved. Every approval is a deliberate selection.

---

## 15. Testing and quality

- **Unit + property tests** (Vitest + fast-check) for everything in `planchette-core`. The coverage target for core is 90% or more.
- **E2E** (Playwright):
  - The Seance flow in keyboard-switch mode: compose and speak a sentence; partner-context ranking with a mocked transcript; calm mode.
  - Possession: the task picker and permission flow against a mocked ACP process.
- **A11y:** axe-core with no serious or critical violations; a manual keyboard-only pass.
- **Performance:** the time from a select event to the planchette moving is under 100 ms. The phrase function p95 is under 1.5 s.
- **CI** on every push: type-check, lint (including the no-emoji/no-long-dash rule), tests, build.

---

## 16. Tier-by-tier implementation guideline

Each tier ends with: all acceptance criteria verified, commit, push, Section 21 updated.

### Tier 0: Foundation and compliance (Dec 1)
1. Create the public GitHub repo `planchette` under `ahammadshawki8`, with an MIT license (shown in the About sidebar), a README stub, and `.gitignore` (node_modules, dist, .env, research/).
2. Set up the npm workspaces monorepo skeleton (`packages/planchette-core`, `apps/seance`, `apps/possession`, `benchmark`), TypeScript strict, ESLint, Prettier, Vitest, and CI.
3. Kiro setup in the IDE:
   - steering files (Section 12)
   - MCP config (Context7, Playwright, AWS docs)
   - first hooks: property tests on save, the no-emoji/no-long-dash check, a secrets check.
4. Create a free Cloudflare account (no card). Set up `wrangler` and the Worker project. Deploy a placeholder Seance page. Store the Groq API key as a Worker secret.
- **Acceptance:** the repo is public with the license detected; CI is green; `.kiro` is committed; the placeholder URL is live.

### Tier 1: Core engine and Seance MVP (Dec 1 to 2)
1. Specs `core-signal`, `core-chooser`, `core-predictor`: requirements, design, tasks, written in Kiro.
2. Implement C1 (keyboard + blink), C3, C4, C5, C6, C9, C10 with property tests.
3. The Seance MVP: board UI per Section 13, a calibration flow, the compose bar, speak, quick phrases, keyboard mode, calm mode.
- **Acceptance:**
  - A user can spell and speak "I need water" using only one key, and using blinks.
  - All property tests pass. Deployed.

### Tier 2: Prediction stack and partner context (Dec 2)
1. Cloudflare Worker routes:
   - `/api/phrases` (Groq LLM)
   - `/api/transcribe` (Groq Whisper)
   - per-IP rate limiting, caching, and graceful offline fallback when the quota is exhausted.
2. The C7 phrase model, the C8 mixture, S4 partner listening, S7 settings, S10 judge mode.
3. Design polish pass with the `a11y-reviewer` agent.
- **Acceptance:**
  - Partner asks "Do you want tea or water?"; the top cards contain a correct answer within 2 s.
  - Phrase selection takes 3 activations or fewer.
  - axe is clean.

### Tier 3: Possession Kiro Crew app (Dec 2 to 3)
1. Spec `possession-crew-app`.
2. Build P1 to P4:
   - Crew app packaging
   - the ACP bridge (verify the protocol first)
   - the task picker
   - permission YES/NO.
3. P5, P6, P7 (Familiar crons + agent + channel summary).
4. Install it in the local Crew; run a real Kiro task on a sample repo by blink.
- **Acceptance:** on camera, a user picks a spec task by blinking, Kiro executes it, and the user approves a permission request by blinking. Familiar's cron runs and posts a summary.

### Tier 4: Benchmark, Bangla, showcase (Dec 3)
1. Benchmark B1 to B5; publish the results table and chart in the README.
2. Stretch only: Bangla C11 + S8, and only if every English P0, the benchmark and the submission package are already done. Otherwise list it as roadmap in the README.
3. The `board-smith` agent + the Voodoo board (V1, V2).
4. Create the `planchette` Kiro power.
- **Acceptance:** the benchmark prints reproducible numbers. The Voodoo board is generated from a one-page spec and works.

### Tier 5: Submission package (Dec 3 to 4)
1. A final README: pitch, demo GIF, how to run, judge test steps, benchmark results, dataset licenses, Kiro usage, an honest tooling disclosure.
2. The Devpost description + Kiro writeup (all 8 prompts, with numbers and screenshots).
3. The demo video (Section 18), uploaded publicly to YouTube.
4. The blog post (dev.to or Hashnode, stating it is for the Kiroween 2026 hackathon) and the social post (must start with `#KiroweenHackathon26`, written by the owner personally).
5. The Devpost form: Skeleton Crew category; bonuses: Student, Best Demo (automatic), Kiro Crew App (link `apps/possession`), Blog, Social. Fill in student details for every member.
6. Final checklist (Section 7), then submit by Dec 4, 10:00 PM GMT+6.

---

## 17. Submission materials checklist
- [ ] Repo public, license detected, `.kiro` present, two app folders
- [ ] Seance URL works in an incognito window; judge test steps in the private field
- [ ] Crew app install steps in `apps/possession/README` section of the main README (no extra doc files)
- [ ] YouTube video public, under 3:00, captions, no copyrighted music
- [ ] Kiro writeup covers all 8 prompts
- [ ] Blog URL, social URL, student details, Crew app URL
- [ ] "Kiro" in Built With; Kiro features named in the description; a spec/hook visible on screen in the video

---

## 18. Demo video plan (under 3:00)

| Time | Shot |
|---|---|
| 0:00 to 0:15 | Dark room, the spirit board, the planchette glides by itself. Reveal: a person blinking. The board speaks "I love you, Ammu." On-screen text: "One blink. One webcam." |
| 0:15 to 0:40 | The problem in 3 numbers (8 to 10 wpm, $5k to $10k devices, ICU distress). A split screen: a paper letter board vs Planchette for the same sentence, with timers. |
| 0:40 to 1:10 | Partner listening: "Tea or water?" and the answer is already on top. Show calm mode briefly. |
| 1:10 to 1:45 | Possession inside Kiro Crew: blink to pick a spec task, Kiro codes, blink YES to approve. |
| 1:45 to 2:05 | Skeleton versatility: board-smith turns a one-page spec into the Voodoo ICU board (timelapse). |
| 2:05 to 2:30 | Kiro evidence: `.kiro` specs, hooks firing, property tests, the Crew app manifest, the benchmark chart. |
| 2:30 to 2:55 | The benchmark result line; the closing line: "Spirit boards were for hearing the dead. We built one for the living." The repo URL. |

---

## 19. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Blink-AAC looks crowded on Devpost | Never pitch "blink to talk". Lead with the prediction planchette, partner context, blink-driven Kiro, and benchmark numbers. |
| Similar to the 2025 winner InteractionKit (MediaPipe gestures) | The engine is input-agnostic language selection; blink is one adapter. State it in the writeup. |
| No real patient validation | The benchmark on a public corpus; try for one consented user session or an SLP or ALS-community quote; modest claims. |
| ACP or Crew proxy details differ from the docs | Verify with Context7 and a spike in Tier 3 step 2 before building the UI. A polling fallback. |
| LLM latency or free-quota exhaustion (Groq limits are per organization) | Phrase calls never block; aggressive caching; per-IP limits; a fast small model; automatic fallback to offline n-gram mode; benchmark LLM results are cached on disk. |
| Free hosting limit hit during judging | Cloudflare free resets daily and never pauses the account. Static assets are cheap; only `/api/*` counts against meaningful work. |
| Webcam or lighting problems for judges | Keyboard mode is always available; judge mode explains it; a demo GIF in the README. |
| Ouija framing seen as insensitive | Calm patient mode, respectful copy, sensitivity review. |
| Bangla voice or STT gaps on Windows Chrome | Verify early in Tier 4; ship English if needed and say so. |

---

## 20. Open questions and decision log

**Open questions (owner):**
1. Can we reach anyone with ALS/MND, an SLP, or an ICU nurse for one feedback session or a quote?

**Answered:**
- Team: Ahammad Shawki (student, representative) + Nourin (student). Both are students, so the team is eligible for Best Student. Both requested 4,000 Kiro credits from their own accounts.
- For the Devpost form, both members need: LinkedIn, student email, year and degree, school name.
- No AWS and no paid APIs. LLM = Groq free tier. Hosting = Cloudflare free plan (Netlify rejected over 2026 pause reports).

**Decisions:**
- 2026-12-01: Category Skeleton Crew. Idea Planchette (scored 8.7 average, against Banshee 8.2 and Ghost Hand 8.4).
- 2026-12-01: Architecture A: web-first Seance; Possession + Familiar as one Kiro Crew app; hybrid prediction (local n-gram + cloud LLM phrases).
- 2026-12-01: Free stack only: Groq free tier for the LLM and Whisper; Cloudflare free plan for hosting and the API proxy. No AWS, no credit cards.
- 2026-12-01: The reviewer is the senior planner and reviewer; Kiro writes all product code (organizer ruling).
- 2026-12-01: Commits are authored only as `ahammadshawki8`; no agent trailers.
- 2026-12-01: Kiro CLI v3 is the main implementation surface (reviewer-driven, headless); the IDE is for specs, hooks and video shots. Kiro prompts and session logs are kept in `research/kiro-sessions/` (local, gitignored), so they survive restarts but stay out of the repo.

---

## 21. Current status

**Environment (verified 2026-12-01):**
- Kiro IDE 1.5.49: installed via winget.
- Kiro CLI 3.8.0: updated from 2.34.0.
- Kiro Crew desktop: installed (version to check in Tier 0).
- git author `ahammadshawki8` with the noreply email.
- GitHub CLI logged in as `ahammadshawki8` (repo scope).
- Node 24.12, npm 11.6, Python 3.14.

**Task board**
- [x] Competition research and past winners analysis
- [x] Idea selection and scoring
- [x] Plan.md written
- [x] Owner + teammate: Kiro credits requested (both accounts)
- [x] Owner: confirm Nourin's student status (confirmed)
- [x] Groq API key created (`planchette-kiroween`, no expiry). Stored outside the repo at `%USERPROFILE%\.planchette\secrets.env`. Never copy it into the repo; in Tier 0.4 it becomes a Worker secret (`wrangler secret put GROQ_API_KEY`) and goes into a local `.dev.vars` (gitignored).
- [x] Cloudflare account exists (owner logged in). No token needed: use `wrangler login` (browser OAuth) in Tier 0.4.
- [x] Tier 0.1 Repo, license, gitignore, README stub (https://github.com/ahammadshawki8/planchette, public, MIT detected)
- [x] Tier 0.2 Monorepo skeleton, CI. `npm run check` = check:text, format:check, typecheck, lint, test, build, all green. Toolchain: ESLint 10, typescript-eslint 8.74, TypeScript 5.x, Vite 8, Vitest 5, React 19.3, fast-check 4.
- [x] Tier 0.3 Kiro steering (7 files), MCP config (context7, playwright, cloudflare-docs), 4 hooks (text-rules, core-property-tests, new-board-wiring, pre-commit-review)
- [ ] Verify the hooks fire in the Kiro IDE (owner, or the reviewer via the desktop app). Facts verified:
  - The hook files use the v1 schema; trigger names were confirmed in the Kiro IDE source (PostFileSave, PostFileCreate, Manual).
  - File matchers are regexes tested against the file path.
  - Headless `kiro-cli --no-interactive` sessions do not execute workspace hooks: a probe hook with PostToolUse never fired. So hooks must be demonstrated in the IDE or in interactive CLI.
- [x] Tier 0.4 Cloudflare Worker, placeholder deploy, Groq secret.
  - Live URL: https://planchette.planchette-seance.workers.dev (the TLS cert for the new workers.dev subdomain was provisioning at deploy time).
  - `GROQ_API_KEY` is set as a Worker secret. Deploy with `npm run deploy --workspace @planchette/seance` (`wrangler login` done as the owner's account).
**Build checklist, tier by tier** (ticked = built and verified; unticked = still open). Timeline (owner, 2026-12-01): finish building on Dec 1; Dec 2 for finalization, extra features, the video and submission. No blog post (owner decision).

- [x] **Tier 1 Core engine + Seance MVP**
  - [x] 1.1 Specs `core-signal`, `core-chooser`, `core-predictor`
  - [x] 1.2 `core-chooser` (probability-balanced scanning, undo, confirm)
  - [x] 1.3 `core-signal` (keyboard and blink adapters, calibration, signal processor)
  - [x] 1.4 `core-predictor` (n-gram, word trie, personal cache, mixture)
  - [x] 1.5 Seance app: spirit board, letter arcs, YES/NO, GOODBYE, word and phrase rails, planchette pointer, setup and calibration panel, compose bar, two-step speak, history, quick phrases, calm mode, settings drawer, judge tour (`?tour=1`), deployed live
  - [x] Live test with a real Space-key switch (Playwright e2e in real Chrome)
  - [ ] Live test with real webcam blinks (needs the owner's camera)
  - [x] TASK-SEA-17 Playwright e2e + axe + CI job: 7 scenarios, no serious or critical axe violations; found and fixed the board hiding under the compose bar on short screens
- [x] **Tier 2 Prediction stack + partner context**
  - [x] `partner-context` spec
  - [x] Worker `/api/phrases` (Groq `openai/gpt-oss-20b`, rate limit, cache, degraded fallback), verified live: fitting replies in 0.87 s
  - [x] Worker `/api/transcribe` (Groq Whisper), deployed
  - [x] `/api/transcribe` live test with a real recording (0.6 to 0.8 s, exact text)
  - [x] FetchPhraseProvider (1.5 s AbortController timeout, LRU cache, privacy mode)
  - [x] Listen toggle (Web Speech, MediaRecorder fallback) and "The question" line
  - [x] S7 settings drawer, S10 judge mode tour
  - [x] Spoken question to transcript to fitting reply cards in about 1.5 s live (target 2 s)
  - [x] Groq model fallback (gpt-oss-20b, gpt-oss-120b, qwen3.8-27b): the free tier is 200K tokens per day per model
  - [x] Accessibility pass: axe clean in every e2e scenario
  - [x] S9 export, import and delete of personal data (JSON in the Familiar import format)
  - [x] C8 personal adaptation saved across sessions and shared with the predictor
- [ ] **Tier 3 Possession Crew app + Familiar**
  - [x] `possession-crew-app` spec
  - [x] P1 Crew packaging: `app.json`, UI bundle, node backend, Familiar agent, skill, crons
  - [x] P2 ACP bridge to `kiro-cli acp` (verified live: session created, events stream)
  - [x] P3 spec task picker (verified live: open tasks listed, grouped by spec)
  - [x] P4 permission requests as YES / NO / ALWAYS (unit-tested)
  - [x] P5 progress cards; spell mode for asking Kiro; keyboard or camera-blink input with fallback
  - [x] P6/P7 Familiar import and caregiver summary (local)
  - [x] Live run by switch only (`apps/possession/scripts/live-switch-demo.mjs`): project, task and 3 permission approvals in 36 s with 5 presses; Kiro created the file and ticked the task
  - [x] Kiro Crew 0.14.0 installed; Possession packaged (`npm run pack:crew`) and installed in Crew
  - [x] Possession enabled and running inside the Crew dashboard (trusted alone via `agent.apps_trusted`; signed proxy calls; project list verified after a clean reinstall from `npm run pack:crew`)
  - [x] Familiar end to end inside Crew: Seance export imported through the signed proxy, caregiver summary shown on the Possession page, both crons registered (found and fixed: Seance stamped history with the page clock, so every import looked older than 24 hours)
  - [ ] Familiar posts its summary through a Crew channel
- [ ] **Tier 4 Benchmark + showcase**
  - [x] `benchmark` spec; B1 simulated user over the real chooser; B2 row-column and frequency baselines; B3 ablations with real LLM phrases (cached); B5 CSV, markdown table, SVG chart
  - [x] First results on 100 COMM2 messages: Planchette 3.1 to 3.2 wpm vs 1.5 wpm row-column (about 2.1x)
  - [x] Partner-set intent matching
  - [x] Speed upgrade shipped: generated AAC corpus + 3-group scanning, 3.14 to 3.92 wpm (2.6x row-column), 1.95 presses per char
  - [x] Full benchmark rerun with LLM phrases on the new key: 4.10 wpm vs 1.50 row-column (2.7x); partner question 5.13 to 6.16 wpm; noise 3.34 / 2.48 / 1.34 wpm at 2/5/10%
  - [x] More generated corpus in COMM2 style (5,535 lines on gpt-oss-120b); n-gram training memoized (240 to 78 ms, identical model) so the predictor still builds under 200 ms
  - [x] B4 noise model; it found that UNDO after an accidental press lost a letter (fixed in core and engine: 0.92 to 3.17 wpm at 2% noise)
  - [x] Board system in Seance, `board-smith` agent, `planchette` power
  - [ ] Install the `planchette` power in the Kiro IDE (owner) and show it activating
  - [x] V2 Voodoo ICU pain board generated by `board-smith` (V3 engine) and verified in the browser
  - [ ] Bangla: dropped for this submission (owner decision); roadmap item in the README
- [ ] **Tier 4c UI redesign and natural voice (reviewer; owner reviews on localhost)**
  - [x] Seance redesign: symmetrical stage (saved phrases, board, suggestions), tilted two-arc board with candle halo on the highlighted group, message strip with confirm and spoken states, setup dialog, grouped settings, tour lower third, symmetric pain map
  - [x] Possession redesign on the same tokens, scoped so nothing leaks into the Crew dashboard
  - [x] Natural voice: Orpheus through `/api/speak` (cached per line, prepared on the first GOODBYE), device fallback ranked by naturalness
  - [x] Second pass from owner review: black and ember, rounded logo, ghost guide, camera preview with blink meter, purposeful motion, no glows
  - [ ] Owner: accept the Orpheus model terms in the Groq console (until then the device voice is used)
  - [ ] Owner review of the UI on localhost, then the reviewer applies the changes
- [ ] **Tier 5 Submission package (Dec 2)**
  - [ ] Final README: pitch, demo GIF, how to run, judge test steps, benchmark results, dataset licenses, Kiro usage, tooling disclosure
  - [ ] Devpost description and the Kiro writeup (all 8 prompts)
  - [ ] Demo video under 3:00, public on YouTube
  - [ ] Social post starting with `#KiroweenHackathon26` (owner)
  - [ ] Verify hooks fire in the Kiro IDE (screen capture for the video)
  - [x] Rotate the Groq API key (it appeared in a local debug log on Dec 1) and re-set the Worker secret
  - [ ] Make the repo public, then fill the Devpost form and submit before Dec 5, 4:00 AM GMT+6

**Kiro account:** the teammate's account, the owner's Google account, the owner's GitHub login and a second Google account all hit their monthly limit on Dec 1. The CLI is now on a fifth account. When a run exits 4, stop and ask the owner.

**Next tasks:**
1. tier4b-boardsmith-power (running): board system, `board-smith` agent, `.kiro/boards/voodoo.md`, `planchette` power.
2. Then `kiro-cli chat --agent board-smith` generates the Voodoo board from its spec (the demo moment).
3. The reviewer: partner-set intent matching in the benchmark, rerun, commit results; S9 export/import if time.

**How Kiro is run:**
- `bash research/kiro-sessions/run-kiro.sh <task> fs_read,fs_write`. The prompt goes in `research/kiro-sessions/<task>.txt`.
- It auto-retries throttling: 3-minute waits, 2 polite retries.
- Kiro only has file tools; its file tools cannot delete files. The reviewer runs npm, git and deletions. `--trust-all-tools` is blocked by the safety check.

**Evidence collected for the writeup/video:**
- PBT win (2026-12-01):
  - The property P-CHO-5 ("no group is empty") failed for chooser `partition()` with the fast-check counterexample `scores=[5e-324, 0, 0], k=3`.
  - The greedy mass bin-packing left a group empty on degenerate masses. A blink user would have landed on a dead option.
  - Unit tests had passed. Fixed by seeding each group before greedy assignment; regression test added. Log: `research/kiro-sessions/tier1.2-chooser*`.
- Spec-driven: 3 specs (`core-signal`, `core-chooser`, `core-predictor`) with EARS requirements, correctness properties, and tasks ticked by Kiro as implemented.
- Kiro throttling handled by the auto-retry runner; full CLI session logs kept in `research/kiro-sessions/`.

**Status log** (one line per completed task, newest first)
- 2026-12-01: Tier 3b/3c Possession polish + input toggle (Kiro; the owner's second Google account hit its monthly limit mid-3c) and Tier 4 benchmark (Kiro scaffolding; the reviewer rewrote the simulation core, metrics and runner). 424 tests green. Kiro accounts used up: teammate, Google, GitHub, second Google. Benchmark noise model (B4) not done.
- 2026-12-01: Tier 2 partner context (Kiro: spec + /api/phrases + /api/transcribe + FetchPhraseProvider + Listen toggle): the reviewer fixed to green (376 tests). Benchmark corpus: COMM2 fetched locally into gitignored benchmark/data/external (license unclear: CC BY 4.0 page vs CC BY-ND 3.0 readme), cited, never committed.
- 2026-12-01: Tier 3 Possession (Kiro, in a parallel worktree, then merged): the reviewer fixed it to green and verified live: real ACP session, open spec tasks listed, path guard, events, standalone UI (backend :4600, `npm run dev:ui` :4601). Gaps for Kiro tier3b: visual polish (brand header, visible scan highlight, progress cards, big YES/NO), BlinkAdapter option, Familiar logic, Crew install test. Kiro accounts: teammate, Google and GitHub all hit the monthly limit; now on the owner's second Google account.
- 2026-12-01: Tier 1.5d Seance tour + component tests: Kiro wrote them; the reviewer fixed the tour driver (derive target from text and board, select through the engine after 450 ms), a real dwell bug (timer not restarted after a selection, and a doubled tick chain when a pending prediction flushed during a tick), and Kiro's test setup. 329 tests green. SEA-17 e2e moved to Tier 5.
- 2026-12-01: Tier 1.5c Seance UI (SEA-11 to 14, 16): Kiro wrote the components; the reviewer fixed board layout, arc geometry (spec updated), planchette pointing, setup wiring, adapter restarts and the smoke test, verified visually in a browser (compose "hi", confirm GOODBYE, banner). 299 tests green. SEA-15 unticked: ScriptedAdapter, tourScript and component tests are missing; they go to Kiro in tier1.5d.
- 2026-12-01: Tier 1.5b Seance engine (SEA-1 to 10): Kiro wrote all of it across 2 accounts (owner's Google account hit its monthly limit; continued on the owner's GitHub login with a different model setting, since `auto` was throttled). 297 tests green across the repo.
  - The reviewer's review fixes (disclosed in the README): core API misuse in the engine and predictor factory, `prepareCandidates` dropping the predictor's control scores and accepting multi-char labels (found by P-SEA-3), the 3-tick speak timeout counting the wrong events, a leaked keydown listener replaced by an injected switch guard (REQ-2.8), live-region announcements added to engine state, predictions held during a speak confirmation, real P-SEA-7/P-SEA-8 property tests replacing placeholders, test typing and jsdom stubs.
  - Follow-up: the seed corpus has about 200 lines (target about 300); extend it in the benchmark tier.
- 2026-12-01: Tier 1.5a Seance spec: Kiro was throttled 3 times before writing, so the reviewer wrote `.kiro/specs/seance-app/` (56 EARS requirements, design with 9 correctness properties and 8 e2e scenarios, 18 tasks); disclosed in the README.
- 2026-12-01: Tier 1.4 predictor:
  - Kiro implemented all 13 core-predictor tasks (ticked): types, NullPhraseProvider, NgramModel (interpolated Kneser-Ney back-off), WordModel (trie with personal boost), PersonalCache, MixturePredictor (1500 ms phrase timeout, privacy mode skips the network, control candidates, normalization), unit and property tests.
  - The fix run was throttled 3 times, so the reviewer made the minimal test-only fixes (fast-check 4 API, unused imports, async fakes); disclosed in the README. 211 tests pass; check green.
  - Lesson: a resumed headless session can drift off-scope (it wrote an unrequested seance-mvp spec and edited Plan.md). Both were discarded; the stray spec is kept in research/kiro-sessions/discarded/. The runner now flags busy sessions and non-throttle failures.
- 2026-12-01: Tier 1.3 signal:
  - Kiro implemented all 11 core-signal tasks (ticked): SignalProcessor (hold, refractory, long-hold UNDO), Calibration, KeyboardAdapter (always-available fallback), BlinkAdapter (MediaPipe 1.2.3, lazy dynamic import, type-only static import).
  - Two Kiro review passes fixed a missing dependency, an async interface mismatch, DOM-only test globals, a wrong test expectation, and lint findings. 133 tests pass; check green.
- 2026-12-01: Tier 1.2 chooser:
  - Kiro implemented all 10 core-chooser tasks (ticked in tasks.md): partition, transition state machine, TimerDriver, and unit and property tests.
  - Property P-CHO-5 caught an empty-group bug.
  - Kiro's fix run failed on the monthly usage limit, so the reviewer applied the specified fix plus regression tests (disclosed in the README). 82 tests pass.
- 2026-12-01: Tier 1.1: Kiro wrote the 3 core specs (`core-signal`, `core-chooser`, `core-predictor`).
- 2026-12-01: Tier 0.4:
  - Kiro wrote the Worker (`/api/health`, assets delegation, security headers), wrangler.jsonc and the tests.
  - Kiro was then throttled 3 times, so the reviewer finished per Rule 5: dedupe test, drop the unused tsconfig, Wrangler 4.169, 5 lint fixes. Disclosed in the README.
  - Deployed; secret set. 14 tests pass.
- 2026-12-01: Tier 0.3 done by Kiro CLI in 3 rounds:
  - Initial files, then 2 fix rounds after the reviewer verified the formats against the docs and the Kiro source: the v1 hook schema, steering fileMatchPattern, the MCP url, regex matchers.
  - The hook runtime was not observable in headless CLI; it must be verified in the IDE.
- 2026-12-01: Tier 0.2 done by Kiro CLI in 5 rounds:
  - Initial skeleton, then 4 fix rounds: version upgrades, react-hooks flat config, tsconfig split, ESLint languageOptions merge. One throttle was auto-retried successfully.
  - The reviewer did only non-code housekeeping: a clean npm reinstall, deleting the obsolete `vitest.workspace.ts`, adding `*.tsbuildinfo` to `.gitignore`, running `npm run format`.
- 2026-12-01: Tier 0.1 done by Kiro CLI (LICENSE, .gitignore, .gitattributes, .editorconfig, README). Reviewed, committed, public repo created and pushed.
- 2026-12-01: Switched to a free stack (Groq + Cloudflare); team recorded.
- 2026-12-01: Plan.md created; Kiro IDE installed; Kiro CLI updated to 3.8.0.
