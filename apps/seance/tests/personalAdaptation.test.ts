import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PersonalCache } from '@planchette/core';
import type { Predictor, PredictorContext, Candidate } from '@planchette/core';
import { SeanceEngine, type EngineDeps } from '../src/engine/SeanceEngine.js';
import { FakeSpeaker } from '../src/engine/Speaker.js';
import type { Settings } from '../src/engine/types.js';

class FakeStorage {
  private data = new Map<string, string>();
  public available = true;

  load(): Settings | null {
    const json = this.data.get('planchette:v1:settings');
    return json ? (JSON.parse(json) as Settings) : null;
  }

  save(settings: Settings): void {
    this.data.set('planchette:v1:settings', JSON.stringify(settings));
  }

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }

  clear(): void {
    this.data.clear();
  }
}

class FakePredictor implements Predictor {
  predict(_context: PredictorContext): Promise<Candidate[]> {
    return Promise.resolve([
      { id: 'char:h', label: 'h', kind: 'char', score: 0.5 },
      { id: 'char:i', label: 'i', kind: 'char', score: 0.3 },
      { id: 'control:SPACE', label: 'SPACE', kind: 'control', score: 0.2 },
    ]);
  }
}

function createTestEngine(overrides?: Partial<EngineDeps>): {
  engine: SeanceEngine;
  cache: PersonalCache;
  storage: FakeStorage;
  saveCalls: PersonalCache[];
} {
  const cache = new PersonalCache();
  const storage = new FakeStorage();
  const saveCalls: PersonalCache[] = [];

  const deps: EngineDeps = {
    predictor: new FakePredictor(),
    speaker: new FakeSpeaker(),
    storage,
    createAdapter: () => ({
      source: 'keyboard' as const,
      start: () => Promise.resolve(),
      stop: () => {},
      onSample: () => {},
      onError: () => {},
    }),
    now: () => Date.now(),
    setTimeout: (fn, _ms) => {
      fn();
      return 0;
    },
    clearTimeout: () => {},
    personalCache: cache,
    savePersonalCache: () => {
      saveCalls.push(cache);
      storage.setItem('planchette:v1:personal', JSON.stringify(cache.serialize()));
    },
    ...overrides,
  };

  const engine = new SeanceEngine(deps);
  return { engine, cache, storage, saveCalls };
}

describe('Personal adaptation (TASK-SEA-19)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('records each word and the whole line after speaking', () => {
    const { engine, cache } = createTestEngine();
    engine.start();

    const state = engine.store.getSnapshot();
    // Simulate composing "hi"
    engine.store.set({
      ...state,
      compose: { text: 'hi', undo: [] },
    });

    // Select SPEAK twice (confirm)
    engine.selectSlot('control:SPEAK');
    engine.selectSlot('control:SPEAK');

    // Check that the cache recorded "hi" (word) and "Hi" (phrase)
    expect(cache.size).toBeGreaterThan(0);
    const data = cache.serialize();
    const ids = data.entries.map((e) => e.candidateId);
    expect(ids).toContain('word:hi');
    expect(ids).toContain('phrase:Hi');
  });

  it('persists the cache to localStorage after each spoken line', () => {
    const { engine, storage } = createTestEngine();
    engine.start();

    const state = engine.store.getSnapshot();
    engine.store.set({
      ...state,
      compose: { text: 'hello', undo: [] },
    });

    engine.selectSlot('control:SPEAK');
    engine.selectSlot('control:SPEAK');

    const saved = storage.getItem('planchette:v1:personal');
    expect(saved).toBeTruthy();
    const parsed = JSON.parse(saved ?? '{}') as { entries?: unknown[] };
    expect(parsed.entries?.length ?? 0).toBeGreaterThan(0);
  });

  it('ignores corrupt storage data and uses an empty cache', () => {
    const storage = new FakeStorage();
    storage.setItem('planchette:v1:personal', 'not json');

    // Should not throw
    const { engine } = createTestEngine({ storage });
    engine.start();

    const state = engine.store.getSnapshot();
    expect(state).toBeDefined();
  });

  it('never persists during the tour', () => {
    const { engine, storage, saveCalls } = createTestEngine();
    engine.start();

    // Start tour
    engine.startTour();

    const state = engine.store.getSnapshot();
    engine.store.set({
      ...state,
      compose: { text: 'test', undo: [] },
      tour: { running: true, caption: null },
    });

    engine.selectSlot('control:SPEAK');
    engine.selectSlot('control:SPEAK');

    // No save calls should have been made
    expect(saveCalls).toHaveLength(0);
    expect(storage.getItem('planchette:v1:personal')).toBeNull();
  });

  it('boosts frequently spoken words in future predictions', () => {
    const { engine, cache } = createTestEngine();
    engine.start();

    // Speak "water" twice
    for (let i = 0; i < 2; i++) {
      const state = engine.store.getSnapshot();
      engine.store.set({
        ...state,
        compose: { text: 'water', undo: [] },
      });
      engine.selectSlot('control:SPEAK');
      engine.selectSlot('control:SPEAK');
      vi.advanceTimersByTime(100);
    }

    // The cache should have multiple entries for "water"
    const data = cache.serialize();
    const waterEntries = data.entries.filter((e) => e.candidateId === 'word:water');
    expect(waterEntries.length).toBeGreaterThan(1);

    // Boost should increase the score of "water"
    const candidates: Candidate[] = [
      { id: 'word:water', label: 'water', kind: 'word', score: 0.1 },
      { id: 'word:other', label: 'other', kind: 'word', score: 0.1 },
    ];
    const boosted = cache.boost(candidates);
    const waterScore = boosted.find((c) => c.id === 'word:water')?.score ?? 0;
    const otherScore = boosted.find((c) => c.id === 'word:other')?.score ?? 0;
    expect(waterScore).toBeGreaterThan(otherScore);
  });
});
