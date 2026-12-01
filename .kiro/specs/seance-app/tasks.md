# seance-app: Tasks

Each task is independently buildable and testable. No task may leave `npm run check` failing.
Requirement references are to seance-app/requirements.md; design references are to design.md.
Unit and component tests live in `apps/seance/tests/` (Vitest, jsdom, Testing Library); e2e specs
live in `apps/seance/e2e/`.

---

- [x] **TASK-SEA-1: Dependencies, tokens, fonts, string table**
      Add `lucide-react` and `@fontsource/outfit` to dependencies and `@playwright/test` and
      `@axe-core/playwright` to devDependencies of `apps/seance/package.json`. Replace
      `src/index.css` with the tokens and calm overrides copied from design-language.md, base
      styles (night background, Atkinson Hyperlegible body, focus ring), and the reduced-motion
      rule. Import Outfit 600/700 and Atkinson Hyperlegible in `main.tsx`. Create `i18n/en.ts`
      (every string named in design.md) and `i18n/t.ts` with typed keys. Add `tests`, `e2e` and
      `playwright.config.ts` to the `include` of `apps/seance/tsconfig.json` (type-check and lint
      only), keeping them out of `tsconfig.build.json`.
      Satisfies: REQ-5.2, REQ-5.3, REQ-10.1, REQ-11.4.

- [x] **TASK-SEA-2: Brand mark, favicon, header**
      Create `brand/LogoMark.tsx` and replace `public/favicon.svg` with the mark defined in
      design.md. Update `index.html` (title "Planchette", theme-color `#08060a`). Create
      `brand/Header.tsx` with the mark, wordmark, two-line tagline (collapses after the first
      selection), and Tour and Settings buttons. Component test: the tagline text renders, the
      buttons have accessible names, the tagline hides when `firstSelectionDone` is true.
      Satisfies: REQ-8.1, REQ-8.2, REQ-10.2.

- [x] **TASK-SEA-3: Engine types, defaults, settings validation**
      Create `engine/types.ts`, `data/defaults.ts` (default settings and the six quick phrases),
      and `engine/settings.ts` with `validateSettings`, `loadSettings`, `saveSettings` over a
      `SettingsStorage` wrapper that detects an unavailable localStorage. Unit tests plus the
      P-SEA-9 property test.
      Satisfies: REQ-4.1, REQ-6.1, REQ-6.3, REQ-6.5.

- [x] **TASK-SEA-4: prepareCandidates**
      Create `engine/candidates.ts` exactly as specified in design.md. Unit tests (NEWLINE dropped,
      SPACE merged, top 5 words and top 3 phrases kept, floors applied, NaN handled) and property
      tests P-SEA-1 and P-SEA-2.
      Satisfies: REQ-1.3, REQ-4.2, REQ-9.4.

- [x] **TASK-SEA-5: Compose rules**
      Create `engine/compose.ts` with `applyCandidate`, `undoCompose`, `currentPrefix` and the
      display capitalization helper. Unit tests for every row of the compose table and property
      test P-SEA-6.
      Satisfies: REQ-1.6, REQ-9.3.

- [x] **TASK-SEA-6: Board layout geometry**
      Create `board/layout.ts` with `arcPosition`, `slotFor`, `targetSlot` and the constants from
      design.md. Unit tests and property tests P-SEA-3, P-SEA-4 and P-SEA-5.
      Satisfies: REQ-1.1, REQ-1.3, REQ-1.4.

- [x] **TASK-SEA-7: Seed corpus and local predictor factory**
      Create `data/seedCorpus.ts`: about 300 short original English lines in the voice of a person
      communicating needs, feelings, answers and small talk (no copyrighted text, no medical
      claims). Create `engine/predictor.ts` exporting `createLocalPredictor(cache)` that trains
      the core n-gram (order 5) and word trie from the corpus and returns a `MixturePredictor`
      with the `NullPhraseProvider`. Test: build time under 200 ms in jsdom, and `predict` returns
      a normalized distribution.
      Satisfies: REQ-6.4, REQ-11.3.

