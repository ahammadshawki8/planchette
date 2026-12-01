# seance-app: Design

Requirement references are to seance-app/requirements.md.

---

## Overview

Seance is a React 19 app in `apps/seance`, served by the existing Cloudflare Worker. It adds no
heavy runtime libraries: a small external store, CSS Modules, Lucide icons and two self-hosted
fonts. All timing logic lives in a plain TypeScript `SeanceEngine` class outside React. React
subscribes to slices of engine state with `useSyncExternalStore`, so 60 Hz signal samples never
cause renders (REQ-11.1).

```
 SignalAdapter (Keyboard | Blink | Scripted)
        | 60 Hz SignalSample
        v
 SignalProcessor (core) --- IntentEvent (SELECT | UNDO) --->  SeanceEngine
                                                               |  transition() (core chooser)
 TimerDriver (core) ------- DWELL_TICK ----------------------> |  compose buffer + undo stack
                                                               |  MixturePredictor (core)
                                                               |  Speaker (Web Speech API)
                                                               v
                                                    EngineStore (snapshot + listeners)
                                                               |
                                                   useEngine(selector) in React
```

New runtime dependencies (in `apps/seance/package.json`): `lucide-react`, `@fontsource/outfit`.
New dev dependencies: `@playwright/test`, `@axe-core/playwright`.

---

## Module layout

```
apps/seance/
  index.html                    title "Planchette", favicon, theme-color #08060a
  public/favicon.svg            the logo mark (REQ-8.2)
  playwright.config.ts
  e2e/                          Playwright specs (*.e2e.ts)
  src/
    main.tsx                    mounts <App/>, imports index.css and fonts
    index.css                   design tokens from design-language.md, calm overrides, base
    i18n/en.ts                  string table (REQ-11.4)
    i18n/t.ts                   t(key) helper, typed keys
    data/seedCorpus.ts          English seed corpus (original text, about 300 short lines)
    data/defaults.ts            default settings and quick phrases
    engine/types.ts             EngineState, Settings, ComposeState, SpeakState
    engine/candidates.ts        prepareCandidates() (pure)
    engine/compose.ts           applyCandidate(), undo stack (pure)
    engine/settings.ts          validateSettings(), load/save (localStorage)
    engine/Speaker.ts           Web Speech API wrapper with visual fallback
    engine/ScriptedAdapter.ts   SignalAdapter that replays a tour script
    engine/tourScript.ts        the 30-second tour steps
    engine/SeanceEngine.ts      the orchestrator
    engine/store.ts             EngineStore + useEngine(selector)
    board/layout.ts             slotFor(), arcPosition(), targetSlot() (pure)
    board/Board.tsx             board container, slots, planchette
    board/Planchette.tsx
    board/LetterArc.tsx
    board/Rails.tsx             word rail, phrase rail, quick-phrase row
    board/Ornament.tsx          ghost + cobweb, aria-hidden
    brand/LogoMark.tsx          inline SVG mark (REQ-8.1)
    brand/Header.tsx            mark, wordmark, tagline, Tour and Settings buttons
    compose/ComposeBar.tsx
    compose/SpokenBanner.tsx    large visual speech
    compose/History.tsx
    setup/SetupPanel.tsx        first-run flow (REQ-2.x)
    settings/SettingsDrawer.tsx
    settings/QuickPhraseEditor.tsx
    tour/TourOverlay.tsx        captions and End tour
    App.tsx
  tests/                        Vitest + Testing Library (jsdom) for src/
```

---

## Types

```ts
// engine/types.ts
import type { Candidate, ChooserState } from '@planchette/core';

export type InputType = 'keyboard' | 'blink';

export interface Settings {
  version: 1;
  dwellMs: number; // 800..2400, step 100, default 1200
  inputType: InputType; // default 'keyboard'
  switchKey: string; // KeyboardEvent.key, default ' '
  voiceURI: string | null; // null = browser default English voice
  speechRate: number; // 0.8..1.2, default 1.0
  calmMode: boolean; // default false
  privacyMode: boolean; // default true until the phrase API exists (Tier 2)
  quickPhrases: string[]; // 0..8 items, each 1..60 chars after trim
  setupDone: boolean; // default false
}

export interface ComposeState {
  text: string;
  /** Snapshots before each applied candidate, max 50 (REQ-9.3). */
  undo: string[];
}

export type SpeakStatus = 'idle' | 'confirming' | 'speaking';

export interface SpokenLine {
  text: string;
  atMs: number;
}

export interface EngineState {
  chooser: ChooserState;
  /** Prepared distribution currently on the board, by id. */
  candidates: ReadonlyMap<string, Candidate>;
  compose: ComposeState;
  speak: { status: SpeakStatus; banner: string | null };
  history: SpokenLine[]; // newest first, max 20
  settings: Settings;
  input: { active: InputType; notice: string | null };
  tour: { running: boolean; caption: string | null };
  firstSelectionDone: boolean;
  storageAvailable: boolean;
}
```

