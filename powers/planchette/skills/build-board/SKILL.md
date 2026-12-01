---
name: build-board
description: Build a single-switch scanning board with @planchette/core
---

# How to Build a Single-Switch Scanning Board

This skill walks through building a custom scanning board using the planchette skeleton. The example is a simple yes/no/maybe board, but the pattern applies to any domain.

## Prerequisites

- `@planchette/core` is built and available as a dependency
- You have read `.kiro/boards/README.md` (the board spec format)
- You have read `dev.kiro/steering/single-switch-boards.md` (the design principles)

## Step 1: Define Your Candidates

A candidate is a selectable choice with:

- `id: string` (unique, e.g. `"answer:yes"`, `"answer:no"`)
- `label: string` (displayed text, e.g. `"Yes"`, `"No"`)
- `kind: 'char' | 'control' | 'word' | 'phrase'`
- `score: number` (probability, 0 to 1; sum across all candidates must be 1)

For a yes/no/maybe board:

```ts
import type { Candidate } from '@planchette/core';

const candidates: Candidate[] = [
  { id: 'answer:yes', label: 'Yes', kind: 'phrase', score: 0.4 },
  { id: 'answer:no', label: 'No', kind: 'phrase', score: 0.3 },
  { id: 'answer:maybe', label: 'Maybe', kind: 'phrase', score: 0.2 },
  { id: 'control:SPEAK', label: 'SPEAK', kind: 'control', score: 0.1 },
];
```

Scores reflect the prior probability. If you expect "Yes" to be chosen more often, give it a higher score. The chooser will highlight high-score groups first.

## Step 2: Configure the Chooser

The chooser partitions candidates into groups by probability and scans through them. Configuration:

```ts
import type { ChooserConfig } from '@planchette/core';

const config: ChooserConfig = {
  k: 2, // partition into 2 groups per level
  dwellMs: 1200, // how long to highlight a group before moving on
  minDwellMs: 800, // minimum dwell time (user can shorten it)
  maxDwellMs: 2400, // maximum dwell time (user can lengthen it)
  dwellDecayMs: 50, // time to hold the signal for it to count as intentional
  missedCycleBoostMs: 200, // penalty when the user misses a cycle (adds to next dwell)
  controlFloorScore: 0.02, // minimum score for control candidates (SPEAK, BACKSPACE)
  reducedMotion: false, // set to true to disable transitions
};
```

For most boards, `k = 2` is a good default. Higher `k` means more groups, which can be faster if you have many candidates with very different probabilities.

## Step 3: Create a TimerDriver

The `TimerDriver` emits `DWELL_TICK` events at regular intervals. The chooser uses these to move between groups.

```ts
import { TimerDriver } from '@planchette/core';

const driver = new TimerDriver(
  (event) => {
    // Handle the event (dispatch to the chooser)
    console.log('Tick:', event);
  },
  () => config.dwellMs, // the current dwell time (can change dynamically)
);

driver.start();
```

Stop the driver when the board is unmounted:

```ts
driver.stop();
```

## Step 4: Set Up Signal Processing

The `SignalProcessor` turns raw signal samples (0 to 1 scores from a webcam, keyboard, or switch) into intent events (SELECT or UNDO).

### Keyboard mode

```ts
import { KeyboardAdapter, SignalProcessor } from '@planchette/core';

const adapter = new KeyboardAdapter({ triggerKey: ' ' }); // Space bar
const processor = new SignalProcessor();

adapter.onSample((sample) => {
  const intent = processor.processSample(sample, Date.now());
  if (intent) {
    console.log('Intent:', intent); // { kind: 'SELECT' | 'UNDO', timestampMs, holdDurationMs }
  }
});

adapter.start();
```

### Blink mode (webcam)

```ts
import { BlinkAdapter, SignalProcessor } from '@planchette/core';

const adapter = new BlinkAdapter();
const processor = new SignalProcessor({ threshold: 0.7 }); // calibrated from setup

adapter.onSample((sample) => {
  const intent = processor.processSample(sample, Date.now());
  if (intent) {
    console.log('Intent:', intent);
  }
});

adapter.start().catch((err) => {
  console.error('Camera not available:', err);
  // Fall back to keyboard
});
```

Stop the adapter when done:

```ts
adapter.stop();
```

## Step 5: Dispatch Events to the Chooser

The chooser is a pure state machine. You dispatch events and get a new state plus output.

