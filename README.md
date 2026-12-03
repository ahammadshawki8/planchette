# Planchette

**Where Every Blink Becomes a Conversation.**

![Planchette](assets/brand/poster.png)

Spirit boards were for hearing the dead. We built one for the living.

Planchette is an open-source skeleton for interfaces controlled by a single signal: a blink, a
keypress, or one physical switch. Instead of stepping through every letter, a prediction engine
moves the planchette toward what the user most likely means. One blink can choose a letter, a
word, or a whole sentence.

Two applications are built from the skeleton: Seance, a communication board for people with ALS,
locked-in syndrome, or anyone temporarily voiceless, and Possession, a Kiro Crew app that lets a
developer drive the Kiro agent by blinking.

## Status

Built for the Kiroween 2026 hackathon, Skeleton Crew category.

Try Seance live: https://planchette.planchette-seance.workers.dev (Chrome or Edge on a computer
for the blink camera and the Arduino switch).

## Repository layout

```
/.kiro/                   specs, steering, hooks, agents, settings
/packages/planchette-core shared TypeScript library used by every app
/apps/seance              web communication board (React, Cloudflare)
/apps/possession          Kiro Crew app: blink-driven Kiro agent control
/benchmark                simulated-user harness, datasets, results
```

## Hardware switch (Arduino)

Seance accepts a physical switch through any Arduino-compatible board, connected over USB with
Web Serial (Chrome or Edge on a computer; no drivers, nothing to install).

1. Wire a push button, foot pedal or accessibility switch between pin 2 and GND. In sensor mode an
   analog sensor on A0 works instead: a muscle (EMG) sensor, a sip-and-puff pressure sensor or a
   flex sensor, with an on and an off level to stop flicker.
2. Upload `hardware/arduino/planchette-switch/planchette-switch.ino` with the Arduino IDE.
3. In Seance open Settings, Hardware switch, Connect Arduino, and pick the board.

The board sends `D` when the switch closes and `U` when it opens. Each press acts as the switch
key, so the hardware switch drives setup, the tour and the board exactly like a keypress. Standard
USB or Bluetooth accessibility switches that send a key press work with no board at all.

## Tooling disclosure

Claude (Anthropic) was used for planning, writing Kiro prompts, reviewing diffs, and running
verification. Kiro wrote the product code. Exceptions, when the Kiro service was throttled three
times in a row and Claude finished the task with minimal changes:

- Tier 0.4 (Cloudflare Worker setup):
  - Kiro wrote the Worker, its config and its tests.
  - Claude removed a duplicate test file and an unused tsconfig, upgraded Wrangler to v4.
  - Claude fixed five lint findings: typed `res.json`, non-async fakes, and an ESLint rule that ignores
    underscore-prefixed arguments.

- Tier 1.2 chooser fix (Kiro account hit its monthly usage limit):
  - Kiro implemented the whole chooser spec and its property tests. One property test found an
    empty-group bug in `partition()`.
  - Claude applied the fix specified in the review prompt: seed one candidate per group before the
    greedy pass. Claude also added the regression tests, fixed two test typing issues and removed an
    unused variable.

- Tier 1.4 predictor test fixes (the Kiro fix run was throttled three times):
  - Kiro implemented the whole predictor spec: n-gram, word, personal cache and mixture models, with
    unit and property tests.
  - Claude ported one property-test generator to the fast-check 4 API (`fc.stringOf` to
    `fc.string({ unit })`), removed unused test imports, and made two test fakes return promises
    instead of being `async` without `await`. No product code was changed.

- Tier 1.5 Seance spec (the Kiro spec run was throttled three times before writing anything):
  - Claude wrote `.kiro/specs/seance-app/` (requirements, design, tasks) from the plan, the brand
    poster and the core engine APIs. Kiro implements the tasks.

