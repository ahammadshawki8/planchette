# core-chooser: Design

## Overview

The chooser is a pure state machine. It receives a candidate distribution and intent events, and
emits state snapshots. A separate `TimerDriver` reads state and fires timed events. No I/O, no
async, no real clocks inside the state machine.

---

## TypeScript Interfaces and Types

```typescript
// packages/planchette-core/src/chooser/types.ts

export type CandidateKind = 'char' | 'word' | 'phrase' | 'control';

export interface Candidate {
  id: string; // unique within one distribution; stable across re-ranks
  label: string;
  kind: CandidateKind;
  score: number; // non-negative; will be normalized by the chooser
}

export interface CandidateGroup {
  candidates: Candidate[];
  mass: number; // sum of normalized scores in this group
}

export type ChooserPhase = 'scanning' | 'descending' | 'confirming' | 'undo_window' | 'chosen';

export interface ChooserState {
  phase: ChooserPhase;
  groups: CandidateGroup[]; // current level partition
  highlightedGroupIndex: number; // 0-based; -1 when not scanning
  dwellMs: number; // current adaptive dwell interval
  missedCycles: number;
  history: ChooserSnapshot[]; // stack for UNDO; max depth 10
  chosen: Candidate | null; // set when phase === "chosen"
}

// A snapshot captures enough state to restore after UNDO.
export interface ChooserSnapshot {
  groups: CandidateGroup[];
  dwellMs: number;
  chosen: Candidate | null;
}

export type ChooserEventKind =
  | 'DWELL_TICK' // timer advanced; move to next group
  | 'SELECT' // user selected the highlighted group
  | 'UNDO' // user triggered undo intent
  | 'RESET' // hard reset to scanning with a new distribution
  | 'CANDIDATES'; // new candidate distribution provided

export interface ChooserEvent {
  kind: ChooserEventKind;
  candidates?: Candidate[]; // used with CANDIDATES event
  confirmedIntentional?: boolean; // used with SELECT for adaptive dwell
}

export interface ChooserConfig {
  k: number; // 2 to 4; default 2
  dwellMs: number; // default 1200
  minDwellMs: number; // default 800
  maxDwellMs: number; // default 2400
  dwellDecayMs: number; // default 50 (decrease after intentional select)
  missedCycleBoostMs: number; // default 200
  controlFloorScore: number; // floor probability for control candidates; default 0.05
  reducedMotion: boolean; // passes through to UI; no effect on transitions
}

export type ChooserOutput =
  | { kind: 'STATE_CHANGED'; state: ChooserState }
  | { kind: 'CHOSEN'; candidate: Candidate; state: ChooserState };
```

---

## Module Layout

```
packages/planchette-core/src/chooser/
  types.ts          -- all types above, no logic
  partition.ts      -- greedy k-ary partitioner (pure function)
  transition.ts     -- pure state machine transition function
  TimerDriver.ts    -- wires real timers to the state machine
  index.ts          -- re-exports public API
```

---

## Partitioning Algorithm

```typescript
// partition.ts
function partition(candidates: Candidate[], k: number): CandidateGroup[];
```

```
normalize(candidates):
  total = sum(c.score for c in candidates)
  if total == 0: assign equal score to all
  else: c.score = c.score / total for each c

sort candidates by score descending, then label ascending (stable tiebreak)

actualK = min(k, candidates.length)
groups = Array of actualK empty groups, each mass = 0

// seed: one top candidate per group, so no group can stay empty
for i in 0 .. actualK - 1:
  groups[i].candidates.push(sorted[i]); groups[i].mass += sorted[i].score

for each remaining candidate c in sorted order (from index actualK):
  // assign to the group with the lowest current mass
  targetGroup = argmin(g.mass for g in groups)
  groups[targetGroup].candidates.push(c)
  groups[targetGroup].mass += c.score

sort groups by mass descending

return groups
```

This is a greedy bin-packing that minimizes mass variance across groups. It is O(n log n) for
n candidates.

Regression note: the first version had no seed step. The fast-check property P-CHO-5 (no group is
empty) found the counterexample scores = [0, 5e-324, 0], k = 3: after normalization two candidates
had mass 0, the strict argmin sent both to the same group, and one group stayed empty. The seed
step makes every group non-empty for any non-negative scores.

---

## State Machine Transition

```typescript
// transition.ts
function transition(state: ChooserState, event: ChooserEvent, config: ChooserConfig): ChooserOutput;
```

### DWELL_TICK

```
if phase === "scanning":
  next = (highlightedGroupIndex + 1) % groups.length
  if next === 0:
    missedCycles++
    dwellMs = min(dwellMs + config.missedCycleBoostMs, config.maxDwellMs)
  return STATE_CHANGED { ...state, highlightedGroupIndex: next,
                          missedCycles, dwellMs }

if phase === "undo_window":
  // undo window expired; return to scanning
  return STATE_CHANGED { ...state, phase: "scanning",
                          highlightedGroupIndex: 0, chosen: null }

else: no-op
```

### SELECT

