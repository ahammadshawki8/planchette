# seance-app: Requirements

Covers the Seance P0 features S1, S2, S3, S5, S6, S7 (core settings) and S10 from the project plan
Section 9.2, wired to the core engine (core-chooser, core-signal, core-predictor). English only.
Partner listening (S4), Bangla (S8) and export (S9) are later specs; this spec only leaves
extension points for them.

Brand and visual rules: `.kiro/steering/design-language.md` (from the owner's poster
`assets/brand/poster.png`). Safety rules: `.kiro/steering/accessibility-and-safety.md`.

---

## 1. The spirit board (S1)

**REQ-1.1** THE SYSTEM SHALL render a spirit board that fills the viewport, showing the letters
A to M on an upper arc, N to Z on a lower arc, YES in the top left corner, NO in the top right
corner, GOODBYE (the speak control) at the bottom center, and SPACE and BACK (backspace) glyphs
below the arcs.

**REQ-1.2** THE SYSTEM SHALL show a word rail of up to 5 predicted word completions, a phrase
rail of up to 3 predicted phrases, and a quick-phrase row of the user's quick phrases, all inside
the board area above the compose bar.

**REQ-1.3** THE SYSTEM SHALL map every candidate in the current distribution to exactly one
visible board slot (letter, control, YES, NO, word card, phrase card, or quick-phrase card).

**REQ-1.4** WHILE the chooser is scanning or descending, THE SYSTEM SHALL visually mark every
candidate in the highlighted group as "in focus" and every candidate outside it as dimmed, and
SHALL move the planchette to the slot of the highest-scoring candidate in the highlighted group.

**REQ-1.5** WHEN the highlighted group changes, THE SYSTEM SHALL start the planchette movement
within 100 ms.

**REQ-1.6** WHEN a candidate is chosen, THE SYSTEM SHALL apply it to the composition: a letter is
appended; a word replaces the current partial word and adds a trailing space; a phrase, YES, NO or
quick phrase replaces the current partial word and adds a trailing space; SPACE appends a space;
BACK removes the last character.

**REQ-1.7** WHERE a pointer or keyboard user (a caregiver or a visitor) activates a board slot
directly with a click, tap, Enter or Space while it has keyboard focus, THE SYSTEM SHALL apply that
candidate through the same path as a switch selection, including the speak confirmation.

---

## 2. Calibration and input (S2)

**REQ-2.1** WHEN the app starts for the first time, THE SYSTEM SHALL show a setup flow in a side
panel over the board that lets the user choose the input: keyboard or switch (the default), or
camera blink.

**REQ-2.2** THE SYSTEM SHALL be fully usable with no camera: the keyboard or switch path needs no
permission and is always available.

**REQ-2.3** WHEN keyboard or switch input is chosen, THE SYSTEM SHALL run a switch test that asks
the user to press and hold the switch key and confirms when one SELECT intent is detected.

**REQ-2.4** WHEN camera blink input is chosen, THE SYSTEM SHALL request camera permission, run the
core Calibration flow (baseline, then three deliberate blinks), and show the calibration
confidence.

**REQ-2.5** IF camera permission is denied, the camera fails, MediaPipe fails to load, or
calibration confidence is below 0.5, THEN THE SYSTEM SHALL fall back to keyboard or switch input
and say so in plain words.

**REQ-2.6** THE SYSTEM SHALL let the user skip setup; skipping selects keyboard input with the
Space key.

**REQ-2.7** THE SYSTEM SHALL route every input sample through the core SignalProcessor and SHALL
deliver only SELECT and UNDO intents to the chooser.

**REQ-2.8** WHILE keyboard focus is inside the settings drawer, the setup panel, or any text
field, THE SYSTEM SHALL NOT treat the switch key as a switch press.

---

## 3. Compose bar and speech (S3)

**REQ-3.1** THE SYSTEM SHALL show a compose bar fixed to the bottom of the viewport with the
sentence so far in large type and a visible caret.

**REQ-3.2** WHEN GOODBYE (SPEAK) is selected, THE SYSTEM SHALL enter a confirmation step that
shows "Select again to speak" and SHALL speak only after a second deliberate selection.

**REQ-3.3** IF the confirmation step receives no selection within 3 dwell intervals, or receives
an UNDO, THEN THE SYSTEM SHALL cancel it without speaking and return to scanning.