- Tier 1.5b Seance engine review fixes (workflow from here on: Kiro builds each task, Claude fixes
  what the review finds):
  - Kiro wrote the Seance tokens, brand mark, header, settings, candidate preparation, compose
    rules, board geometry, seed corpus, speaker, store and engine, with their tests.
  - Claude fixed the review failures: calls to the core predictor and signal APIs, two bugs in
    `prepareCandidates` (dropped control scores, multi-character labels, the second found by a
    property test), the speak-confirmation timeout, the switch-key guard, live-region
    announcements, holding predictions during a confirmation, and typing in tests. Claude also
    replaced two placeholder property tests (P-SEA-7, P-SEA-8) with real ones.

- Tier 1.5c Seance UI review fixes:
  - Kiro wrote the board, letter arcs, rails, planchette, ornament, compose bar, spoken banner,
    history, live region, setup panel, settings drawer, quick-phrase editor, tour overlay and the
    app assembly.
  - Claude fixed the review failures: the board box collapsing to zero height (letters piled in
    one row), crossing letter arcs (a geometry error in the Claude-written spec), the planchette
    not reaching its first target and covering the letter it points at, the setup switch test
    and camera calibration (wired to the real core `Calibration` and adapters), restarting the
    input adapter when the input type or switch key changes, camera-failure fallback to the
    keyboard, the spoken banner timer, and the app smoke test.

- Tier 1.5d Seance tour and component tests:
  - Kiro wrote the scripted adapter, the tour driver and overlay, and the component tests for the
    board, compose bar, setup panel and settings.
  - Claude fixed the review failures: the tour driver stalling or looping (it now derives the next
    target from the text and board, and selects through the real chooser), a dwell timer that kept
    its old schedule after a selection and could run two tick chains at once (found while tracing
    the tour; a regression test was added), the tour dwell not reaching the chooser, the tour
    overlay intro, and test stubs, timers and typings.

- Tier 3 Possession review fixes:
  - Kiro wrote the possession-crew-app spec, the ACP client and session manager, the spec task
    parser, the HTTP API, the single-switch UI, the Crew manifest and the Familiar agent.
  - Claude fixed the review failures: tsconfig paths that stopped the tests from loading, an
    injectable process for ACP tests with its own line framing, the open-task endpoint (it returned
    nothing), project discovery, a sibling-folder bypass in the project path guard, prompts that
    held the HTTP request for a whole agent turn, `session/cancel` sent as a request instead of a
    notification, the server never starting on Windows, the UI board's core API calls, and a
    detached `fetch` that failed in browsers. Verified live against `kiro-cli acp`.

- Tier 2 partner context review fixes:
  - Kiro wrote the partner-context spec, the Worker phrase and transcription routes, the fetch
    phrase provider, the Listen toggle, the partner question line and their tests.
  - Claude fixed the review failures: the Worker cache keyed on a string instead of a URL, the
    reasoning model's token budget, the Whisper upload name, a Listen button that created a
    recognizer and asked for the microphone on every render and uploaded audio in a format the
    Worker rejects, a detached `fetch`, timeout tests that never exercised the abort, a shared rate
    limit across tests, and test typings.

- Tier 3b Possession polish review fixes:
  - Kiro wrote the brand header, scan highlight, progress cards, permission board, spell mode and
    the Familiar import and summary.
  - Claude moved the Familiar logic into a tested module (its tests had re-implemented the logic
    instead of calling it) with a kinder summary, wired the new UI tests into the root test run,
    and fixed test fakes that read the request body from the wrong place.

- Tier 3c Possession input toggle (Kiro hit its usage limit while writing the tests):
  - Kiro wrote the keyboard or camera-blink toggle, the spec headings and the favicon.
  - Claude routed adapter errors through the board so the camera fallback actually fires (the
    board's own error handler was replacing the app's), made the camera adapter injectable, and
    finished the tests.