```
if phase === "scanning":
  group = groups[highlightedGroupIndex]
  if group.candidates.length === 1:
    candidate = group.candidates[0]
    if candidate.kind === "SPEAK":
      return STATE_CHANGED { ...state, phase: "confirming",
                              groups: [{ candidates: [candidate], mass: 1 }],
                              highlightedGroupIndex: 0 }
    else:
      snapshot = { groups: state.groups, dwellMs, chosen: state.chosen }
      newHistory = [...state.history, snapshot].slice(-10)
      newDwell = applyDecay(dwellMs, event.confirmedIntentional, config)
      return CHOSEN { candidate, state: {
        ...state, phase: "undo_window", history: newHistory,
        chosen: candidate, dwellMs: newDwell,
        highlightedGroupIndex: -1
      }}
  else:
    subGroups = partition(group.candidates, config.k)
    return STATE_CHANGED { ...state, phase: "descending",
                            groups: subGroups, highlightedGroupIndex: 0 }

if phase === "descending":
  // same logic as scanning above
  (recurse to single candidate, then confirm or emit CHOSEN)

if phase === "confirming":
  candidate = groups[0].candidates[0]  // must be SPEAK
  snapshot = { groups: state.groups, dwellMs, chosen: state.chosen }
  newHistory = [...state.history, snapshot].slice(-10)
  return CHOSEN { candidate, state: { ...state, phase: "undo_window",
                                       history: newHistory, chosen: candidate,
                                       highlightedGroupIndex: -1 } }

if phase === "undo_window":
  // SELECT during undo_window means the user chose NOT to undo
  return STATE_CHANGED { ...state, phase: "scanning",
                          highlightedGroupIndex: 0, chosen: null }
```

### UNDO

```
if history is empty:
  return STATE_CHANGED { ...state }  // no-op

snap = history[history.length - 1]
return STATE_CHANGED {
  phase: "scanning",
  groups: snap.groups,
  highlightedGroupIndex: 0,
  dwellMs: snap.dwellMs,
  missedCycles: 0,
  history: history.slice(0, -1),
  chosen: snap.chosen,
}
```

### CANDIDATES

```
newGroups = partition(applyControlFloors(event.candidates, config), config.k)
snapshot if currently chosen: push to history
return STATE_CHANGED { phase: "scanning", groups: newGroups,
                        highlightedGroupIndex: 0, missedCycles: 0,
                        history: [...], dwellMs: state.dwellMs }
```

---

## Adaptive Dwell

```
applyDecay(dwellMs, confirmedIntentional, config):
  if confirmedIntentional === true:
    return max(dwellMs - config.dwellDecayMs, config.minDwellMs)
  if confirmedIntentional === false:
    return min(dwellMs + config.missedCycleBoostMs, config.maxDwellMs)
  return dwellMs
```

---

## TimerDriver

```typescript
class TimerDriver {
  constructor(
    private dispatch: (event: ChooserEvent) => void,
    private getDwellMs: () => number,
  ) {}

  start(): void; // schedules the first DWELL_TICK
  stop(): void; // cancels the pending tick
  reset(): void; // cancels and re-schedules immediately
}
```

After each `dispatch`, the driver reads `getDwellMs()` to schedule the next tick. It uses
`setTimeout` (not `setInterval`) so a changed dwell takes effect on the very next tick.
Tests replace `TimerDriver` with a stub that fires ticks synchronously.

---

## Control Floor Probabilities

Before partitioning, control candidates (UNDO, SPEAK, LETTERS, SPACE) receive a minimum score
of `config.controlFloorScore` (default 0.05) if their raw score is below that value. This
ensures they are always reachable.

---

## Error Handling

| Failure                                | Behavior                                         |
| -------------------------------------- | ------------------------------------------------ |
| Empty candidate list                   | Return state unchanged; log a warning.           |
| k > candidate count                    | Reduce k to candidate count before partitioning. |
| NaN or negative score                  | Treat as 0 before normalization.                 |
| History overflow (> 10)                | Drop the oldest snapshot silently.               |
| CHOSEN emitted with no candidate (bug) | TypeScript type ensures this cannot happen.      |

---

## Performance Budgets

- `transition()` must complete in under 1 ms for up to 100 candidates (project plan, section 15 select
  event to planchette move under 100 ms; the transition is a synchronous step in that path).
- `partition()` for 100 candidates: O(n log n), well under 1 ms in V8.
- History snapshots copy the groups array reference shallowly; deep copy is not needed
  because CANDIDATES events replace the array entirely.

---

## Correctness Properties (fast-check)

All properties live in
`packages/planchette-core/tests/chooser/transition.property.test.ts`.

**P-CHO-1: Every candidate reachable**
For any distribution with n candidates and any k, repeated SELECT events eventually reach every
candidate (the user can always navigate to any item).

**P-CHO-2: Expected scan steps no worse than linear**
For any distribution, the expected number of DWELL_TICK events before a candidate is selected
using the probability-balanced partition is less than or equal to (n + 1) / 2 (the expectation
for uniform linear scanning over n items).

**P-CHO-3: UNDO restores previous state**
After any sequence of SELECT events followed by one UNDO event, the resulting state has the
same groups and dwellMs as the state just before the last SELECT.

**P-CHO-4: Group masses sum to 1**
For any candidate list with at least one positive score, the sum of `group.mass` across all
groups is within 1e-9 of 1.0.

**P-CHO-5: No empty groups**
For any candidate list with at least k candidates, every group produced by `partition` contains
at least one candidate.

**P-CHO-6: Deterministic partition**
Calling `partition` twice with the same candidates and the same k produces identical group
structures (same candidates in the same groups).

**P-CHO-7: SPEAK always requires confirm**
For any state machine execution that emits a CHOSEN event with kind === "SPEAK", the transition
sequence that led to it must include a "confirming" phase.