Candidate ids used by the app (in addition to the predictor's own ids):

| Id                      | Kind    | Label           | Slot                            |
| ----------------------- | ------- | --------------- | ------------------------------- |
| `char:a` .. `char:z`    | char    | `a` .. `z`      | letter on an arc                |
| `control:SPACE`         | control | SPACE           | SPACE glyph                     |
| `control:BACKSPACE`     | control | BACKSPACE       | BACK glyph                      |
| `control:SPEAK`         | control | SPEAK           | GOODBYE glyph                   |
| `board:yes`, `board:no` | phrase  | `Yes`, `No`     | YES, NO corners                 |
| `quick:0` .. `quick:7`  | phrase  | the phrase text | quick-phrase row                |
| `word:<w>`              | word    | the word        | word rail, slot 0..4 by score   |
| `phrase:<n>`            | phrase  | the phrase text | phrase rail, slot 0..2 by score |

---

## prepareCandidates (pure)

`prepareCandidates(raw: Candidate[], quickPhrases: string[]): Candidate[]` turns the predictor
output into the board distribution:

1. Drop char candidates whose label is not `a`..`z` or SPACE (removes NEWLINE and anything else).
2. Normalize char ids to `char:<letter>`. Merge the char SPACE candidate into `control:SPACE` by
   adding its score (the predictor emits both).
3. Keep the top 5 word candidates and top 3 phrase candidates by score (ties by id); drop the rest.
4. Ensure every letter `a`..`z` exists (score floor `1e-4`), plus `control:SPACE`,
   `control:BACKSPACE`, `control:SPEAK`, `board:yes`, `board:no` (floor 0.02 each), and
   `quick:<i>` for each quick phrase (floor 0.02 each). Floors raise a score, never lower it.
5. Replace any NaN, negative or infinite score with the floor for its kind.
6. Normalize to sum 1. Sort by id for determinism.

Output invariants are Correctness Properties P-SEA-1 and P-SEA-2.

---

## Compose rules (pure)

`applyCandidate(state: ComposeState, c: Candidate): ComposeState` pushes `state.text` onto `undo`
(capped at 50, oldest dropped), then:

| Candidate              | New text                                                                                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| char letter            | `text + letter`                                                                                                                                |
| `control:SPACE`        | `text + ' '` (no double space: if text ends with a space, unchanged)                                                                           |
| `control:BACKSPACE`    | `text.slice(0, -1)`                                                                                                                            |
| word                   | replace the trailing partial word (the run after the last space) with `word + ' '`                                                             |
| phrase, YES, NO, quick | replace the trailing partial word with `label + ' '`; if the remaining text is non-empty and does not end with a space, insert one space first |

`control:SPEAK` never reaches `applyCandidate`; the engine handles it (below).
`undoCompose(state)` pops the last snapshot (no-op when empty). `currentPrefix(text)` returns the
trailing partial word, lowercased. Letters are appended lowercase; the compose bar renders the
first letter of each sentence capitalized for display only, and the Speaker receives the display
form.

---

## SeanceEngine

```ts
export class SeanceEngine {
  constructor(deps: EngineDeps);
  readonly store: EngineStore;
  start(): void; // builds models, first prediction, starts TimerDriver and the adapter
  stop(): void;
  setSettings(patch: Partial<Settings>): void;
  selectSlot(id: string): void; // direct activation (REQ-1.7)
  startTour(): void;
  endTour(): void;
}

export interface EngineDeps {
  predictor: Predictor;
  speaker: Speaker;
  storage: SettingsStorage; // wraps localStorage, may be unavailable
  createAdapter: (type: InputType | 'scripted') => SignalAdapter;
  now: () => number; // injected clock for tests
  setTimeout: typeof globalThis.setTimeout;
  clearTimeout: typeof globalThis.clearTimeout;
}
```

Chooser config: `k = 2`, `dwellMs = settings.dwellMs`, `minDwellMs = 800`, `maxDwellMs = 2400`,
`dwellDecayMs = 50`, `missedCycleBoostMs = 200`, `controlFloorScore = 0.02`,
`reducedMotion` from the media query or calm mode. The initial `ChooserState` is built by
dispatching `RESET` with the first prepared distribution to a placeholder state
(`phase: 'scanning', groups: [], highlightedGroupIndex: 0, history: [], chosen: null`).

Event handling (`dispatch(event)` runs `transition`, stores the new state, then reacts):

- **IntentEvent SELECT** from the SignalProcessor: dispatch chooser `SELECT` with
  `confirmedIntentional: true`. Marks `firstSelectionDone`.
- **IntentEvent UNDO**: if `speak.status === 'confirming'`, cancel the confirmation (dispatch
  `CANDIDATES` with the current distribution) and stop. Otherwise dispatch chooser `UNDO`, then
  `undoCompose`, and discard any pending prediction (REQ-9.3).
- **TimerDriver DWELL_TICK**: dispatch it. If the chooser phase moved from `undo_window` to
  `scanning` and a pending prediction exists, dispatch `CANDIDATES` with it immediately
  (REQ-11.2). If the phase is `confirming`, count ticks; at 3 ticks cancel (REQ-3.3).
- **Output STATE_CHANGED with phase `confirming`** (SPEAK was selected): set
  `speak.status = 'confirming'`.
- **Output CHOSEN**:
  - candidate `control:SPEAK` (this only happens from `confirming`): if the composition is
    empty, show "Nothing to say yet"; otherwise call `speaker.speak(displayText)`, set the banner,
    push to history, clear the composition and its undo stack. Then request a prediction.
  - any other candidate: `applyCandidate`, announce it in the live region, request a prediction.
- **Prediction**: `predictor.predict({ prefix, sentenceSoFar, partnerUtterance: '', hourOfDay,
privacy: settings.privacyMode })` then `prepareCandidates`. A stale result (an older request
  id) is ignored. If the chooser is in `undo_window`, store it as pending; otherwise dispatch
  `CANDIDATES` now.
- **selectSlot(id)** (pointer or focused-Enter): if the id is `control:SPEAK` and status is idle,
  enter the same confirmation step (render a confirm prompt on GOODBYE); a second activation of
  GOODBYE speaks. Any other id is handled like a CHOSEN output for that candidate (applyCandidate,
  announce, request a prediction) without going through `transition`; the composition undo stack
  makes a later UNDO revert it, and the chooser simply rescans the next distribution.

The switch-key listener is attached by the KeyboardAdapter to `window`; the engine passes a guard
that drops key events whose target is inside `[data-switch-ignore]` (settings drawer, setup panel)
or is an `input`, `textarea` or `select` (REQ-2.8).

---

## EngineStore and React wiring

```ts
export class EngineStore {
  getSnapshot(): EngineState;
  subscribe(listener: () => void): () => void;
  set(next: EngineState): void; // notifies only when the object identity changes
}
export function useEngine<T>(selector: (s: EngineState) => T): T;
```

`useEngine` wraps `useSyncExternalStore` with a selector and `Object.is` comparison of the
selected value, so a component re-renders only when its slice changes. The engine replaces only
the slices that changed (structural sharing). The engine instance is created once in `App.tsx`
and provided through a React context. No Redux, Zustand or other state library is needed: the
state is small and has one writer.

---

## Board layout geometry (pure, `board/layout.ts`)

The board is a positioned container. Every slot is an absolutely positioned element whose center
is given in percent of the board box, so the layout scales with the viewport.

`arcPosition(index, count, arc): { x: number; y: number }` with
`theta = arc.startDeg + (arc.endDeg - arc.startDeg) * index / (count - 1)` (degrees),
`x = arc.cx + arc.rx * cos(theta)`, `y = arc.cy - arc.ry * sin(theta)`, all in percent.

| Element                           | Position (percent of board box)                                                                              |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Upper arc A..M                    | `cx 50, cy 95, rx 42, ry 70, startDeg 155, endDeg 25`                                                        |
| Lower arc N..Z                    | `cx 50, cy 95, rx 34, ry 42, startDeg 148, endDeg 32`                                                        |
| YES / NO                          | `(9, 10)` / `(91, 10)`                                                                                       |
| SPACE / BACK                      | `(28, 84)` / `(72, 84)`                                                                                      |
| GOODBYE                           | `(50, 88)`                                                                                                   |
| Word rail, phrase rail, quick row | HTML rows in a band below the board box, inside the board area; their slot centers come from DOM measurement |

`slotFor(candidate): SlotId` maps a candidate id to its slot (`letter:a`, `control:SPACE`,
`yes`, `no`, `word:0..4`, `phrase:0..2`, `quick:0..7`). Word and phrase slots are assigned by
descending score, ties by id.

`targetSlot(group: CandidateGroup): SlotId` returns the slot of the group's highest-score
candidate (ties by id). The planchette moves there; every slot whose candidate is in the group
gets `data-focus="in"`, all others `data-focus="out"` (REQ-1.4).

Slot centers in pixels come from one `ResizeObserver` on the board container that measures every
registered slot element into a `Map<SlotId, {x, y}>` held in a ref. The planchette is positioned
with `transform: translate3d(x, y, 0)` set directly on its DOM node in a layout effect when the
target slot changes, so movement starts in the same frame as the state change (REQ-1.5).

---

## Visual design

All tokens, fonts, motion and banned patterns come from `.kiro/steering/design-language.md`;
`index.css` copies its `:root` and `[data-mode='calm']` blocks verbatim (the calm attribute is set
on `<html>`).

- Board: `--color-surface` panel with a 1px `--color-border` engraved double ring, glyphs in Outfit
  600 at `clamp(2rem, 4.2vw, 3.5rem)`, `--color-text`. YES, NO, GOODBYE in Outfit 700 small caps
  with letter spacing 0.08em.
- Focus: in-focus glyphs get `--color-ember` text and the `--glow-ember` text shadow equivalent;
  out-of-focus glyphs drop to 55% opacity (still at least 4.5:1).
- Planchette: the logo mark shape at 88px, ember gradient fill, round window showing the glyph
  beneath, `--glow-ember` shadow. Spring: `transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1)`.
- Rails: cards with a 1px `--color-border` outline on `--color-surface`, Atkinson Hyperlegible
  1.25rem, in-focus cards get an ember outline. No card shadows, no glass.
- Header: 56px tall, mark (28px) + wordmark (Outfit 700, 1.5rem) left; tagline two lines (line 1
  mauve, line 2 ember gradient text) center-left until the first selection; Tour and Settings
  buttons right (Lucide `Play` and `Settings2`, 44px targets, text labels visible).
- Compose bar: 72px min height, `--color-surface`, Atkinson 1.75rem, caret as a 2px ember bar.
- Ornament: ghost silhouette (simple SVG path) bottom right at 6% opacity, one cobweb in the top
  left corner in 1px `--color-ghost` strokes; both `aria-hidden`, `pointer-events: none`, hidden in
  calm mode and under reduced motion; the ghost drifts only in the tour.
- Spoken banner: full-width band above the compose bar, Atkinson 2.5rem, shows for 6 s or until the
  next selection.

The logo mark SVG (`brand/LogoMark.tsx` and `public/favicon.svg`) uses `viewBox="0 0 100 100"`: a
rounded triangle path with apexes near (50, 8), (8, 88), (92, 88) and corner radius about 14, a
`linearGradient` from `#ffa23a` (top right) to `#fe690e` (bottom left), and a circle cut-out at
(50, 60) with radius 12 made with `fill-rule="evenodd"`.

---

## Speaker

```ts
export interface Speaker {
  readonly available: boolean;
  voices(): SpeechSynthesisVoice[]; // English only (lang starts with 'en')
  speak(text: string, opts: { voiceURI: string | null; rate: number }): Promise<void>;
}
```

`WebSpeaker` uses `speechSynthesis`; voices load asynchronously (`voiceschanged`), so `voices()`
returns the latest list and the settings select updates when it changes. `speak` cancels any
current utterance, then speaks; it resolves on `end` and on `error` (errors are logged, never
thrown to the user). When `speechSynthesis` is missing, `available` is false and `speak` resolves
immediately; the engine always shows the visual banner regardless (REQ-3.6). Tests use a
`FakeSpeaker` that records calls.

---

## Persistence

`localStorage` keys: `planchette:v1:settings` (Settings JSON), `planchette:v1:history`
(SpokenLine[]), `planchette:v1:cache` (core PersonalCache data). localStorage is enough for a few
KB and is synchronous at startup; IndexedDB is not needed. `validateSettings(unknown): Settings`
fills defaults and clamps ranges (REQ-6.3). If `localStorage` throws on access or write, the
engine sets `storageAvailable = false` and keeps state in memory (REQ-6.5).

---

## Setup panel (first run)

A side panel (right, 420px, `data-switch-ignore`), not a modal and not a centered card, over the
board. Steps: 1) "How will you select?" Keyboard or switch / Camera blink; 2a) switch test: "Press
and hold Space (or your switch) for half a second", shows a check when one SELECT intent arrives;
2b) camera: permission, baseline (2 s, "Look at the screen and keep your eyes open"), three blinks,
confidence bar, fallback message on failure (REQ-2.5); 3) "Calm display?" toggle; Done. A "Skip
setup" link is always visible (REQ-2.6). Every step is operable by keyboard and by pointer.

