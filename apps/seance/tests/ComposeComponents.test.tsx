import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ComposeBar } from '../src/compose/ComposeBar.js';
import { SpokenBanner } from '../src/compose/SpokenBanner.js';
import { History } from '../src/compose/History.js';
import { LiveRegion } from '../src/compose/LiveRegion.js';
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

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('ComposeBar', () => {
  it('shows "Select again to speak" when confirming', () => {
    const engine = createTestEngine();
    engine.selectSlot('char:h');
    engine.selectSlot('control:SPEAK');

    render(
      <EngineProvider store={engine.store}>
        <ComposeBar />
      </EngineProvider>,
    );

    expect(screen.getByText('Select again to speak')).toBeInTheDocument();
  });

  it('shows the composed text', () => {
    const engine = createTestEngine();
    engine.selectSlot('char:h');
    engine.selectSlot('char:i');

    render(
      <EngineProvider store={engine.store}>
        <ComposeBar />
      </EngineProvider>,
    );

    expect(screen.getByText(/Hi/i)).toBeInTheDocument();
  });

  it('on the Pain map, shows the sentence the choices compose so far', () => {
    const engine = createTestEngine();
    engine.setBoard('voodoo');
    engine.selectSlot('body:chest');
    engine.selectSlot('level:7');

    render(
      <EngineProvider store={engine.store}>
        <ComposeBar />
      </EngineProvider>,
    );

    expect(screen.queryByText('Your message')).not.toBeInTheDocument();
    expect(screen.getAllByText(/chest/i).length).toBeGreaterThan(0);
  });
});

describe('SpokenBanner', () => {
  it('shows the spoken line and hides after 6 s', () => {
    const engine = createTestEngine();
    engine.selectSlot('char:h');
    engine.selectSlot('char:i');
    engine.selectSlot('control:SPEAK');
    engine.selectSlot('control:SPEAK');

    const { rerender } = render(
      <EngineProvider store={engine.store}>
        <SpokenBanner />
      </EngineProvider>,
    );

    expect(screen.getByText('Hi')).toBeInTheDocument();

    // Advance time by 5 s: banner should still be visible
    vi.advanceTimersByTime(5000);
    rerender(
      <EngineProvider store={engine.store}>
        <SpokenBanner />
      </EngineProvider>,
    );
    expect(screen.queryByText('Hi')).toBeInTheDocument();

    // Advance time by another 2 s (total 7 s): banner should be gone
    vi.advanceTimersByTime(2000);
    rerender(
      <EngineProvider store={engine.store}>
        <SpokenBanner />
      </EngineProvider>,
    );
    expect(screen.queryByText('Hi')).not.toBeInTheDocument();
  });

  it('does not render when banner is null', () => {
    const engine = createTestEngine();

    const { container } = render(
      <EngineProvider store={engine.store}>
        <SpokenBanner />
      </EngineProvider>,
    );

    expect(container.firstChild).toBeNull();
  });
});

describe('History', () => {
  it('shows "Spoken lines will appear here." when empty', () => {
    const engine = createTestEngine();

    render(
      <EngineProvider store={engine.store}>
        <History />
      </EngineProvider>,
    );

    expect(screen.getByText('Spoken lines will appear here.')).toBeInTheDocument();
  });

  it('shows spoken lines in the history', () => {
    const engine = createTestEngine();
    engine.selectSlot('char:h');
    engine.selectSlot('char:i');
    engine.selectSlot('control:SPEAK');
    engine.selectSlot('control:SPEAK');

    render(
      <EngineProvider store={engine.store}>
        <History />
      </EngineProvider>,
    );

    expect(screen.getByText('Hi')).toBeInTheDocument();
  });
});

describe('LiveRegion', () => {
  it('renders announcement text and changes when seq changes', () => {
    const engine = createTestEngine();

    const { rerender } = render(
      <EngineProvider store={engine.store}>
        <LiveRegion />
      </EngineProvider>,
    );

    // Initially, announcement is null
    const liveRegion = screen.getByRole('status');
    expect(liveRegion.textContent).toBe('');

    // Select a letter
    engine.selectSlot('char:a');

    rerender(
      <EngineProvider store={engine.store}>
        <LiveRegion />
      </EngineProvider>,
    );

    const state = engine.store.getSnapshot();
    expect(liveRegion.textContent).toContain('a');
    expect(liveRegion.textContent).toContain(String(state.announcement?.seq ?? 0));

    // Select another letter
    engine.selectSlot('char:b');

    rerender(
      <EngineProvider store={engine.store}>
        <LiveRegion />
      </EngineProvider>,
    );

    const state2 = engine.store.getSnapshot();
    expect(liveRegion.textContent).toContain('b');
    expect(liveRegion.textContent).toContain(String(state2.announcement?.seq ?? 0));
    expect(state2.announcement?.seq).toBeGreaterThan(state.announcement?.seq ?? 0);
  });
});
