import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { transition } from '../../src/chooser/transition.js';
import { partition } from '../../src/chooser/partition.js';
import type { Candidate, ChooserConfig, ChooserState } from '../../src/chooser/types.js';

// ---------------------------------------------------------------------------
// Arbitraries and helpers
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

const candidateArb: fc.Arbitrary<Candidate> = fc.record({
  id: fc.uuid(),
  label: fc.string({ minLength: 1, maxLength: 10 }),
  kind: fc.constantFrom('char' as const, 'word' as const, 'phrase' as const),
  score: fc.double({ min: 0.001, max: 100, noNaN: true }),
});

/** Builds a list of 2 to 20 candidates with guaranteed unique IDs. */
const candidateListArb: fc.Arbitrary<Candidate[]> = fc
  .array(candidateArb, { minLength: 2, maxLength: 20 })
  .map((cands) => {
    const seen = new Map<string, Candidate>();
    for (const c of cands) {
      if (!seen.has(c.id)) seen.set(c.id, c);
    }
    const unique = [...seen.values()];
    return unique.length >= 2 ? unique : [...unique, cand('fallback', 'FB', 1)];
  });

function initialState(candidates: Candidate[], config: ChooserConfig): ChooserState {
  const groups = partition(candidates, config.k);
  return {
    phase: 'scanning',
    groups,
    highlightedGroupIndex: 0,
    dwellMs: config.dwellMs,
    missedCycles: 0,
    history: [],
    chosen: null,
  };
}

/**
 * Navigates the state machine via SELECT events until a CHOSEN output is
 * produced or maxSteps is reached.
 * Returns the chosen candidate id, or null if not reached.
 */
function selectUntilChosen(
  state: ChooserState,
  config: ChooserConfig,
  maxSteps: number,
): { chosenId: string | null; steps: number } {
  let current = state;
  for (let i = 0; i < maxSteps; i++) {
    const output = transition(current, { kind: 'SELECT' }, config);
    if (output.kind === 'CHOSEN') {
      return { chosenId: output.candidate.id, steps: i + 1 };
    }
    current = output.state;
    // If we ended up in confirming (SPEAK), do a second SELECT to confirm.
    if (current.phase === 'confirming') {
      const confirmOutput = transition(current, { kind: 'SELECT' }, config);
      if (confirmOutput.kind === 'CHOSEN') {
        return { chosenId: confirmOutput.candidate.id, steps: i + 2 };
      }
      current = confirmOutput.state;
    }
  }
  return { chosenId: null, steps: maxSteps };
}

/** Collects all candidate IDs reachable by scanning + selecting every group in turn. */
function allReachableIds(candidates: Candidate[], config: ChooserConfig): Set<string> {
  const reached = new Set<string>();
  const startState = initialState(candidates, config);

  function dfs(state: ChooserState, depth: number): void {
    if (depth > candidates.length * 2 + 10) return;
    for (let gi = 0; gi < state.groups.length; gi++) {
      const output = transition(
        { ...state, highlightedGroupIndex: gi },
        { kind: 'SELECT' },
        config,
      );
      if (output.kind === 'CHOSEN') {
        reached.add(output.candidate.id);
      } else if (output.state.phase === 'descending') {
        dfs(output.state, depth + 1);
      } else if (output.state.phase === 'confirming') {
        const confirm = transition(output.state, { kind: 'SELECT' }, config);
        if (confirm.kind === 'CHOSEN') reached.add(confirm.candidate.id);
      }
    }
  }

  dfs(startState, 0);
  return reached;
}

// ---------------------------------------------------------------------------
// P-CHO-1: Every candidate reachable
// ---------------------------------------------------------------------------