---

## Judge mode tour

The tour drives the real engine through a `ScriptedAdapter` (a `SignalAdapter` whose
`hold(ms = 400)` emits score 1.0 samples, then a 0.0 sample, which the SignalProcessor turns into
one SELECT). A `TourDriver` (`engine/tourScript.ts`) is reactive, not pre-timed: it subscribes to
the engine store and, whenever the chooser is scanning or descending and the highlighted group
contains the next target candidate, calls `hold()`. Targets for "i want water" are computed step
by step from the current board: if a `word:<w>` or phrase candidate equal to the next word is on
the board, target it; otherwise target the next letter `char:<c>` (then `control:SPACE`). When the
text is complete it targets `control:SPEAK` twice (select, then confirm). The tour sets `dwellMs`
to 900, disables storage writes, resets the composition, switches the engine to the `'scripted'`
adapter, and restores settings, adapter and composition on end (End tour button or Escape). A
safety cap ends the tour after 60 s. `buildTourScript` is replaced by
`createTourDriver(engine, adapter, target)`. Captions change at milestones (start, first word,
phrase or word shortcut used, confirming, spoken): "One switch. One blink at a time.", "The AI
moves the planchette toward what you probably mean.", "Whole words and phrases are one selection
away.", "Nothing is spoken until you confirm.", "Spoken." The brand intro (logo, wordmark,
tagline over the ornament) shows for the first 3 s.

