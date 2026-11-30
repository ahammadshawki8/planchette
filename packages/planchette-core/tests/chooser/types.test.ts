// Compile-only test: verifies that every exported type from types.ts resolves.
// No runtime assertions needed; TypeScript errors here indicate a broken export.
import type {
  Candidate,
  CandidateGroup,
  CandidateKind,
  ChooserConfig,
  ChooserEvent,
  ChooserEventKind,
  ChooserOutput,
  ChooserPhase,
  ChooserSnapshot,
  ChooserState,
} from '../../src/chooser/types.js';
import { describe, it, expectTypeOf } from 'vitest';

describe('chooser types (compile-only)', () => {
  it('CandidateKind covers all four variants', () => {
    const kinds: CandidateKind[] = ['char', 'word', 'phrase', 'control'];
    expectTypeOf(kinds).toMatchTypeOf<CandidateKind[]>();
  });

  it('Candidate has id, label, kind, score', () => {
    const c: Candidate = { id: 'x', label: 'X', kind: 'char', score: 1 };
    expectTypeOf(c).toMatchTypeOf<Candidate>();
  });

  it('CandidateGroup has candidates array and mass', () => {
    const g: CandidateGroup = { candidates: [], mass: 0 };
    expectTypeOf(g).toMatchTypeOf<CandidateGroup>();
  });

  it('ChooserPhase covers all five variants', () => {
    const phases: ChooserPhase[] = [
      'scanning',
      'descending',
      'confirming',
      'undo_window',
      'chosen',
    ];
    expectTypeOf(phases).toMatchTypeOf<ChooserPhase[]>();
  });

  it('ChooserState has all required fields', () => {
    const s: ChooserState = {
      phase: 'scanning',
      groups: [],
      highlightedGroupIndex: 0,
      dwellMs: 1200,
      missedCycles: 0,
      history: [],
      chosen: null,
    };
    expectTypeOf(s).toMatchTypeOf<ChooserState>();
  });

  it('ChooserSnapshot has groups, dwellMs, chosen', () => {
    const snap: ChooserSnapshot = { groups: [], dwellMs: 1200, chosen: null };
    expectTypeOf(snap).toMatchTypeOf<ChooserSnapshot>();
  });

  it('ChooserEventKind covers all five variants', () => {
    const kinds: ChooserEventKind[] = ['DWELL_TICK', 'SELECT', 'UNDO', 'RESET', 'CANDIDATES'];
    expectTypeOf(kinds).toMatchTypeOf<ChooserEventKind[]>();
  });

  it('ChooserEvent has kind and optional fields', () => {
    const e: ChooserEvent = { kind: 'DWELL_TICK' };
    expectTypeOf(e).toMatchTypeOf<ChooserEvent>();
  });

  it('ChooserConfig has all required config fields', () => {
    const cfg: ChooserConfig = {
      k: 2,
      dwellMs: 1200,
      minDwellMs: 800,
      maxDwellMs: 2400,
      dwellDecayMs: 50,
      missedCycleBoostMs: 200,
      controlFloorScore: 0.05,
      reducedMotion: false,
    };
    expectTypeOf(cfg).toMatchTypeOf<ChooserConfig>();
  });

  it('ChooserOutput is a discriminated union', () => {
    const o1: ChooserOutput = {
      kind: 'STATE_CHANGED',
      state: {
        phase: 'scanning',
        groups: [],
        highlightedGroupIndex: 0,
        dwellMs: 1200,
        missedCycles: 0,
        history: [],
        chosen: null,
      },
    };
    expectTypeOf(o1).toMatchTypeOf<ChooserOutput>();
  });
});
