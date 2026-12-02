import { describe, it, expect } from 'vitest';
import { act, render } from '@testing-library/react';
import { useEngine, EngineStore } from '../src/engine/store.js';
import type { EngineState } from '../src/engine/types.js';

function createMockState(partial?: Partial<EngineState>): EngineState {
  return {
    chooser: {
      phase: 'scanning',
      groups: [],
      highlightedGroupIndex: 0,
      dwellMs: 1200,
      missedCycles: 0,
      history: [],
      chosen: null,
    },
    candidates: new Map(),
    compose: { text: '', undo: [] },
    speak: { status: 'idle', banner: null },
    history: [],
    settings: {
      version: 1,
      dwellMs: 1200,
      inputType: 'keyboard',
      switchKey: ' ',
      voiceURI: null,
      speechRate: 1.0,
      calmMode: false,
      privacyMode: true,
      ambientSound: true,
      guideVoice: true,
      quickPhrases: [],
      setupDone: false,
    },
    input: { active: 'keyboard', notice: null },
    tour: { running: false, caption: null },
    firstSelectionDone: false,
    storageAvailable: true,
    announcement: null,
    partnerUtterance: '',
    activeBoard: 'spirit',
    boardSelections: [],
    ...partial,
  };
}

describe('EngineStore', () => {
  it('notifies listeners on set', () => {
    const store = new EngineStore(createMockState());
    let callCount = 0;
    const unsubscribe = store.subscribe(() => {
      callCount++;
    });
    store.set(createMockState({ firstSelectionDone: true }));
    expect(callCount).toBe(1);
    unsubscribe();
  });

  it('does not notify if the state object is the same', () => {
    const state = createMockState();
    const store = new EngineStore(state);
    let callCount = 0;
    store.subscribe(() => {
      callCount++;
    });
    store.set(state);
    expect(callCount).toBe(0);
  });
});

describe('useEngine', () => {
  it('re-renders only when the selected slice changes', () => {
    const store = new EngineStore(createMockState());
    let renderCountA = 0;
    let renderCountB = 0;

    function ComponentA() {
      const done = useEngine(store, (s) => s.firstSelectionDone);
      renderCountA++;
      return <div>{done ? 'done' : 'not done'}</div>;
    }

    function ComponentB() {
      const text = useEngine(store, (s) => s.compose.text);
      renderCountB++;
      return <div>{text}</div>;
    }

    render(
      <>
        <ComponentA />
        <ComponentB />
      </>,
    );

    expect(renderCountA).toBe(1);
    expect(renderCountB).toBe(1);

    // Change compose.text
    act(() => {
      store.set(createMockState({ compose: { text: 'hello', undo: [] } }));
    });

    // Only ComponentB should re-render
    expect(renderCountA).toBe(1);
    expect(renderCountB).toBe(2);

    // Change firstSelectionDone
    act(() => {
      store.set(
        createMockState({ firstSelectionDone: true, compose: { text: 'hello', undo: [] } }),
      );
    });

    // Only ComponentA should re-render
    expect(renderCountA).toBe(2);
    expect(renderCountB).toBe(2);
  });
});