---

## Error and empty states

| Situation                             | Behavior                                                                                          |
| ------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Camera permission denied or no camera | keyboard input, notice "Camera not available. Using the keyboard switch."                         |
| MediaPipe fails to load               | same fallback, notice "Blink detection could not start. Using the keyboard switch."               |
| Calibration confidence below 0.5      | offer "Try again" or "Use the keyboard switch"                                                    |
| Predictor throws                      | log, prepare the distribution from an empty list (letters, controls, quick phrases still present) |
| No English voices                     | Settings shows "No English voice found. Spoken text will be shown on screen."                     |
| Empty composition at speak            | banner "Nothing to say yet", nothing spoken                                                       |
| Empty history                         | "Spoken lines will appear here."                                                                  |
| localStorage unavailable              | notice in settings, in-memory state                                                               |

All strings live in `i18n/en.ts`.

---

## Correctness Properties (fast-check)

- **P-SEA-1 (prepareCandidates distribution):** for any raw candidate list (including NaN,
  negative, duplicate and unknown-label entries) and 0..8 quick phrases, the output ids are unique,
  scores are finite and non-negative, and they sum to 1 within 1e-9.
- **P-SEA-2 (spelling and safety always reachable):** the output always contains `char:a` ..
  `char:z`, `control:SPACE`, `control:BACKSPACE`, `control:SPEAK`, `board:yes`, `board:no` and one
  `quick:<i>` per quick phrase; it never contains a NEWLINE candidate; it has at most 5 words and
  3 model phrases.