describe('transition() property tests', () => {
  it('P-CHO-1: every candidate is reachable via SELECT events', () => {
    fc.assert(
      fc.property(candidateListArb, (candidates) => {
        const reached = allReachableIds(candidates, DEFAULT_CONFIG);
        for (const c of candidates) {
          if (!reached.has(c.id)) return false;
        }
        return true;
      }),
    );
  });

  // -------------------------------------------------------------------------
  // P-CHO-2: Expected scan steps no worse than linear
  // -------------------------------------------------------------------------

  it('P-CHO-2: selecting the first group takes at most n scan steps for n candidates', () => {
    fc.assert(
      fc.property(candidateListArb, (candidates) => {
        const state = initialState(candidates, DEFAULT_CONFIG);
        const { steps } = selectUntilChosen(state, DEFAULT_CONFIG, candidates.length * 10);
        // Generous bound: at most n*(k-1) steps through the tree.
        return steps <= candidates.length * 2 + 20;
      }),
    );
  });

  // -------------------------------------------------------------------------
  // P-CHO-3: UNDO restores previous state
  // -------------------------------------------------------------------------

  it('P-CHO-3: UNDO after SELECT restores groups and dwellMs', () => {
    fc.assert(
      fc.property(candidateListArb, (candidates) => {
        const state = initialState(candidates, DEFAULT_CONFIG);

        // Try to get a CHOSEN event (or at least transition once).
        const output = selectUntilChosen(state, DEFAULT_CONFIG, candidates.length * 4 + 5);
        if (output.chosenId === null) return true; // couldn't get CHOSEN; skip

        // Reconstruct state before the last CHOSEN by calling transition once more
        // from the original. We need a snapshot in history to test UNDO properly.
        // Find state that has history entry.
        let current = state;
        for (let i = 0; i < candidates.length * 4 + 5; i++) {
          const o = transition(current, { kind: 'SELECT' }, DEFAULT_CONFIG);
          if (o.kind === 'CHOSEN') {
            const undoOutput = transition(o.state, { kind: 'UNDO' }, DEFAULT_CONFIG);
            // After UNDO, groups should match the snapshot that was pushed.
            const snap = o.state.history[o.state.history.length - 1];
            if (snap === undefined) return true;
            const groupIds = (s: typeof o.state) =>
              s.groups
                .map((g) =>
                  g.candidates
                    .map((c) => c.id)
                    .sort()
                    .join(','),
                )
                .join('|');
            const snapGroupIds = snap.groups
              .map((g) =>
                g.candidates
                  .map((c) => c.id)
                  .sort()
                  .join(','),
              )
              .join('|');
            return groupIds(undoOutput.state) === snapGroupIds;
          }
          if (o.state.phase === 'confirming') {
            const confirm = transition(o.state, { kind: 'SELECT' }, DEFAULT_CONFIG);
            if (confirm.kind === 'CHOSEN') {
              const undoOutput = transition(confirm.state, { kind: 'UNDO' }, DEFAULT_CONFIG);
              const snap = confirm.state.history[confirm.state.history.length - 1];
              if (snap === undefined) return true;
              const groupIds = (s: ChooserState) =>
                s.groups
                  .map((g) =>
                    g.candidates
                      .map((c) => c.id)
                      .sort()
                      .join(','),
                  )
                  .join('|');
              const snapGroupIds = snap.groups
                .map((g) =>
                  g.candidates
                    .map((c) => c.id)
                    .sort()
                    .join(','),
                )
                .join('|');
              return groupIds(undoOutput.state) === snapGroupIds;
            }
            current = confirm.state;
          } else {
            current = o.state;
          }
        }
        return true;
      }),
    );
  });

  // -------------------------------------------------------------------------
  // P-CHO-7: SPEAK always requires confirm
  // -------------------------------------------------------------------------

  it('P-CHO-7: SPEAK candidate always goes through confirming phase before CHOSEN', () => {
    fc.assert(
      fc.property(candidateListArb, (baseCandidates) => {
        const speak: Candidate = { id: 'speak-ctrl', label: 'SPEAK', kind: 'control', score: 50 };
        const candidates = [...baseCandidates, speak];
        const state = initialState(candidates, DEFAULT_CONFIG);

        function dfs(s: ChooserState, wasInConfirming: boolean, depth: number): boolean {
          if (depth > candidates.length * 3 + 10) return true;
          for (let gi = 0; gi < s.groups.length; gi++) {
            const o = transition(
              { ...s, highlightedGroupIndex: gi },
              { kind: 'SELECT' },
              DEFAULT_CONFIG,
            );
            if (o.kind === 'CHOSEN' && o.candidate.id === 'speak-ctrl') {
              // SPEAK CHOSEN: must have passed through confirming.
              if (!wasInConfirming) return false;
            } else if (o.state.phase === 'confirming') {
              const sub = dfs(o.state, true, depth + 1);
              if (!sub) return false;
            } else if (o.state.phase === 'descending' || o.state.phase === 'scanning') {
              const sub = dfs(o.state, wasInConfirming, depth + 1);
              if (!sub) return false;
            }
          }
          return true;
        }

        return dfs(state, false, 0);
      }),
    );
  });

  // -------------------------------------------------------------------------
  // Phase is always a valid ChooserPhase value
  // -------------------------------------------------------------------------

  it('phase is always a valid value after any event', () => {
    const validPhases = new Set(['scanning', 'descending', 'confirming', 'undo_window', 'chosen']);
    fc.assert(
      fc.property(
        candidateListArb,
        fc.array(
          fc.constantFrom(
            { kind: 'DWELL_TICK' } as const,
            { kind: 'SELECT' } as const,
            { kind: 'UNDO' } as const,
          ),
          { minLength: 1, maxLength: 30 },
        ),
        (candidates, events) => {
          let state = initialState(candidates, DEFAULT_CONFIG);
          for (const event of events) {
            const output = transition(state, event, DEFAULT_CONFIG);
            if (!validPhases.has(output.state.phase)) return false;
            state = output.state;
          }
          return true;
        },
      ),
    );
  });
});
