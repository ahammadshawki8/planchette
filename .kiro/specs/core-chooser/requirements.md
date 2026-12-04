# core-chooser: Requirements

Covers feature C4 from the project plan, section 9.1 and the chooser design in Section 11.3.

---

## 1. Candidate Input

**REQ-1.1** THE SYSTEM SHALL accept as input a probability distribution over candidates, where
each candidate has a `label` string, a `kind` (char, word, phrase, or control), and a
non-negative `score`. The distribution need not be pre-normalized.

**REQ-1.2** THE SYSTEM SHALL always include the control candidates UNDO, SPEAK, and LETTERS
in the distribution with a configurable floor probability so they are reachable even when their
raw score is zero.

**REQ-1.3** WHEN the input distribution contains fewer candidates than k, THE SYSTEM SHALL
reduce k to the number of candidates so no group is empty.

**REQ-1.4** THE SYSTEM SHALL normalize the input scores to sum to 1.0 before partitioning.

---

## 2. Probability-Balanced Partitioning

**REQ-2.1** THE SYSTEM SHALL partition the normalized candidate distribution into k groups
(k configurable, 2 to 4, default 2) such that the total probability mass of each group is as
equal as possible, using a greedy assignment that processes candidates in descending score order.

**REQ-2.2** THE SYSTEM SHALL order the groups by descending mass so that the highest-probability
group is presented first.

**REQ-2.3** IF two or more candidates have equal scores, THE SYSTEM SHALL apply a stable,
deterministic tiebreak (lexicographic by label) so the partition is reproducible for the same
input.

**REQ-2.4** THE SYSTEM SHALL guarantee that every candidate in the input appears in exactly one
group.

**REQ-2.5** THE SYSTEM SHALL guarantee that no group is empty.

---

## 3. Scanning State Machine

**REQ-3.1** THE SYSTEM SHALL implement the chooser as a pure state machine: a function
`transition(state: ChooserState, event: ChooserEvent): ChooserState` with no side effects, so
it is fully testable without real time or timers.

**REQ-3.2** THE SYSTEM SHALL define a separate `TimerDriver` that observes `ChooserState` and
fires `DWELL_TICK` events at configurable intervals, keeping timing out of the pure transition
function.

**REQ-3.3** WHEN the chooser is in the `scanning` phase, THE SYSTEM SHALL advance the highlighted
group on each `DWELL_TICK` event, cycling through all groups in order.

**REQ-3.4** WHEN a `SELECT` intent event arrives during the `scanning` phase, THE SYSTEM SHALL
enter the `descending` phase for the selected group.

**REQ-3.5** WHEN the `descending` phase has narrowed the selection to exactly one candidate,
THE SYSTEM SHALL transition to the `confirming` phase for that candidate.

**REQ-3.6** WHEN in the `confirming` phase and the candidate kind is `SPEAK`, THE SYSTEM SHALL
require an explicit second SELECT before emitting a `Chosen` output event, ensuring nothing is
spoken without user confirmation.

**REQ-3.7** WHEN in the `confirming` phase and the candidate kind is not `SPEAK`, THE SYSTEM
SHALL emit the `Chosen` output event immediately on the first SELECT.

**REQ-3.8** WHEN in the `confirming` phase and an `UNDO` event arrives, THE SYSTEM SHALL cancel
the confirming and return to the `scanning` phase.

---

## 4. UNDO and Error Recovery

**REQ-4.1** WHEN a selection is committed (Chosen event emitted), THE SYSTEM SHALL enter an
`undo_window` phase for one full dwell cycle, during which UNDO is offered as the first and
most prominent group, so the user can reverse the selection without scanning.

**REQ-4.2** WHEN UNDO is selected during the `undo_window` phase, THE SYSTEM SHALL restore the
chooser state to the state it held immediately before the committed selection, including the
previous candidate distribution.

**REQ-4.3** WHEN a full scan cycle completes without a SELECT (all groups visited once), THE
SYSTEM SHALL increase the dwell interval by a configurable `missedCycleBoostMs` (default
200 ms, capped at `maxDwellMs`, default 2400 ms) to give the user more time.

**REQ-4.4** WHEN any intent event arrives, THE SYSTEM SHALL reset the missed-cycle counter.

**REQ-4.5** THE SYSTEM SHALL make UNDO reachable from any scanning or descending state, not
only the undo_window phase, satisfying the safety requirement in the project plan, section 14.

---

## 5. Dwell Timing

**REQ-5.1** THE SYSTEM SHALL use a configurable base dwell interval of `dwellMs` (default
1200 ms) as the time each group is highlighted before the scanner advances.

**REQ-5.2** THE SYSTEM SHALL support adaptive dwell: after a successful intentional selection
(confirmed by the application), the dwell interval is nudged down by `dwellDecayMs` (default
50 ms, floor `minDwellMs` default 800 ms). After a missed cycle or false positive, the dwell
is nudged up by `missedCycleBoostMs`.

**REQ-5.3** THE SYSTEM SHALL allow dwell parameters to be changed at runtime without resetting
the scan position, so caregiver settings take effect immediately.

---

## 6. Safety and Accessibility

**REQ-6.1** THE SYSTEM SHALL ensure that the LETTERS control candidate is always reachable in
at most `ceil(log_k(n)) + 1` scan steps from any state, where n is the total candidate count,
satisfying the project plan, section 1.8 requirement that letter-by-letter spelling is always
reachable.

**REQ-6.2** THE SYSTEM SHALL ensure that SPEAK is never executed without an explicit confirm
step (REQ-3.6), satisfying the project plan, section 14 safety rule that nothing is spoken without
confirmation.

**REQ-6.3** THE SYSTEM SHALL ensure that UNDO is always offered within one full dwell cycle of
any committed selection (REQ-4.1), satisfying the project plan, section 1.8 and 14.

**REQ-6.4** WHEN `prefers-reduced-motion` is in effect (communicated via a flag in
`ChooserConfig`), THE SYSTEM SHALL still fire state transitions correctly so the UI can render
them without animation; the state machine itself is unaffected.

**REQ-6.5** THE SYSTEM SHALL operate correctly with k = 1, treating each candidate as its own
group (linear scan), so it degrades gracefully for distributions with a single candidate.