- **P-SEA-3 (slot mapping):** for any prepared distribution, `slotFor` is total and injective: every
  candidate maps to exactly one slot and no two candidates share a slot.
- **P-SEA-4 (planchette target):** for any non-empty group, `targetSlot(group)` is the slot of a
  member of that group with the maximum score, and is deterministic.
- **P-SEA-5 (arc geometry):** `arcPosition` returns coordinates within 0..100 and strictly
  increasing x across each arc.
- **P-SEA-6 (compose undo round-trip):** for any start text and any sequence of non-speak
  candidates, applying them in order and then undoing the same number of times returns the start
  text.
- **P-SEA-7 (speak only on confirm):** for any sequence of engine inputs (SELECT, UNDO,
  DWELL_TICK, selectSlot) with a FakeSpeaker and a stub timer, the number of `speak` calls equals
  the number of confirmed GOODBYE selections, and `speak` is never called on the first GOODBYE
  selection.
- **P-SEA-8 (no candidates during the undo window):** for any interleaving of prediction results
  and ticks, `CANDIDATES` is never dispatched while the chooser phase is `undo_window`.
- **P-SEA-9 (settings validation):** for any JSON value, `validateSettings` returns a Settings
  object whose every field is within its documented range, and `validateSettings(s)` equals `s` for
  any already-valid `s`.

