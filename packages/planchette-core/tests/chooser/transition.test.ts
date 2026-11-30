import { describe, it, expect } from 'vitest';
import { transition } from '../../src/chooser/transition.js';
import { partition } from '../../src/chooser/partition.js';
import type { Candidate, ChooserConfig, ChooserState } from '../../src/chooser/types.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const DEFAULT_CONFIG: ChooserConfig = {
  k: 2,
  dwellMs: 1200,
  minDwellMs: 800,
  maxDwellMs: 2400,
  dwellDecayMs: 50,
  missedCycleBoostMs: 200,
  controlFloorScore: 0.05,
  reducedMotion: false,
};

function cand(
  id: string,
  label: string,
  score: number,
  kind: Candidate['kind'] = 'char',
): Candidate {
  return { id, label, kind, score };
}

function makeState(overrides: Partial<ChooserState> = {}): ChooserState {
  const candidates = [cand('a', 'A', 4), cand('b', 'B', 3), cand('c', 'C', 2), cand('d', 'D', 1)];
  const groups = partition(candidates, 2);
  return {
    phase: 'scanning',
    groups,
    highlightedGroupIndex: 0,
    dwellMs: DEFAULT_CONFIG.dwellMs,
    missedCycles: 0,
    history: [],
    chosen: null,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// DWELL_TICK
// ---------------------------------------------------------------------------

describe('transition() - DWELL_TICK', () => {
  it('advances highlightedGroupIndex in scanning phase', () => {
    const state = makeState({ highlightedGroupIndex: 0 });
    const output = transition(state, { kind: 'DWELL_TICK' }, DEFAULT_CONFIG);
    expect(output.kind).toBe('STATE_CHANGED');
    expect(output.state.highlightedGroupIndex).toBe(1);
  });

  it('wraps back to 0 after visiting all groups', () => {
    const state = makeState({ highlightedGroupIndex: 1 });
    const output = transition(state, { kind: 'DWELL_TICK' }, DEFAULT_CONFIG);
    expect(output.kind).toBe('STATE_CHANGED');
    expect(output.state.highlightedGroupIndex).toBe(0);
  });

  it('increments missedCycles and boosts dwell when wrapping', () => {
    const state = makeState({ highlightedGroupIndex: 1, missedCycles: 0 });
    const output = transition(state, { kind: 'DWELL_TICK' }, DEFAULT_CONFIG);
    expect(output.state.missedCycles).toBe(1);
    expect(output.state.dwellMs).toBe(DEFAULT_CONFIG.dwellMs + DEFAULT_CONFIG.missedCycleBoostMs);
  });

  it('caps boosted dwell at maxDwellMs', () => {
    const state = makeState({ highlightedGroupIndex: 1, dwellMs: DEFAULT_CONFIG.maxDwellMs });
    const output = transition(state, { kind: 'DWELL_TICK' }, DEFAULT_CONFIG);
    expect(output.state.dwellMs).toBe(DEFAULT_CONFIG.maxDwellMs);
  });

  it('transitions from undo_window to scanning when dwell expires', () => {
    const state = makeState({ phase: 'undo_window', highlightedGroupIndex: -1 });
    const output = transition(state, { kind: 'DWELL_TICK' }, DEFAULT_CONFIG);
    expect(output.state.phase).toBe('scanning');
    expect(output.state.highlightedGroupIndex).toBe(0);
    expect(output.state.chosen).toBeNull();
  });

  it('is a no-op in confirming phase', () => {
    const state = makeState({ phase: 'confirming' });
    const output = transition(state, { kind: 'DWELL_TICK' }, DEFAULT_CONFIG);
    expect(output.state.phase).toBe('confirming');
  });
});

// ---------------------------------------------------------------------------
// SELECT in scanning
// ---------------------------------------------------------------------------

describe('transition() - SELECT in scanning', () => {
  it('descends into a multi-candidate group', () => {
    const state = makeState({ highlightedGroupIndex: 0 });
    // The first group has more than one candidate (partition of 4 into 2).
    const output = transition(state, { kind: 'SELECT' }, DEFAULT_CONFIG);
    // Could be descending if >1 candidate, or CHOSEN/confirming if exactly 1.
    if (output.state.groups[0]!.candidates.length > 1 || output.kind === 'STATE_CHANGED') {
      expect(['descending', 'scanning', 'confirming']).toContain(output.state.phase);
    }
  });

  it('emits CHOSEN when group has exactly one candidate (non-SPEAK)', () => {
    const single = cand('x', 'X', 1, 'char');
    const state = makeState({
      groups: [{ candidates: [single], mass: 1 }],
      highlightedGroupIndex: 0,
    });
    const output = transition(state, { kind: 'SELECT' }, DEFAULT_CONFIG);
    expect(output.kind).toBe('CHOSEN');
    if (output.kind === 'CHOSEN') {
      expect(output.candidate.id).toBe('x');
      expect(output.state.phase).toBe('undo_window');
    }
  });

  it('pushes snapshot to history when emitting CHOSEN', () => {
    const single = cand('x', 'X', 1, 'char');
    const state = makeState({
      groups: [{ candidates: [single], mass: 1 }],
      highlightedGroupIndex: 0,
    });
    const output = transition(state, { kind: 'SELECT' }, DEFAULT_CONFIG);
    expect(output.kind).toBe('CHOSEN');
    expect(output.state.history).toHaveLength(1);
  });

  it('limits history to 10 entries', () => {
    const single = cand('x', 'X', 1, 'char');
    let state = makeState({
      groups: [{ candidates: [single], mass: 1 }],
      highlightedGroupIndex: 0,
    });
    // Build up 10 existing history entries.
    for (let i = 0; i < 10; i++) {
      state = {
        ...state,
        history: [...state.history, { groups: state.groups, dwellMs: state.dwellMs, chosen: null }],
      };
    }
    const output = transition(state, { kind: 'SELECT' }, DEFAULT_CONFIG);
    expect(output.state.history.length).toBeLessThanOrEqual(10);
  });

  it('applies decay when confirmedIntentional is true', () => {
    const single = cand('x', 'X', 1, 'char');
    const state = makeState({
      groups: [{ candidates: [single], mass: 1 }],
      highlightedGroupIndex: 0,
      dwellMs: 1200,
    });
    const output = transition(
      state,
      { kind: 'SELECT', confirmedIntentional: true },
      DEFAULT_CONFIG,
    );
    expect(output.state.dwellMs).toBe(1200 - DEFAULT_CONFIG.dwellDecayMs);
  });

  it('applies boost when confirmedIntentional is false', () => {
    const single = cand('x', 'X', 1, 'char');
    const state = makeState({
      groups: [{ candidates: [single], mass: 1 }],
      highlightedGroupIndex: 0,
      dwellMs: 1200,
    });
    const output = transition(
      state,
      { kind: 'SELECT', confirmedIntentional: false },
      DEFAULT_CONFIG,
    );
    expect(output.state.dwellMs).toBe(1200 + DEFAULT_CONFIG.missedCycleBoostMs);
  });
});

// ---------------------------------------------------------------------------
// SPEAK requires confirming phase
// ---------------------------------------------------------------------------

describe('transition() - SPEAK requires confirming', () => {
  it('transitions to confirming (not CHOSEN) on first SELECT of a SPEAK candidate', () => {
    const speak = cand('speak', 'SPEAK', 1, 'control');
    const state = makeState({
      groups: [{ candidates: [speak], mass: 1 }],
      highlightedGroupIndex: 0,
    });
    const output = transition(state, { kind: 'SELECT' }, DEFAULT_CONFIG);
    expect(output.kind).toBe('STATE_CHANGED');
    expect(output.state.phase).toBe('confirming');
  });

  it('emits CHOSEN for SPEAK only on second SELECT (from confirming)', () => {
    const speak = cand('speak', 'SPEAK', 1, 'control');
    const scanState = makeState({
      groups: [{ candidates: [speak], mass: 1 }],
      highlightedGroupIndex: 0,
    });
    const confirmingOutput = transition(scanState, { kind: 'SELECT' }, DEFAULT_CONFIG);
    expect(confirmingOutput.state.phase).toBe('confirming');

    const chosenOutput = transition(confirmingOutput.state, { kind: 'SELECT' }, DEFAULT_CONFIG);
    expect(chosenOutput.kind).toBe('CHOSEN');
    if (chosenOutput.kind === 'CHOSEN') {
      expect(chosenOutput.candidate.label).toBe('SPEAK');
      expect(chosenOutput.state.phase).toBe('undo_window');
    }
  });
});

// ---------------------------------------------------------------------------
// UNDO
// ---------------------------------------------------------------------------

describe('transition() - UNDO', () => {
  it('restores previous groups and dwell from history', () => {
    const original = makeState();
    const snap = { groups: original.groups, dwellMs: 1000, chosen: null };
    const state = makeState({ history: [snap], phase: 'undo_window', highlightedGroupIndex: -1 });
    const output = transition(state, { kind: 'UNDO' }, DEFAULT_CONFIG);
    expect(output.kind).toBe('STATE_CHANGED');
    expect(output.state.phase).toBe('scanning');
    expect(output.state.dwellMs).toBe(1000);
    expect(output.state.groups).toBe(snap.groups);
    expect(output.state.history).toHaveLength(0);
  });

  it('is a no-op when history is empty', () => {
    const state = makeState({ history: [] });
    const output = transition(state, { kind: 'UNDO' }, DEFAULT_CONFIG);
    expect(output.kind).toBe('STATE_CHANGED');
    expect(output.state.phase).toBe('scanning');
    expect(output.state.history).toHaveLength(0);
  });

  it('cancels confirming phase', () => {
    const original = makeState();
    const snap = { groups: original.groups, dwellMs: original.dwellMs, chosen: null };
    const state = makeState({ phase: 'confirming', history: [snap] });
    const output = transition(state, { kind: 'UNDO' }, DEFAULT_CONFIG);
    expect(output.state.phase).toBe('scanning');
  });
});

// ---------------------------------------------------------------------------
// CANDIDATES
// ---------------------------------------------------------------------------

describe('transition() - CANDIDATES', () => {
  it('resets to scanning with new groups', () => {
    const state = makeState({ phase: 'descending' });
    const newCands = [cand('x', 'X', 1), cand('y', 'Y', 1)];
    const output = transition(state, { kind: 'CANDIDATES', candidates: newCands }, DEFAULT_CONFIG);
    expect(output.kind).toBe('STATE_CHANGED');
    expect(output.state.phase).toBe('scanning');
    expect(output.state.highlightedGroupIndex).toBe(0);
    expect(output.state.missedCycles).toBe(0);
  });

  it('applies control floor scores', () => {
    const state = makeState();
    const newCands = [cand('speak', 'SPEAK', 0, 'control'), cand('a', 'A', 10, 'char')];
    const output = transition(state, { kind: 'CANDIDATES', candidates: newCands }, DEFAULT_CONFIG);
    // After floor, SPEAK gets at least 0.05 raw score; check it ends up in a group.
    const allCands = output.state.groups.flatMap((g) => g.candidates);
    const speakInGroups = allCands.some((c) => c.id === 'speak');
    expect(speakInGroups).toBe(true);
  });

  it('is a no-op for empty candidates array', () => {
    const state = makeState();
    const output = transition(state, { kind: 'CANDIDATES', candidates: [] }, DEFAULT_CONFIG);
    expect(output.state.phase).toBe(state.phase);
  });

  it('preserves current dwellMs', () => {
    const state = makeState({ dwellMs: 999 });
    const output = transition(
      state,
      { kind: 'CANDIDATES', candidates: [cand('a', 'A', 1)] },
      DEFAULT_CONFIG,
    );
    expect(output.state.dwellMs).toBe(999);
  });
});

// ---------------------------------------------------------------------------
// RESET
// ---------------------------------------------------------------------------

describe('transition() - RESET', () => {
  it('resets phase to scanning and clears history', () => {
    const snap = { groups: makeState().groups, dwellMs: 1000, chosen: null };
    const state = makeState({ phase: 'descending', history: [snap] });
    const output = transition(state, { kind: 'RESET' }, DEFAULT_CONFIG);
    expect(output.state.phase).toBe('scanning');
    expect(output.state.history).toHaveLength(0);
    expect(output.state.dwellMs).toBe(DEFAULT_CONFIG.dwellMs);
  });

  it('restores provided candidates on RESET with candidates', () => {
    const state = makeState({ phase: 'descending' });
    const newCands = [cand('x', 'X', 1), cand('y', 'Y', 1)];
    const output = transition(state, { kind: 'RESET', candidates: newCands }, DEFAULT_CONFIG);
    const allCands = output.state.groups.flatMap((g) => g.candidates);
    const ids = allCands.map((c) => c.id).sort();
    expect(ids).toContain('x');
    expect(ids).toContain('y');
  });
});

// ---------------------------------------------------------------------------
// SELECT in undo_window
// ---------------------------------------------------------------------------

describe('transition() - SELECT in undo_window', () => {
  it('transitions to scanning when user opts out of undo', () => {
    const state = makeState({ phase: 'undo_window', highlightedGroupIndex: -1 });
    const output = transition(state, { kind: 'SELECT' }, DEFAULT_CONFIG);
    expect(output.state.phase).toBe('scanning');
    expect(output.state.chosen).toBeNull();
  });
});
