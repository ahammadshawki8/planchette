# Planchette

**Where Every Blink Becomes a Conversation.**

![Planchette](assets/brand/poster.png)

Spirit boards were for hearing the dead. We built one for the living.

Planchette is an open-source skeleton for interfaces controlled by a single signal: one blink, one
key, or one physical switch. A classic scanning keyboard steps through every letter and waits for
the person to press at the right moment. Planchette instead lets a prediction engine move the
planchette toward what the person most likely means, so one press can choose a letter, a whole
word, or a whole sentence.

Two applications are built on the same skeleton:

| App            | For whom                                                                                 | What it does                                                                                                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Seance**     | People with ALS/MND, locked-in syndrome, high spinal injury, or anyone briefly voiceless | A web communication board. It hears the question a partner asks, ranks likely answers, and speaks the reply in a natural voice.                                                |
| **Possession** | Developers who have lost motor function                                                  | A Kiro Crew app. It drives the Kiro agent by blink or switch: pick a spec task, answer the agent, approve or reject each action. Familiar, its cron agent, learns from Seance. |

**Watch the demo (under 3 minutes):** https://youtu.be/YTnhWODeVjg

**Try Seance now:** https://planchette.planchette-seance.workers.dev (Chrome or Edge on a computer
for the blink camera and the Arduino switch; any browser for the keyboard switch).

Built for Kiroween 2026, Skeleton Crew category, by Nourin Zaman (BRAC University) and Ahammad
Shawki (Bangladesh University of Engineering and Technology).

