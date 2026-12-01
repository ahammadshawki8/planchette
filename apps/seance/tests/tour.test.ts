import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SeanceEngine, type EngineDeps } from '../src/engine/SeanceEngine.js';
import { KeyboardAdapter, type Candidate, type Predictor } from '@planchette/core';
import { ScriptedAdapter } from '../src/engine/ScriptedAdapter.js';
import type { Speaker } from '../src/engine/Speaker.js';
import type { SettingsStorage } from '../src/engine/settings.js';
import type { Settings } from '../src/engine/types.js';

const DWELL_MS = 900;

/** Resolves every prediction immediately with `nextResult`. */
class StubPredictor implements Predictor {
  public calls: string[] = [];
  public nextResult: Candidate[] = [];

  predict(context: { prefix: string }): Promise<Candidate[]> {
    this.calls.push(context.prefix);
    return Promise.resolve(this.getResultForPrefix(context.prefix));
  }

  private getResultForPrefix(prefix: string): Candidate[] {
    // Return realistic candidates including word shortcuts at the right prefixes
    const result: Candidate[] = [];

    if (prefix === '' || prefix === 'i') {
      result.push({ id: 'word:i', kind: 'word', label: 'i', score: 0.3 });
    }
    if (prefix === '' || prefix === 'w' || prefix === 'wa' || prefix === 'wan') {
      result.push({ id: 'word:want', kind: 'word', label: 'want', score: 0.25 });
    }
    if (
      prefix === '' ||
      prefix === 'w' ||
      prefix === 'wa' ||
      prefix === 'wat' ||
      prefix === 'wate'
    ) {
      result.push({ id: 'word:water', kind: 'word', label: 'water', score: 0.2 });
    }

    return result;
  }
}

class StubStorage implements SettingsStorage {
  public available = true;
  public data: Settings | null = null;

  load(): Settings | null {
    return this.data;
  }

  save(settings: Settings): void {
    this.data = settings;
  }
}

type SpeakFn = Speaker['speak'];

function createDeps(
  predictor: Predictor = new StubPredictor(),
  overrides: Partial<Omit<EngineDeps, 'predictor' | 'storage' | 'speaker'>> = {},
): EngineDeps & {
  speak: ReturnType<typeof vi.fn<SpeakFn>>;
  storage: StubStorage;
} {
  const speak = vi.fn<SpeakFn>(() => Promise.resolve());
  const speaker: Speaker = { available: true, voices: () => [], speak };
  const storage = new StubStorage();
  const scriptedAdapterInstance = new ScriptedAdapter(() => Date.now());

  return {
    predictor,
    speaker,
    speak,
    storage,
    now: () => Date.now(),
    setTimeout: (fn: () => void, ms: number) => window.setTimeout(fn, ms),
    clearTimeout: (id: number) => {
      window.clearTimeout(id);
    },
    createAdapter: (type) => {
      if (type === 'scripted') return scriptedAdapterInstance;
      return new KeyboardAdapter();
    },
    prefersReducedMotion: () => false,
    isSwitchBlocked: () => false,
    ...overrides,
  };
}

/** Lets resolved prediction promises run their continuations. */
async function flush(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Tour', () => {
  it('composes "i want water", confirms SPEAK, and speaks within 35 s of simulated time', async () => {
    const predictor = new StubPredictor();
    const deps = createDeps(predictor);
    const engine = new SeanceEngine(deps);

    engine.start();
    await flush();

    const startSettings = { ...engine.store.getSnapshot().settings };
    const startCompose = { ...engine.store.getSnapshot().compose };

    // Start the tour
    engine.startTour();
    await flush();

    const tourState = engine.store.getSnapshot();
    expect(tourState.tour.running).toBe(true);
    expect(tourState.settings.dwellMs).toBe(DWELL_MS);
    expect(tourState.compose.text).toBe('');

    // Run the tour for up to 35 s of simulated time
    const maxIterations = Math.ceil((35 * 1000) / 100);
    for (let i = 0; i < maxIterations; i++) {
      vi.advanceTimersByTime(100);
      await flush();

      const state = engine.store.getSnapshot();
      if (state.speak.status === 'speaking') {
        break;
      }
    }

    const finalState = engine.store.getSnapshot();
    expect(finalState.speak.status).toBe('speaking');
    expect(deps.speak).toHaveBeenCalledOnce();
    expect(deps.speak).toHaveBeenCalledWith('I want water', expect.any(Object));

    // End the tour
    engine.endTour();
    await flush();

    const restoredState = engine.store.getSnapshot();
    expect(restoredState.tour.running).toBe(false);
    expect(restoredState.settings.dwellMs).toBe(startSettings.dwellMs);
    expect(restoredState.compose.text).toBe(startCompose.text);

    engine.stop();
  });

  it('restores the previous settings and composition when the tour ends', async () => {
    const deps = createDeps();
    const engine = new SeanceEngine(deps);

    engine.start();
    await flush();

    // Compose some text before the tour
    engine.selectSlot('char:h');
    engine.selectSlot('char:i');
    await flush();

    const beforeSettings = { ...engine.store.getSnapshot().settings };
    const beforeCompose = { ...engine.store.getSnapshot().compose };

    // Start and end the tour
    engine.startTour();
    await flush();
    engine.endTour();
    await flush();

    const afterState = engine.store.getSnapshot();
    expect(afterState.settings).toEqual(beforeSettings);
    expect(afterState.compose).toEqual(beforeCompose);

    engine.stop();
  });

  it('does not persist settings changes during the tour', async () => {
    const deps = createDeps();
    const engine = new SeanceEngine(deps);

    engine.start();
    await flush();

    // Set a dwell time before the tour
    engine.setSettings({ dwellMs: 1500 });
    expect(deps.storage.data?.dwellMs).toBe(1500);

    engine.startTour();
    await flush();

    // During the tour, settings changes should not be persisted
    expect(engine.store.getSnapshot().settings.dwellMs).toBe(DWELL_MS);
    expect(deps.storage.data?.dwellMs).toBe(1500); // Not changed

    engine.endTour();
    await flush();

    expect(engine.store.getSnapshot().settings.dwellMs).toBe(1500);
    expect(deps.storage.data?.dwellMs).toBe(1500);

    engine.stop();
  });
});
