import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Board } from '../src/board/Board.js';
import { EngineProvider } from '../src/engine/context.js';
import { SeanceEngine, type EngineDeps } from '../src/engine/SeanceEngine.js';
import type { Candidate, Predictor, SignalAdapter } from '@planchette/core';
import type { SettingsStorage } from '../src/engine/settings.js';
import type { Settings } from '../src/engine/types.js';

class StubPredictor implements Predictor {
  predict(): Promise<Candidate[]> {
    return Promise.resolve([]);
  }
}

class StubStorage implements SettingsStorage {
  available = true;
  data: Settings | null = null;
  load(): Settings | null {
    return this.data;
  }
  save(s: Settings): void {
    this.data = s;
  }
}

class StubAdapter implements SignalAdapter {
  readonly source = 'keyboard' as const;
  start(): Promise<void> {
    return Promise.resolve();
  }
  stop(): void {}
  onSample(): void {}
  onError(): void {}
}

function createTestEngine(): SeanceEngine {
  const deps: EngineDeps = {
    predictor: new StubPredictor(),
    speaker: { available: true, voices: () => [], speak: vi.fn(() => Promise.resolve()) },
    storage: new StubStorage(),
    createAdapter: () => new StubAdapter(),
    now: () => Date.now(),
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: (id) => {
      window.clearTimeout(id);
    },
  };
  return new SeanceEngine(deps);
}

function stubResizeObserver(): void {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
}

function restoreResizeObserver(): void {
  vi.unstubAllGlobals();
}

beforeEach(() => {
  stubResizeObserver();
});

afterEach(() => {
  restoreResizeObserver();
});

describe('Board', () => {
  it('renders every letter A to Z and every control as a button with an accessible name', () => {
    const engine = createTestEngine();
    const selectSlot = vi.fn();

    render(
      <EngineProvider store={engine.store}>
        <Board onSelectSlot={selectSlot} />
      </EngineProvider>,
    );

    // Check letters a-z
    for (let i = 0; i < 26; i++) {
      const letter = String.fromCharCode(97 + i); // 'a' + i
      expect(
        screen.getByRole('button', { name: new RegExp(`^${letter}$`, 'i') }),
      ).toBeInTheDocument();
    }

    // Check controls
    expect(screen.getByRole('button', { name: 'GOODBYE' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'SPACE' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'BACK' })).toBeInTheDocument();
  });

  it('applies data-focus to slots in the highlighted group', () => {
    const engine = createTestEngine();
    const selectSlot = vi.fn();

    render(
      <EngineProvider store={engine.store}>
        <Board onSelectSlot={selectSlot} />
      </EngineProvider>,
    );

    // After engine creates the initial distribution, the chooser has groups and a highlighted group
    // The letters in the highlighted group should have data-focus="true"
    const state = engine.store.getSnapshot();
    if (state.chooser.groups.length > 0) {
      const highlightedGroup = state.chooser.groups[state.chooser.highlightedGroupIndex];
      if (highlightedGroup) {
        for (const c of highlightedGroup.candidates) {
          const candidate = state.candidates.get(c.id);
          if (candidate && candidate.kind === 'char') {
            const button = screen.getByRole('button', { name: candidate.label });
            expect(button.getAttribute('data-focus')).toBe('true');
          }
        }
      }
    }
  });

  it('calls selectSlot with the candidate id when a slot is clicked', () => {
    const engine = createTestEngine();
    const selectSlot = vi.fn();

    render(
      <EngineProvider store={engine.store}>
        <Board onSelectSlot={selectSlot} />
      </EngineProvider>,
    );

    const aButton = screen.getByRole('button', { name: /^a$/i });
    aButton.click();

    expect(selectSlot).toHaveBeenCalledWith('char:a');
  });

  it('hides the ornament in calm mode', () => {
    const engine = createTestEngine();
    engine.setSettings({ calmMode: true });
    const selectSlot = vi.fn();

    const { container } = render(
      <EngineProvider store={engine.store}>
        <Board onSelectSlot={selectSlot} />
      </EngineProvider>,
    );

    // Ornament is absent in calm mode
    // In calm mode, there should be no ornament with class matching "ornament"
    const ornamentElement = container.querySelector('[class*="ornament"]');
    expect(ornamentElement).toBeNull();
  });

  it('shows the ornament in normal mode', () => {
    const engine = createTestEngine();
    engine.setSettings({ calmMode: false });
    const selectSlot = vi.fn();

    const { container } = render(
      <EngineProvider store={engine.store}>
        <Board onSelectSlot={selectSlot} />
      </EngineProvider>,
    );

    // The ornament should be present and aria-hidden
    const ornamentElement = container.querySelector('[class*="ornament"]');
    expect(ornamentElement).not.toBeNull();
    expect(ornamentElement?.getAttribute('aria-hidden')).toBe('true');
  });
});