---

## E2E scenarios (Playwright, Chromium)

Run against `vite preview`. Each scenario also runs axe-core and fails on serious or critical
violations (REQ-10.4).

1. **Compose and speak by keyboard switch:** skip setup, hold Space at the right highlights to
   compose "hi", select GOODBYE, see "Select again to speak", confirm, see the spoken banner and
   the history entry. Uses a stubbed `speechSynthesis` injected with `page.addInitScript`.
2. **Undo:** after choosing a letter, a long hold restores the previous composition.
3. **Speak cancel:** select GOODBYE, then wait 3 dwell intervals; nothing is spoken.
4. **Quick phrase by pointer:** click "I want water", then GOODBYE twice; the banner shows it.
5. **Calm mode:** enable calm mode in settings; `html[data-mode=calm]` is set and ornament is
   hidden.
6. **Settings persist:** change the dwell time, reload, the value persists.
7. **Tour:** open `/?tour=1`; the brand tagline is visible; the composition reaches "I want water"
   and the banner shows it within 40 s; End tour restores the board.
8. **Keyboard-only pass:** Tab reaches the Tour and Settings buttons and every control in the
   settings drawer; Escape closes the drawer.

The scenarios use a short dwell (set through settings before the test) so the suite stays under
2 minutes.

---

## Performance budgets

- Select to planchette movement start: under 100 ms (one frame plus the layout effect).
- Seed model build at startup: under 200 ms.
- Board render on a highlight change: only the slots whose focus flag changed re-render (each slot
  subscribes to its own `data-focus` via a selector).
- Initial JS bundle: under 250 KB gzip, excluding MediaPipe, which loads only for blink input.

---

## Personal adaptation (C8, S9)

The core `PersonalCache` records every chosen candidate with a timestamp. Each entry is
`{ candidateId, label, kind, selectedAtMs }`. The cache boosts candidates by recency: a just-chosen
item gets a 2x multiplier; the boost decays toward 1 as the item ages (exponential decay with a
24-hour half-life). The multiplier is always >= 1, so scores are never reduced below the predictor's
base value (REQ-5.5 from core).

```ts
// engine/personalData.ts
export interface DataExport {
  version: 1;
  settings: Settings;
  quickPhrases: string[];
  history: SpokenLine[];
  personal: PersonalCacheData;
}

export function buildExport(state: EngineState, cache: PersonalCache): DataExport;
export function parseImport(
  text: string,
): { ok: true; data: DataExport } | { ok: false; error: string };
```

**After every spoken line,** the engine calls `predictor.recordSelection(c)` for each word candidate
(splitting the spoken text by space) and once for the whole line as a phrase candidate, then saves
the cache to `localStorage.planchette:v1:personal` using `PersonalCache.serialize()`. Corrupt stored
data is logged and ignored; the engine continues with an empty cache.

The tour never saves: `!state.tour.running` guards the localStorage write (REQ-13.4).

**Export** builds a JSON object from the engine state and the predictor's serialized cache.
**Import** parses and validates: `version: 1`, all required keys present, settings valid
(`validateSettings`), quick phrases 0..8 items x 60 chars max, history is an array of
`{ text, atMs }`, and `personal` is a PersonalCacheData object (the core format). Max 1 MB. Invalid
imports show an error; valid ones are applied immediately.

**Delete my data** shows "Press again to confirm", then on a second button press clears every
`planchette:v1:*` key with `localStorage.removeItem`.

**Property test:** `parseImport(JSON.stringify(buildExport(x, cache))) === x` for any valid engine
state; `parseImport` never throws on any string input (bad JSON, missing keys, out-of-range values
are all caught).

---

## E2E scenarios (Playwright, Chromium)
