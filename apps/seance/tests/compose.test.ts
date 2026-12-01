import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { applyCandidate, undoCompose, currentPrefix, displayText } from '../src/engine/compose.js';
import type { Candidate } from '@planchette/core';
import type { ComposeState } from '../src/engine/types.js';

describe('applyCandidate', () => {
  it('appends a letter', () => {
    const state: ComposeState = { text: 'hel', undo: [] };
    const c: Candidate = { id: 'char:l', kind: 'char', label: 'l', score: 0.1 };
    const result = applyCandidate(state, c);
    expect(result.text).toBe('hell');
    expect(result.undo).toEqual(['hel']);
  });

  it('appends SPACE if not already trailing', () => {
    const state: ComposeState = { text: 'hello', undo: [] };
    const c: Candidate = { id: 'control:SPACE', kind: 'control', label: 'SPACE', score: 0.1 };
    const result = applyCandidate(state, c);
    expect(result.text).toBe('hello ');
  });

  it('does not append SPACE if already trailing', () => {
    const state: ComposeState = { text: 'hello ', undo: [] };
    const c: Candidate = { id: 'control:SPACE', kind: 'control', label: 'SPACE', score: 0.1 };
    const result = applyCandidate(state, c);
    expect(result.text).toBe('hello ');
  });

  it('removes the last character on BACKSPACE', () => {
    const state: ComposeState = { text: 'hello', undo: [] };
    const c: Candidate = {
      id: 'control:BACKSPACE',
      kind: 'control',
      label: 'BACKSPACE',
      score: 0.1,
    };
    const result = applyCandidate(state, c);
    expect(result.text).toBe('hell');
  });

  it('replaces the trailing partial word with a word', () => {
    const state: ComposeState = { text: 'i wa', undo: [] };
    const c: Candidate = { id: 'word:want', kind: 'word', label: 'want', score: 0.5 };
    const result = applyCandidate(state, c);
    expect(result.text).toBe('i want ');
  });

  it('replaces a word at the start', () => {
    const state: ComposeState = { text: 'wa', undo: [] };
    const c: Candidate = { id: 'word:want', kind: 'word', label: 'want', score: 0.5 };
    const result = applyCandidate(state, c);
    expect(result.text).toBe('want ');
  });

  it('replaces the trailing partial word with a phrase', () => {
    const state: ComposeState = { text: 'i ne', undo: [] };
    const c: Candidate = {
      id: 'phrase:i need water',
      kind: 'phrase',
      label: 'i need water',
      score: 0.5,
    };
    const result = applyCandidate(state, c);
    expect(result.text).toBe('i i need water ');
  });

  it('replaces a phrase at the start', () => {
    const state: ComposeState = { text: 'ne', undo: [] };
    const c: Candidate = { id: 'quick:0', kind: 'phrase', label: 'i need water', score: 0.5 };
    const result = applyCandidate(state, c);
    expect(result.text).toBe('i need water ');
  });

  it('caps undo stack at 50', () => {
    let state: ComposeState = { text: '', undo: [] };
    for (let i = 0; i < 60; i++) {
      const c: Candidate = { id: 'char:a', kind: 'char', label: 'a', score: 0.1 };
      state = applyCandidate(state, c);
    }
    expect(state.undo.length).toBe(50);
  });
});

describe('undoCompose', () => {
  it('restores the last text from undo', () => {
    const state: ComposeState = { text: 'hello', undo: ['hel', 'hell'] };
    const result = undoCompose(state);
    expect(result.text).toBe('hell');
    expect(result.undo).toEqual(['hel']);
  });

  it('is a no-op when undo is empty', () => {
    const state: ComposeState = { text: 'hello', undo: [] };
    const result = undoCompose(state);
    expect(result).toEqual(state);
  });
});

describe('currentPrefix', () => {
  it('returns the trailing partial word lowercased', () => {
    expect(currentPrefix('i wa')).toBe('wa');
    expect(currentPrefix('hello wo')).toBe('wo');
  });

  it('returns the whole text when no space', () => {
    expect(currentPrefix('hello')).toBe('hello');
  });

  it('returns empty when trailing space', () => {
    expect(currentPrefix('hello ')).toBe('');
  });
});

describe('displayText', () => {
  it('capitalizes the first letter', () => {
    expect(displayText('hello')).toBe('Hello');
    expect(displayText('i need water')).toBe('I need water');
  });

  it('returns empty for empty', () => {
    expect(displayText('')).toBe('');
  });
});

describe('Property: P-SEA-6 (compose undo round-trip)', () => {
  const nonSpeakCandidateArb = fc.oneof(
    fc.record({
      id: fc.string(),
      kind: fc.constant('char' as const),
      label: fc.string({ unit: 'grapheme', minLength: 1, maxLength: 1 }),
      score: fc.double({ min: 0, max: 1 }),
    }),
    fc.record({
      id: fc.constant('control:SPACE'),
      kind: fc.constant('control' as const),
      label: fc.constant('SPACE'),
      score: fc.double({ min: 0, max: 1 }),
    }),
    fc.record({
      id: fc.constant('control:BACKSPACE'),
      kind: fc.constant('control' as const),
      label: fc.constant('BACKSPACE'),
      score: fc.double({ min: 0, max: 1 }),
    }),
    fc.record({
      id: fc.string(),
      kind: fc.constant('word' as const),
      label: fc.string({ minLength: 1 }),
      score: fc.double({ min: 0, max: 1 }),
    }),
    fc.record({
      id: fc.string(),
      kind: fc.constant('phrase' as const),
      label: fc.string({ minLength: 1 }),
      score: fc.double({ min: 0, max: 1 }),
    }),
  );

  it('restores the original text after applying and undoing', () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.array(nonSpeakCandidateArb, { minLength: 1, maxLength: 20 }),
        (startText, candidates) => {
          let state: ComposeState = { text: startText, undo: [] };
          for (const c of candidates) {
            state = applyCandidate(state, c);
          }
          for (let i = 0; i < candidates.length; i++) {
            state = undoCompose(state);
          }
          expect(state.text).toBe(startText);
        },
      ),
    );
  });
});