![A real conversation: the partner asks a question and one pick answers it](https://ahammadshawki8.github.io/panaroma/files/d20fa1c2-049b-49df-995e-38d83b48ffc7.gif)

**Try it in 60 seconds, no login:**

1. Open the live app in Chrome or Edge and choose **Keyboard** in setup. Space is your one switch.
2. Let Wisp, the little ghost, show you around.
3. Press **Listen**, ask "What do you need right now?", and hold Space for half a second when
   "I need a hug" lights up. Pick **GOODBYE** twice and it is spoken.
4. Open **Pain map** and build "My chest hurts, 7 out of 10, sharp" in a few holds.

---

## Contents

- [Why it matters](#why-it-matters)
- [See it working](#see-it-working)
- [Seance](#seance)
- [Possession and Familiar](#possession-and-familiar)
- [The skeleton: planchette-core](#the-skeleton-planchette-core)
- [How we used Kiro](#how-we-used-kiro)
- [Results](#results)
- [Hardware switch (Arduino)](#hardware-switch-arduino)
- [Run it yourself](#run-it-yourself)
- [Architecture](#architecture)
- [Privacy and safety](#privacy-and-safety)
- [Repository layout](#repository-layout)
- [Tooling disclosure](#tooling-disclosure)
- [License](#license)

---

## Why it matters

Hundreds of thousands of people worldwide live with ALS/MND, more are locked in after a stroke or
injury, and many lose their voice for days on a ventilator. When the last reliable movement is a blink,
the usual tools are slow: a row-column scanning board needs about two presses and six waits for
every letter. Eye-tracking hardware is fast but costly, and a lot to set up for a family at a
bedside.

Planchette runs in a browser on any laptop with a webcam. It needs one signal, it learns the
person's own phrases, and it listens to the person they are talking to, so the likely answer is
often one press away.

![The problem in four numbers](https://ahammadshawki8.github.io/panaroma/files/909e57e9-f7ce-4626-947e-519fcd50d58f.png)

---

## See it working

| Wisp's guided tour                                                                                                     | A real blink on a laptop camera                                                                                                        |
| ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| ![Wisp guides a first visit](https://ahammadshawki8.github.io/panaroma/files/7e90e904-8382-48ee-8df4-b9f59100a1e4.gif) | ![Blinks pick letters and phrases](https://ahammadshawki8.github.io/panaroma/files/63a3dceb-6bdc-4085-9c6b-61d33b5ccf3c.gif)           |
| **The Pain map**                                                                                                       | **Possession: Kiro driven by one switch**                                                                                              |
| ![Chest, 7, sharp](https://ahammadshawki8.github.io/panaroma/files/3f094625-8e1d-4cdc-966b-e0858b9a2379.gif)           | ![A spec task picked, approved and finished](https://ahammadshawki8.github.io/panaroma/files/07718439-f0ff-4f18-8a6d-54513b5d2255.gif) |

![The real Arduino switch with an IR sensor, and the board reading its signal](https://ahammadshawki8.github.io/panaroma/files/b5a7b9aa-2d37-4868-b460-918fe44f73d6.jpg)

---

## Seance

A communication board shaped like a spirit board. Letters sit on two arcs, YES and NO in the upper
corners, SPACE, GOODBYE and BACK along the bottom.

**How it is used**

1. The board highlights one group of choices at a time.
2. The person holds their signal for about half a second when their choice is lit. The group
   narrows until one item is chosen.
3. Choosing GOODBYE twice speaks the message aloud.
4. A long hold (about one second) is UNDO, at any moment.

**What makes it fast**

- **Prediction-ordered scanning.** The core chooser groups candidates by probability, so likely
  letters, words and sentences are reached in fewer steps than in alphabetical order.
- **Three kinds of candidates on one board:** letters (character n-gram model), word completions
  (word model) and whole sentences (an AI phrase model, through the Worker).
- **Partner context.** Press Listen and the partner's question is transcribed; the next sentence
  suggestions answer that question.
- **Personal adaptation.** Every spoken line updates a personal cache, so the person's own phrases
  rise over time. Saved phrases are always one press away.
- **Adaptive speed.** The dwell time adapts between 0.8 and 2.4 seconds per group as the person
  uses it.

**Input methods** (all single signal)

- Keyboard or any USB or Bluetooth switch that sends a key press (Space by default).
- Camera blink: MediaPipe face landmarks on the device, with a short calibration and a live camera
  preview with a blink meter.
- An Arduino switch: a button, a foot pedal, or a touchless IR proximity sensor (see
  [Hardware switch](#hardware-switch-arduino)).

**Voice**

Spoken lines try an AI voice (Orpheus, through the Worker) first, then Kokoro-82M, an open-source
natural voice that runs inside the browser in a background worker, then the best voice the device
has. The Kokoro model (about 90 MB) downloads once in the background and is cached; it works
offline and in privacy mode because the text never leaves the device.

**Wisp, the guide**

A small ghost in a violet witch hat greets new visitors and gives a game-style guided tour: a
spotlight moves from section to section while Wisp explains each one, with a practice step on the
live board. Wisp hums softly as it talks, then settles in a corner and offers one context tip at a
time. The last step can run a self-playing demo.

**Boards**

- Spirit board: the full letter board.
- Pain map (`/?board=voodoo`): a body map with a 0 to 10 scale and pain types that composes a
  sentence such as "My chest hurts, 7 out of 10, sharp." It was generated by the `board-smith`
  Kiro agent from a one-page spec.

**Comfort and settings**

- Calm mode: soft slate and sage instead of black and ember, no motion, no ornament.
- A quiet, generated ambient score (eerie by default, warm in calm mode) that ducks under speech.
  Background sound and Wisp's humming each have an off switch.
- Quick phrases editor, export, import and delete of all personal data.

---

## Possession and Familiar

Possession lets a developer who can only blink keep working with Kiro.

- The backend spawns `kiro-cli acp` and speaks the Agent Client Protocol (JSON-RPC over stdio).
- The single-switch board lists the open tasks from the project's Kiro specs
  (`.kiro/specs/*/tasks.md`). Choosing one starts a real Kiro agent session on that task.
- The agent's progress streams into an activity feed. When the agent asks for permission to run a
  tool, the board shows the request with large YES and NO choices. Nothing is ever approved
  automatically.
- Spell mode lets the developer type a free-text answer to the agent with the same board.
- Inside Kiro Crew, requests arrive through the Crew gateway with a signed proxy header; the
  backend verifies the HMAC signature and only opens project folders under the allowed roots.

**Familiar** is the app's Kiro Crew agent, with a skill and two crons declared in `app.json`:

- 3 AM: rebuild personal phrase priors from the communication history imported from Seance.
- 8 AM: write a short, kind morning summary for a caregiver (what was said, how often, nothing
  clinical).

Possession runs on the developer's own machine next to Kiro, so it is not hosted. See
[Run it yourself](#run-it-yourself).

---

## The skeleton: planchette-core

`packages/planchette-core` is the shared TypeScript library. Both apps and the benchmark use it,
and it never imports from them.

| Module      | What it does                                                                                                                                                                        |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `signal`    | Signal adapters (keyboard, MediaPipe blink), a processor that turns raw samples into SELECT and UNDO intents with hold, long-hold and refractory timing, and blink calibration.     |
| `chooser`   | A pure state machine for probability-ordered group scanning: `partition()` builds balanced groups by probability, `transition()` steps through them, a timer driver runs the dwell. |
| `predictor` | A character n-gram model (Kneser-Ney), a word trie model, a decaying personal cache and a mixture predictor that blends them with phrase providers.                                 |

Every invariant of the chooser, processor and predictor is covered by property-based tests
(fast-check), alongside the unit tests.

---

## How we used Kiro

Kiro is how this project was specified, steered and checked. Everything below is in the repository
under `/.kiro` (or `/powers`) and can be opened in Kiro directly.

![How we used Kiro](https://ahammadshawki8.github.io/panaroma/files/90556455-c5ea-4578-886a-7e04dd4e15e6.png)

### Specs (`.kiro/specs`, 8 specs)

Each feature started as a Kiro spec with `requirements.md` (EARS requirements), `design.md` and
`tasks.md`: 224 numbered requirements and 172 tasks in all.

| Spec                  | Covers                                                                     |
| --------------------- | -------------------------------------------------------------------------- |
| `core-signal`         | Signal adapters, intent processor, blink calibration                       |
| `core-chooser`        | Probability-ordered partition, transitions, timer driver                   |
| `core-predictor`      | N-gram, word, personal cache and mixture models                            |
| `seance-app`          | The board, compose rules, speech, settings, setup, tour                    |
| `partner-context`     | Listen, transcription, partner-aware phrase suggestions, the Worker routes |
| `possession-crew-app` | The ACP bridge, task parser, HTTP API, single-switch UI, Crew manifest     |
| `boards`              | The board registry and custom boards                                       |
| `benchmark`           | The simulated-user harness, baselines, metrics and reports                 |

The specs drove the build: Kiro CLI ran the tasks headless, one spec tier at a time (32 task
prompts, with a retry wrapper for throttling), and requirement IDs such as `REQ-2.4` are cited in
the code and tests they produced. Possession then closes the loop: it
reads these same `tasks.md` files and lets a blinking developer hand a task to the Kiro agent.

### Steering (`.kiro/steering`, 7 documents)

| File                          | What it keeps consistent                                                   |
| ----------------------------- | -------------------------------------------------------------------------- |
| `product.md`                  | The two apps, the users, the single-signal principle, safety rules         |
| `tech.md`                     | Versions, the Groq-through-Worker rule, free tiers only, offline fallbacks |
| `structure.md`                | Workspace layout and the one-way dependency rule                           |
| `testing.md`                  | Unit plus property tests for every invariant                               |
| `accessibility-and-safety.md` | WCAG targets, no auto-approve, undo always available, no flashing          |
| `design-language.md`          | Tokens, typography, motion and banned patterns (scoped to UI files only)   |
| `writing-style.md`            | Plain language and the text rules for patient-facing copy                  |

### Hooks (`.kiro/hooks`, 4 hooks)

| Hook                  | Trigger               | Action                                                                               |
| --------------------- | --------------------- | ------------------------------------------------------------------------------------ |
| `core-property-tests` | Save in core `src/`   | Runs the core test suite, so a broken invariant shows up at save time                |
| `text-rules`          | Save of any text file | Runs `check:text` (no em or en dashes, no emoji in tracked files)                    |
| `new-board-wiring`    | New file in `boards/` | Agent hook: registers the board, writes its tests, runs them                         |
| `pre-commit-review`   | Manual                | Agent hook: full check, then a review of the staged diff for secrets and rule breaks |

### Custom agent (`.kiro/agents/board-smith.json`)

`board-smith` turns a one-page board description (`.kiro/boards/*.md`) into a working board: the
`BoardDefinition`, its registration, tests and a contrast and safety check. Its permissions only
allow writes to the boards folder, its tests and the strings file. The Pain map board was generated
this way from `.kiro/boards/voodoo.md`.

### Kiro power (`powers/planchette`)

The `planchette` power packages the skeleton for other builders: a `build-board` skill, steering
for single-switch boards and instructions, so anyone can add a new single-signal board to their own
project with Kiro.

### MCP servers (`.kiro/settings/mcp.json`)

Configured for every Kiro session in this workspace:

- Context7: current library documentation (React 19, Vite 8, MediaPipe, fast-check 4).
- Playwright: drives the real UI in a browser.
- Cloudflare docs: Workers, static assets, limits and Wrangler.

### Kiro CLI and the Agent Client Protocol

Possession is built on `kiro-cli acp`: it starts sessions, sends prompts, streams updates, answers
permission requests and cancels turns over JSON-RPC. It was verified live against the real Kiro
agent.

### Kiro Crew

Possession is packaged as a Kiro Crew app (`apps/possession/app.json`): a UI page, a Node backend
behind the Crew gateway, the Familiar agent, the caregiver-summary skill and two crons. It installs
with `kirocrew app install` and runs inside the Crew dashboard.

---

## Results

![Benchmark results](https://ahammadshawki8.github.io/panaroma/files/a8e548d7-354d-4ebd-9836-135e8f697193.png)

A simulated single-switch user types real everyday messages: 100 sentences from Keith Vertanen's
COMM2 AAC corpus (ASSETS 2013). Full method and tables: `benchmark/results/results.md`.

| Condition                                                                | Words per minute           |
| ------------------------------------------------------------------------ | -------------------------- |
| Row-column scanning (alphabetical)                                       | 1.50                       |
| Linear scanning (frequency order)                                        | 0.86                       |
| Planchette: letters only                                                 | 3.95                       |
| Planchette: letters and word cards                                       | **4.10** (2.7x row-column) |
| Planchette: AI phrases + partner question (30 question and answer pairs) | **6.16**                   |

With 2% accidental and missed presses, Planchette still reaches 3.34 words per minute and every
message comes out exactly right, because UNDO recovers each mistake. The AI answers are cached in
the repository, so the run is reproducible.

Test suite: 510 unit and property tests (Vitest, with 56 fast-check property checks) and 7 browser
tests (Playwright with an axe accessibility check), all run by `npm run check` and `npm run e2e`.

---

## Hardware switch (Arduino)

Seance accepts a physical switch through any Arduino-compatible board over USB, using Web Serial
(Chrome or Edge on a computer; no drivers, nothing to install).

**Wiring**

```
BUTTON     one leg -> pin 2, other leg -> GND        (internal pull-up, no resistor)
IR SENSOR  VCC -> 5V, GND -> GND, OUT -> pin 3       (touchless: a hand or cheek close to it)
LED        pin 13 -> 220-330 ohm resistor -> LED -> GND   (optional, shows each press)
```

The button and the IR sensor can both be wired; either one presses the switch. A sensor mode reads
an analog sensor on A0 instead (a muscle sensor, a sip-and-puff pressure sensor or a flex sensor),
with separate on and off levels so it never flickers.

**Use**

1. Upload `hardware/arduino/planchette-switch/planchette-switch.ino` with the Arduino IDE or
   `arduino-cli`.
2. In Seance, choose **Arduino switch** in setup (or Settings, Hardware switch) and pick the board.
3. Hold the switch about half a second when your choice lights up.

The board sends `D` when the switch closes and `U` when it opens. Each press acts as the switch
key, so the Arduino drives setup, the tour and the board exactly like a key press. Tested on an
Arduino Uno with a push button and an IR proximity module.

---

## Run it yourself

Requirements: Node 22 or newer (`.nvmrc` pins 24), npm. On Linux x64, install with
`ONNXRUNTIME_NODE_INSTALL_CUDA=skip npm install` (a dependency of the on-device voice otherwise
tries to download a GPU build it does not need).

```bash
npm install
npm run check        # text rules, format, types, lint, all tests, build
npm run e2e          # browser tests for Seance
```

**Seance**

```bash
npm run dev -w @planchette/seance          # http://localhost:5173
```

AI sentence suggestions, transcription and the AI voice go through the Cloudflare Worker. To run it
locally, put a free Groq key in `apps/seance/.dev.vars` (gitignored) as `GROQ_API_KEY=...`, then:

```bash
npm run dev:worker -w @planchette/seance     # http://localhost:8787; Vite proxies /api to it
```

Without the Worker, Seance still works fully: local letter and word prediction, the on-device voice
and every input method.

Deploy: `npm run deploy -w @planchette/seance` (Cloudflare free plan; set the key with
`npx wrangler secret put GROQ_API_KEY`).

**Possession**

Standalone, for development:

```bash
npm run build -w @planchette/possession
POSSESSION_ROOTS="/path/to/projects" npm run dev -w @planchette/possession   # http://localhost:4600
npm run dev:ui -w @planchette/possession                                     # UI dev server, 4601
```

`npm run dev` sets `POSSESSION_DEV=1` (no Crew signature check). On Windows, separate roots with
`;`.

In Kiro Crew:

```bash
npm run pack:crew -w @planchette/possession        # writes apps/possession/crew-dist
kirocrew app install apps/possession/crew-dist
kirocrew app enable possession
```

It needs `kiro-cli` on the PATH (or `KIRO_CLI_PATH`). More options: `apps/possession/README.md`.

**Benchmark**

```bash
npm run fetch-data -w @planchette/benchmark   # downloads COMM2 locally (not redistributed)
npm run bench -w @planchette/benchmark
```

---

## Architecture

![Architecture](https://ahammadshawki8.github.io/panaroma/files/40602fb8-528c-48a2-8be5-fa5e5180c4db.png)

```
                 one signal: key, USB switch, blink (MediaPipe), Arduino (Web Serial)
                                          |
                                          v
 planchette-core   signal adapters -> processor (SELECT / UNDO) -> chooser (probability groups)
                                                                       ^
                   predictor: n-gram + word trie + personal cache + phrase providers
                                          |
          +-------------------------------+-------------------------------+
          v                                                               v
 Seance (React 19, Vite)                                   Possession (React UI + Node backend)
  board, setup, tour, settings                              task board, permission board, spell mode
  speech: Orpheus -> Kokoro (worker) -> device voice        ACP bridge -> kiro-cli acp (JSON-RPC)
          |                                                 Kiro Crew: gateway, Familiar agent, crons
          v
 Cloudflare Worker (free plan): /api/phrases, /api/transcribe, /api/speak -> Groq
```

- Hosting: Cloudflare Workers with static assets, free plan, no credit card.
- AI: Groq free tier, only through the Worker; the key is a Worker secret, never in the browser.
- Models: `openai/gpt-oss-20b` (sentences), `whisper-large-v3-turbo` (partner speech),
  `canopylabs/orpheus-v1-english` (AI voice), Kokoro-82M (on-device voice).

---

## Privacy and safety

- Privacy mode: nothing the person writes leaves the device. AI suggestions and the AI voice turn
  off; local prediction and the on-device voice keep working.
- Camera frames are processed on the device and never uploaded.
- Personal data lives in the browser and can be exported, imported or deleted from Settings.
- Nothing is spoken without a confirmation (GOODBYE twice). UNDO is always one long hold away.
- In Possession, every agent action needs a deliberate YES on the board.
- No flashing or flicker anywhere; calm mode and reduced-motion turn all motion off.
- Planchette is a communication aid, not a medical device.

---

## Repository layout

```
/.kiro/                     specs, steering, hooks, the board-smith agent, MCP settings
/packages/planchette-core/  the shared skeleton: signal, chooser, predictor
/apps/seance/               web communication board (React) and its Cloudflare Worker
/apps/possession/           Kiro Crew app: UI, Node backend, Familiar agent and skill
/benchmark/                 simulated-user harness, baselines, data and results
/hardware/arduino/          firmware for the one-button Arduino switch
/powers/planchette/         the Kiro power for building single-signal boards
/scripts/                   repository checks
/assets/brand/              the poster
```

---

## Tooling disclosure

Kiro was used throughout, as described above. Some of the code was written with a different AI
coding assistant rather than Kiro, mostly where Kiro runs were throttled or out of quota, and at
review:

- fixes found in review across the core, Seance, Possession and the Worker, and the Kiro Crew
  integration of Possession;
- the benchmark's simulation core, metrics and speed experiments, and the generated training
  corpus;
- the visual redesign of both apps, Wisp's guided tour, the ambient sound and Wisp's voice;
- the natural voice chain (the AI voice route and the on-device Kokoro voice);
- the Arduino switch (firmware and the Web Serial connection) and the final cleanup.

The same assistant helped with planning and review throughout. Third-party data: COMM2 (fetched
locally, not redistributed). Third-party models: MediaPipe Face Landmarker, Groq-hosted models,
Kokoro-82M (Apache-2.0).

---

## License

MIT. See [LICENSE](LICENSE).
