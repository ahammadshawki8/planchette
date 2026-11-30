# core-chooser: Tasks

Each task is independently buildable and testable. No task may leave `npm run check` failing.
Requirement references are to core-chooser/requirements.md.

---

- [x] **TASK-CHO-1: Define chooser types**
      Create `packages/planchette-core/src/chooser/types.ts` exporting `CandidateKind`,
      `Candidate`, `CandidateGroup`, `ChooserPhase`, `ChooserState`, `ChooserSnapshot`,
      `ChooserEventKind`, `ChooserEvent`, `ChooserConfig`, and `ChooserOutput` exactly as
      specified in design.md.
      Write a compile-only test importing every exported type.
      Satisfies: REQ-1.1, REQ-3.1.

- [x] **TASK-CHO-2: Implement partition()**
      Create `packages/planchette-core/src/chooser/partition.ts`.
      Export pure function `partition(candidates: Candidate[], k: number): CandidateGroup[]`.
      Normalize scores, apply stable descending sort, greedy bin-pack, sort groups by descending
      mass. Handle k > candidates.length by reducing k.
      Satisfies: REQ-1.3, REQ-1.4, REQ-2.1, REQ-2.2, REQ-2.3, REQ-2.4, REQ-2.5.

- [x] **TASK-CHO-3: Unit tests for partition()**
      Create `packages/planchette-core/tests/chooser/partition.test.ts`.
      Cover: 4 candidates into 2 groups; groups ordered by descending mass; no empty groups;
      all candidates present exactly once; k reduced when k > candidate count; equal scores use
      lexicographic tiebreak; single candidate; k = 1 (linear scan).
      Satisfies: REQ-1.3, REQ-2.1, REQ-2.2, REQ-2.3, REQ-2.4, REQ-2.5, REQ-6.5.

- [x] **TASK-CHO-4: Property-based tests for partition()**
      Create `packages/planchette-core/tests/chooser/partition.property.test.ts`.
      Verify P-CHO-4, P-CHO-5, P-CHO-6 from design.md using fast-check arbitraries over
      candidate lists and k values in [1, 4].
      Satisfies: REQ-2.1, REQ-2.4, REQ-2.5.

- [x] **TASK-CHO-5: Implement transition()**
      Create `packages/planchette-core/src/chooser/transition.ts`.
      Export pure function
      `transition(state: ChooserState, event: ChooserEvent, config: ChooserConfig): ChooserOutput`.
      Implement all event handlers: DWELL_TICK, SELECT (scanning, descending, confirming,
      undo_window), UNDO, CANDIDATES, RESET.
      Apply adaptive dwell logic. Apply control floor scores before partitioning on CANDIDATES.
      Satisfies: REQ-1.2, REQ-3.1 through REQ-3.8, REQ-4.1 through REQ-4.5, REQ-5.1, REQ-5.2,
      REQ-6.1, REQ-6.2, REQ-6.3.

- [x] **TASK-CHO-6: Unit tests for transition()**
      Create `packages/planchette-core/tests/chooser/transition.test.ts`.
      Cover: SELECT in scanning advances to descending; SELECT on single-candidate group
      emits CHOSEN; SPEAK requires confirming phase before CHOSEN; UNDO in undo_window
      restores previous state; DWELL_TICK advances group index; missed cycle increases dwell;
      UNDO is a no-op when history is empty; CANDIDATES event resets to scanning;
      control candidates always present with floor score.
      Satisfies: REQ-3.1 through REQ-3.8, REQ-4.1 through REQ-4.5, REQ-5.1, REQ-5.2,
      REQ-6.2, REQ-6.3.

- [x] **TASK-CHO-7: Property-based tests for transition()**
      Create `packages/planchette-core/tests/chooser/transition.property.test.ts`.
      Verify P-CHO-1 (every candidate reachable), P-CHO-2 (expected steps no worse than linear),
      P-CHO-3 (UNDO restores state), P-CHO-7 (SPEAK always requires confirm) from design.md.
      Satisfies: REQ-3.4, REQ-3.6, REQ-4.2, REQ-6.1, REQ-6.2.

- [x] **TASK-CHO-8: Implement TimerDriver**
      Create `packages/planchette-core/src/chooser/TimerDriver.ts`.
      Export class `TimerDriver` with `start()`, `stop()`, `reset()`.
      Uses `setTimeout` (not `setInterval`) so dwell changes apply on the next tick.
      Satisfies: REQ-3.2, REQ-5.3.

- [x] **TASK-CHO-9: Unit tests for TimerDriver**
      Create `packages/planchette-core/tests/chooser/TimerDriver.test.ts`.
      Use Vitest fake timers.
      Cover: DWELL_TICK dispatched after dwellMs; changed dwell takes effect next tick; stop()
      cancels pending tick; reset() cancels and reschedules.
      Satisfies: REQ-3.2, REQ-5.3.

- [x] **TASK-CHO-10: Export public API**
      Create `packages/planchette-core/src/chooser/index.ts` re-exporting `partition`,
      `transition`, `TimerDriver`, and all types from `types.ts`.
      Add chooser to root `src/index.ts`.
      Verify that `import { transition } from "@planchette/core"` resolves correctly.
      Satisfies: REQ-3.1.