- [x] **TASK-SEA-8: Speaker**
      Create `engine/Speaker.ts` with the `Speaker` interface, `WebSpeaker` and `FakeSpeaker`, as
      specified. Unit tests with a stubbed `speechSynthesis` (voices filtered to English,
      `voiceschanged` refresh, cancel before speak, error resolves, unavailable API).
      Satisfies: REQ-3.4, REQ-3.6.

- [x] **TASK-SEA-9: EngineStore and useEngine**
      Create `engine/store.ts` with `EngineStore` and `useEngine(selector)` over
      `useSyncExternalStore`. Test: a component using one slice does not re-render when another
      slice changes.
      Satisfies: REQ-11.1.

- [x] **TASK-SEA-10: SeanceEngine**
      Create `engine/SeanceEngine.ts` implementing the event handling in design.md: intents,
      ticks, the pending-prediction rule, the speak confirmation with its 3-tick timeout, UNDO
      across chooser and composition, `selectSlot`, the switch-key guard, live-region
      announcements, history (max 20) and persistence. Unit tests with fake timers, a stub
      predictor and a FakeSpeaker for every bullet, plus property tests P-SEA-7 and P-SEA-8.
      Satisfies: REQ-1.6, REQ-1.7, REQ-2.7, REQ-2.8, REQ-3.2, REQ-3.3, REQ-3.4, REQ-3.5, REQ-3.7,
      REQ-9.1, REQ-9.2, REQ-9.3, REQ-11.2.

- [x] **TASK-SEA-11: Board UI and planchette**
      Create `board/Board.tsx`, `LetterArc.tsx`, `Rails.tsx`, `Planchette.tsx` and
      `Ornament.tsx` with the slot registry, ResizeObserver measurement, focus flags and the
      planchette transform in a layout effect. Slots are buttons (direct activation calls
      `selectSlot`). Component tests: every letter and control renders, focus flags follow a
      given chooser state, clicking a slot calls `selectSlot`, ornament is aria-hidden and absent
      in calm mode.
      Satisfies: REQ-1.1, REQ-1.2, REQ-1.4, REQ-1.5, REQ-1.7, REQ-5.2, REQ-8.3, REQ-10.2.

- [x] **TASK-SEA-12: Compose bar, spoken banner, history, live region**
      Create `compose/ComposeBar.tsx`, `SpokenBanner.tsx`, `History.tsx` and the polite live
      region. Component tests: confirming state shows "Select again to speak", the banner shows
      the spoken line, empty history text, announcements are made for applied candidates only.
      Satisfies: REQ-3.1, REQ-3.2, REQ-3.4, REQ-3.5, REQ-3.7, REQ-10.3.

- [x] **TASK-SEA-13: Setup panel**
      Create `setup/SetupPanel.tsx` with the steps in design.md, wired to the KeyboardAdapter,
      BlinkAdapter and core Calibration, with the fallbacks from the error table. Component tests
      with a fake adapter: switch test success, skip setup, camera denied falls back to keyboard.
      Satisfies: REQ-2.1, REQ-2.2, REQ-2.3, REQ-2.4, REQ-2.5, REQ-2.6, REQ-5.1.

- [x] **TASK-SEA-14: Settings drawer and quick-phrase editor**
      Create `settings/SettingsDrawer.tsx` and `QuickPhraseEditor.tsx` with every setting in
      REQ-6.1, immediate apply and persistence, the storage notice, and Escape to close.
      Component tests: dwell clamps, voice list English only, add, edit, delete and reorder with
      the 8 x 60 limits, Restore defaults.
      Satisfies: REQ-4.3, REQ-5.1, REQ-6.1, REQ-6.2, REQ-6.4, REQ-6.5, REQ-10.2.

- [x] **TASK-SEA-15: Judge mode tour**
      Create `engine/ScriptedAdapter.ts`, `engine/tourScript.ts` (reactive `createTourDriver`)
      and `tour/TourOverlay.tsx`; start from the header button and `?tour=1`; End tour button and
      Escape restore state. Unit test: the tour driver composes "i want water" and confirms speak
      through the real engine with fake timers, within 35 s of simulated time.
      Satisfies: REQ-7.1, REQ-7.2, REQ-7.3, REQ-7.4, REQ-7.5, REQ-8.1.