**REQ-3.4** WHEN speech is confirmed, THE SYSTEM SHALL speak the composition with the Web Speech
API using the selected voice and rate, show the spoken line large on screen for the listener,
add it to the spoken history, and clear the composition.

**REQ-3.5** IF the composition is empty when speech is confirmed, THEN THE SYSTEM SHALL speak
nothing and show "Nothing to say yet".

**REQ-3.6** IF the Web Speech API is unavailable or fails, THEN THE SYSTEM SHALL still show the
spoken line large on screen (visual speech) and record it in the history.

**REQ-3.7** THE SYSTEM SHALL keep the last 20 spoken lines in a history list, newest first, and
persist it locally.

---

## 4. Quick phrases (S5)

**REQ-4.1** THE SYSTEM SHALL ship these default quick phrases: "I want water", "I am in pain",
"I need the toilet", "Please adjust my position", "Please call the nurse", "I love you".

**REQ-4.2** THE SYSTEM SHALL include every quick phrase in every candidate distribution with a
floor score, so each one is reachable at any time.

**REQ-4.3** THE SYSTEM SHALL let a caregiver add, edit, delete and reorder quick phrases in the
settings drawer, with at most 8 phrases of at most 60 characters each, and persist them locally.

---

## 5. Calm mode (S6)

**REQ-5.1** THE SYSTEM SHALL offer a calm display mode, selectable in setup and in settings.

**REQ-5.2** WHILE calm mode is on, THE SYSTEM SHALL use the calm color tokens, hide all ornament
(ghost, cobweb, ember gradient, glow pulse), and use 0 ms transitions.

**REQ-5.3** WHILE the operating system reports `prefers-reduced-motion: reduce`, THE SYSTEM SHALL
use 0 ms transitions and hide moving ornament, whatever the display mode.

**REQ-5.4** THE SYSTEM SHALL NOT use flashing or flickering effects in any mode.

---

## 6. Caregiver settings (S7, core)

**REQ-6.1** THE SYSTEM SHALL provide a settings drawer, opened from a header button, with: dwell
time (800 to 2400 ms in 100 ms steps, default 1200), input type (keyboard or blink), switch key
(default Space), voice (English voices only), speech rate (0.8 to 1.2, default 1.0), calm mode,
privacy mode, the quick-phrase editor, and "Restore defaults".

**REQ-6.2** WHEN a setting changes, THE SYSTEM SHALL apply it immediately and persist it locally.

**REQ-6.3** WHEN stored settings are loaded, THE SYSTEM SHALL validate them and replace any
missing or out-of-range value with its default.

**REQ-6.4** WHILE privacy mode is on, THE SYSTEM SHALL make no network requests for predictions;
the predictor uses only the local models.

**REQ-6.5** IF local storage is unavailable, THEN THE SYSTEM SHALL keep settings in memory for the
session and show a one-line notice in the settings drawer.

---

## 7. Judge mode tour (S10)

**REQ-7.1** THE SYSTEM SHALL offer a "30-second tour" from a header button and from the URL query
`?tour=1`.

**REQ-7.2** WHEN the tour starts, THE SYSTEM SHALL show the brand (logo mark, wordmark and tagline
"Where Every Blink Becomes a Conversation.") over the night background with the ghost and cobweb
ornament, then play a scripted session in which a simulated switch user composes "I want water"
and speaks it, with short captions explaining each step.

**REQ-7.3** THE SYSTEM SHALL drive the tour through the real engine using a scripted signal
adapter, not a pre-recorded animation.

**REQ-7.4** THE SYSTEM SHALL let the viewer end the tour at any time with a visible "End tour"
button or the Escape key, restoring the previous state.

**REQ-7.5** THE SYSTEM SHALL finish the tour script in 35 seconds or less at default settings.

---

## 8. Brand

**REQ-8.1** THE SYSTEM SHALL show the logo mark and the "Planchette" wordmark in the header, and
the two-line tagline in the header until the user's first selection, after which it collapses.

**REQ-8.2** THE SYSTEM SHALL use the logo mark as the favicon.

**REQ-8.3** THE SYSTEM SHALL keep spooky ornament and wording out of patient-facing text: quick
phrases, captions shown during real use, error messages and spoken output.