- Tier 4 benchmark:
  - Kiro wrote the benchmark spec, the original test sentences and partner pairs, the COMM2
    loader and fetch script, the row-column and frequency baselines, and the output scaffolding.
  - Claude rewrote the simulation core after review: the simulated user (it never completed a
    sentence), the metrics (they divided by the length of a label string), the runner (the partner
    question never reached the predictor), real LLM phrases through a disk cache, the results
    writers and the tests.

- Tier 4b board system and Voodoo:
  - Kiro wrote the boards spec, the board registry and custom board rendering, the `board-smith`
    custom agent, the Voodoo one-page spec and the `planchette` power. The `board-smith` agent then
    generated the Voodoo board and its tests from `.kiro/boards/voodoo.md`.
  - Claude fixed hooks called conditionally in the board component, custom slots registered under
    the wrong key (the planchette could not find them), a registry type error and test typings, and
    gave the character model the sentence context (it only ever saw the current word).
- Speed research: Claude generated `benchmark/data/generated-corpus.txt` (original AAC-style
  messages written by an LLM, in the spirit of Vertanen and Kristensson's crowdsourced AAC corpus)
  and wrote the speed experiments in `benchmark/src/experiments.ts` and `experiment-abbrev.ts`.

- Accidental-press recovery (found by Claude's benchmark noise model): stepping down into a group
  saved no undo snapshot, so a long-hold UNDO after an accidental press jumped back to the previous
  letter's choices and also deleted a correct letter. Claude fixed the core chooser (UNDO now steps
  back up one level) and the Seance engine (only undoing a choice removes text), with property
  tests. At 2% false and missed presses the simulated speed went from 0.92 to 3.17 wpm.
- Tier 2b personal data (Kiro: persistent personal adaptation, export, import and delete of
  personal data, with tests): Claude made the engine and predictor share one personal cache (spoken
  lines only improved predictions after a reload), replaced type-cast access with engine methods
  so "Delete my data" and import really reset and restore it, and fixed test generators and fakes.

- Kiro Crew integration (Claude): matched Crew's proxy signature (header name, timestamp in
  seconds, raw request target, secret variable), read request bodies once, exported the page as a
  default React component, fixed the `ui.entry` path, defaulted project roots to the usual folders,
  and added `npm run pack:crew` for a clean install.
- Familiar end to end (Claude, found by running it inside Crew): Seance stamped spoken history with
  the page's monotonic clock, so every import looked decades old and the summary was always empty.
  History now uses the wall clock; the summary keeps the spoken casing and says "last 24 hours".
- Corpus and speed (Claude): regenerated the AAC corpus to 5,535 lines and memoized the n-gram
  training (same model, about 3x faster) so the predictor still builds in under 200 ms.

- UI redesign and natural voice (Claude, at the owner's request; UI work is not given to Kiro):
  one design system for Seance and Possession (plum dark, bone letterforms, one ember accent for
  the group that can be picked now, Atkinson Hyperlegible Next), a symmetrical three-column board
  with fixed slots so nothing moves while scanning, a setup dialog, grouped settings, and an
  Orpheus AI voice through the Worker's `/api/speak` that falls back to the most natural device
  voice when offline, in privacy mode, or when the AI voice is unavailable.
- Second UI pass (Claude, from the owner's review): black and ember palette, rounded planchette
  logo, a ghost guide that gives one context tip at a time in both apps, a live camera preview with
  a blink meter during blink input and calibration, purposeful motion (letters appearing in
  sequence, the planchette's trail, a ripple on each choice, letters written in as they are
  chosen), all off in calm mode and for reduced motion.

- Natural voice without any service (Claude): Kokoro-82M (Apache-2.0) runs in the browser in a
  background worker through `kokoro-js`. Spoken lines try the Orpheus AI voice first, then this
  on-device voice (also in privacy mode, since the text never leaves the device), then the device
  voice. The model (about 90 MB) downloads once in the background and is cached.

## License

MIT - see LICENSE.