```ts
import { transition, type ChooserState, type ChooserEvent } from '@planchette/core';

// Initial state
let state: ChooserState = {
  phase: 'scanning',
  groups: [],
  highlightedGroupIndex: 0,
  dwellMs: config.dwellMs,
  missedCycles: 0,
  history: [],
  chosen: null,
};

// Initialize with the candidates
const output = transition(state, { kind: 'RESET', candidates }, config);
state = output.state;

// Dispatch a DWELL_TICK
function onTick(): void {
  const output = transition(state, { kind: 'DWELL_TICK' }, config);
  state = output.state;
  if (output.kind === 'CHOSEN') {
    console.log('User chose:', output.candidate);
  }
}

// Dispatch a SELECT (from the signal processor)
function onSelect(): void {
  const output = transition(state, { kind: 'SELECT', confirmedIntentional: true }, config);
  state = output.state;
  if (output.kind === 'CHOSEN') {
    console.log('User chose:', output.candidate);
  }
}

// Dispatch an UNDO (from a long hold)
function onUndo(): void {
  const output = transition(state, { kind: 'UNDO' }, config);
  state = output.state;
  // The state reverts to scanning the previous distribution
}
```

## Step 6: Handle Chosen Candidates

When the chooser emits `CHOSEN`, apply the selection:

```ts
if (output.kind === 'CHOSEN') {
  const candidate = output.candidate;
  if (candidate.id === 'control:SPEAK') {
    // Speak the accumulated text (requires a second confirm in production)
    console.log('Speaking...');
  } else {
    // Add the candidate label to the composition
    text += candidate.label + ' ';
  }
}
```

For a yes/no/maybe board, one selection is enough. For a letter board, you accumulate multiple selections.

## Step 7: Render the Board

In React:

```tsx
import { useSyncExternalStore } from 'react';

function YesNoBoard() {
  const state = useSyncExternalStore(store.subscribe, () => store.getSnapshot());

  const highlightedGroup = state.groups[state.highlightedGroupIndex];
  const highlightedIds = new Set(highlightedGroup?.candidates.map((c) => c.id) ?? []);

  return (
    <div className="board">
      {candidates.map((c) => {
        const focused = highlightedIds.has(c.id);
        return (
          <button key={c.id} data-focus={focused ? 'in' : 'out'} onClick={() => selectSlot(c.id)}>
            {c.label}
          </button>
        );
      })}
    </div>
  );
}
```

Style the focused button with `--glow-ember` and high contrast.

## Step 8: Test Your Board

Write unit tests:

```ts
import { describe, it, expect } from 'vitest';

describe('yes/no board', () => {
  it('has unique candidate IDs', () => {
    const ids = candidates.map((c) => c.id);
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
  });

  it('scores sum to 1', () => {
    const sum = candidates.reduce((acc, c) => acc + c.score, 0);
    expect(sum).toBeCloseTo(1, 5);
  });
});
```

Write property tests with `fast-check`:

```ts
import * as fc from 'fast-check';

it('chooser does not crash for any event sequence', () => {
  fc.assert(
    fc.property(
      fc.array(fc.constantFrom('DWELL_TICK', 'SELECT', 'UNDO'), { maxLength: 20 }),
      (events) => {
        let state = initialState;
        for (const kind of events) {
          const output = transition(state, { kind } as ChooserEvent, config);
          state = output.state;
        }
        expect(state.phase).toBeDefined();
      },
    ),
  );
});
```

## Step 9: Verify Accessibility

- Run axe-core on the rendered board (zero serious or critical violations)
- Test with keyboard only (Space bar selects, no pointer needed)
- Test at 200% zoom (all targets remain accessible)
- Test in calm mode (high contrast, no motion)
- Verify 4.5:1 contrast for all text

## Summary

To build a single-switch scanning board:

1. Define your candidates with realistic scores
2. Configure the chooser (`k`, `dwellMs`, etc.)
3. Set up the TimerDriver and SignalProcessor
4. Dispatch events to the chooser and handle CHOSEN output
5. Render the board with focus states
6. Test for correctness, performance, and accessibility

The planchette skeleton handles the hard parts: probability-based partitioning, dwell timing, signal processing, and undo. You focus on the domain logic: what candidates exist, how they compose into output, and how they render.

For a full example, see `apps/seance/src/boards/voodoo.ts` (after the board-smith agent generates it).