---

## 9. Safety invariants

**REQ-9.1** THE SYSTEM SHALL NOT speak anything without the two-step confirmation in REQ-3.2.

**REQ-9.2** THE SYSTEM SHALL keep an undo reachable at all times: a long hold (UNDO intent)
reverts the last applied candidate, and BACK is always on the board.

**REQ-9.3** WHEN an UNDO intent arrives, THE SYSTEM SHALL restore both the chooser state and the
composition to what they were before the last applied candidate.

**REQ-9.4** THE SYSTEM SHALL keep every letter, SPACE, BACK and GOODBYE reachable in every
distribution, so spelling is always possible.

**REQ-9.5** THE SYSTEM SHALL NOT make medical claims in any copy; it is described as a
communication aid.

---

## 10. Accessibility

**REQ-10.1** THE SYSTEM SHALL meet WCAG 2.2 AA, with board glyphs at AAA contrast (7:1).

**REQ-10.2** THE SYSTEM SHALL be fully operable with a keyboard alone, with a visible focus ring
on every interactive element.

**REQ-10.3** THE SYSTEM SHALL announce each applied candidate and each spoken line through a polite
ARIA live region, and SHALL NOT announce every scan step.

**REQ-10.4** THE SYSTEM SHALL pass axe-core with no serious or critical violations on the board,
the setup panel, the settings drawer and the tour.

---

## 11. Engine and performance

**REQ-11.1** THE SYSTEM SHALL run the signal processor, the chooser timer and the predictor outside
React render, and SHALL re-render React only on chooser state changes, composition changes and
settings changes, never on raw 60 Hz signal samples.

**REQ-11.2** WHEN a candidate is chosen, THE SYSTEM SHALL request a new prediction and SHALL
deliver it to the chooser only after the chooser's undo window has ended.

**REQ-11.3** THE SYSTEM SHALL build the local character and word models at startup from a bundled
English seed corpus written for this project, in under 200 ms on a mid-range laptop.

**REQ-11.4** THE SYSTEM SHALL keep all user-visible strings in one English string table, so a
second language can be added later without touching components.

---

## 12. Delivery

**REQ-12.1** THE SYSTEM SHALL build with `npm run check` green and deploy to the existing
Cloudflare Worker, with `/api/health` and the board both reachable on the live URL.

---

## 13. Personal adaptation (C8)

**REQ-13.1** AFTER every spoken line, THE SYSTEM SHALL record each word and the whole line into
the predictor's PersonalCache (from core) and persist the cache to localStorage.

**REQ-13.2** WHEN the app starts, THE SYSTEM SHALL load the saved PersonalCache data and pass it
to the predictor, so frequent words and lines rank higher in future sessions.

**REQ-13.3** WHEN the cache cannot be persisted or loaded (storage unavailable or corrupt data),
THE SYSTEM SHALL log the error and fall back to an empty cache without blocking the app.

**REQ-13.4** WHILE the tour is running, THE SYSTEM SHALL NOT persist the cache to avoid tour
selections polluting the user's real data.

---

## 14. Data portability (S9)

**REQ-14.1** THE SYSTEM SHALL provide an "Export my data" action in the settings drawer that
downloads `planchette-data.json` containing version, settings, quick phrases, spoken history and
the PersonalCache data.

**REQ-14.2** THE SYSTEM SHALL provide an "Import data" action that accepts a JSON file (max 1 MB)
in the export format and restores settings, quick phrases, history and the PersonalCache.

**REQ-14.3** WHEN imported data is invalid or corrupt, THE SYSTEM SHALL show a clear error message
and leave the existing state unchanged.

**REQ-14.4** THE SYSTEM SHALL provide a "Delete my data" action with a two-button confirmation that
clears all planchette:v1:* localStorage keys.

---

## 15. E2E verification

**REQ-15.1** THE SYSTEM SHALL pass e2e tests covering first run, composing by switch, undo, speak
confirmation, quick phrases, calm mode, settings persistence, the tour, keyboard navigation, and
axe-core audits with no serious or critical violations.

**REQ-15.2** THE SYSTEM SHALL include a Playwright e2e suite in `apps/seance/e2e/` running against
`vite preview` on port 4173, invoked by `npm run e2e`.