- [x] **TASK-SEA-16: App assembly**
      Rewrite `App.tsx` to create the engine once, provide it by context, and compose Header,
      Board, ComposeBar, SpokenBanner, History, SetupPanel (first run), SettingsDrawer and
      TourOverlay. Replace the placeholder `App.test.tsx` with a smoke test of the assembled app.
      Satisfies: REQ-1.1, REQ-2.1, REQ-11.1.

- [x] **TASK-SEA-17: Playwright e2e and axe**
      Create `apps/seance/playwright.config.ts` (Chromium, `vite preview` web server, port 4173)
      and the eight scenarios in design.md under `e2e/`, each with an axe-core check. Add an
      `e2e` script to `apps/seance/package.json` and a root `e2e` script. Add a separate `e2e` job
      to `.github/workflows/ci.yml` that installs Chromium (playwright install with deps) and runs
      the suite. Exclude `e2e/` from the Vitest project.
      Satisfies: REQ-10.2, REQ-10.4, and the scenarios' requirements.

- [ ] **TASK-SEA-19: Personal adaptation (C8)**
      After every spoken line, record the spoken words and line into the predictor's PersonalCache
      (record each word candidate and the line as a phrase candidate) so frequent words and lines
      rank higher next time. Persist the cache with `PersonalCache.serialize()` to localStorage key
      `planchette:v1:personal` after each spoken line (skip when storage is unavailable or during
      the tour), and pass the saved data to `createLocalPredictor(cacheData)` at startup
      (`createEngine.ts`). Corrupt data falls back to an empty cache. Unit tests with fake storage:
      a line spoken twice ranks its words higher afterwards; corrupt storage is ignored; the tour
      never writes.
      Satisfies: REQ-13.1, REQ-13.2, REQ-13.3, REQ-13.4.

- [ ] **TASK-SEA-20: Export, import, delete (S9)**
      In the Settings drawer, "Export my data" downloads `planchette-data.json` = { version: 1,
      settings, quickPhrases, history: [{ text, atMs }], personal: <PersonalCacheData> } (history
      is the spoken history, the same shape Familiar imports). "Import data" reads such a file
      (validate everything, max 1 MB, clear error message on bad files) and restores settings,
      quick phrases, history and the personal cache. "Delete my data" clears all planchette:v1:*
      keys after a confirm step that is a second button press (no window.confirm). Pure functions
      `buildExport(state, cache)` and `parseImport(text)` in `engine/personalData.ts` with unit
      tests and a fast-check property: `parseImport(JSON.stringify(buildExport(x))) round-trips for
      any valid state; parseImport never throws on any string.
      Satisfies: REQ-14.1, REQ-14.2, REQ-14.3, REQ-14.4.

- [x] **TASK-SEA-21: Playwright e2e and axe**
      Create `apps/seance/playwright.config.ts` (Chromium, webServer `npm run build && npx vite
preview --port 4173 --strictPort` with cwd apps/seance, baseURL http://localhost:4173).
      `apps/seance/e2e/*.spec.ts`: (1) first run shows setup; Skip setup hides it; (2) click
      letters H, I then GOODBYE twice: the spoken banner shows "Hi"; (3) the Space key held 400 ms
      selects the highlighted group (use page.keyboard.down/up with waits) and the board responds;
      (4) settings drawer opens, Escape closes; (5) ?tour=1 starts the tour and End tour ends it;
      (6) ?board=voodoo renders the pain map and composes "My chest hurts, 7 out of 10, sharp." by
      clicks; (7) export data downloads a JSON file. Each spec runs an `@axe-core/playwright` check
      on the page with no violations of impact serious or critical. Add an `e2e` script to
      `apps/seance/package.json` (`playwright test`) and a root `e2e` script. Exclude `e2e/` from
      the Vitest project (vitest.config.ts seance include already lists src and tests only: keep it
      that way).
      Satisfies: REQ-15.1, REQ-15.2.

- [ ] **TASK-SEA-18: Deploy and smoke test (reviewer)**
      The reviewer runs `npm run check`, `npm run e2e`, then `npm run deploy -w @planchette/seance`,
      and verifies on https://planchette.planchette-seance.workers.dev that `/api/health` returns
      `{ ok: true }`, the board renders, and the tour plays.
      Satisfies: REQ-12.1.
