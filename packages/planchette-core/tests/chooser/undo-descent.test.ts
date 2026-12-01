import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { transition } from '../../src/chooser/transition.js';
import type { Candidate, ChooserConfig, ChooserState } from '../../src/chooser/types.js';

const config: ChooserConfig = {
  k: 3,
  dwellMs: 1200,
  minDwellMs: 800,
  maxDwellMs: 2400,
  dwellDecayMs: 50,
  missedCycleBoostMs: 200,
  controlFloorScore: 0.02,
  reducedMotion: false,
};

const empty: ChooserState = {
  phase: 'scanning',
  groups: [],
  highlightedGroupIndex: 0,
  dwellMs: 1200,
  missedCycles: 0,
  history: [],
  chosen: null,
};

const letters = (n: number): Candidate[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `char:${String.fromCharCode(97 + i)}`,
    kind: 'char' as const,
    label: String.fromCharCode(97 + i),
    score: 1 / n,
  }));

describe('UNDO while descending', () => {
  it('steps back up to the level the user came from, not to an older distribution', () => {
    const start = transition(empty, { kind: 'RESET', candidates: letters(26) }, config).state;
    const down = transition(start, { kind: 'SELECT', confirmedIntentional: false }, config).state;
    expect(down.phase).toBe('descending');
    const back = transition(down, { kind: 'UNDO' }, config).state;
    expect(back.phase).toBe('scanning');
    expect(back.groups).toEqual(start.groups);
  });

  it('undoing a choice returns to the top level of that distribution', () => {
    let state = transition(empty, { kind: 'RESET', candidates: letters(26) }, config).state;
    const top = state.groups;
    let chosen = false;
    for (let i = 0; i < 20 && !chosen; i++) {
      const out = transition(state, { kind: 'SELECT', confirmedIntentional: true }, config);
      state = out.state;
      chosen = out.kind === 'CHOSEN';
    }
    expect(chosen).toBe(true);
    const back = transition(state, { kind: 'UNDO' }, config).state;
    expect(back.phase).toBe('scanning');
    expect(back.groups).toEqual(top);
    expect(back.history.some((h) => h.descent === true)).toBe(false);
  });

  it('Property: any number of descents followed by as many UNDOs restores the start', () => {
    fc.assert(
      fc.property(fc.integer({ min: 4, max: 30 }), fc.integer({ min: 1, max: 3 }), (n, depth) => {
        const start = transition(empty, { kind: 'RESET', candidates: letters(n) }, config).state;
        let state = start;
        let steps = 0;
        for (let i = 0; i < depth; i++) {
          const out = transition(state, { kind: 'SELECT', confirmedIntentional: false }, config);
          if (out.kind === 'CHOSEN' || out.state.phase !== 'descending') break;
          state = out.state;
          steps++;
        }
        for (let i = 0; i < steps; i++) state = transition(state, { kind: 'UNDO' }, config).state;
        expect(state.groups).toEqual(start.groups);
        expect(state.phase).toBe('scanning');
      }),
    );
  });
});
