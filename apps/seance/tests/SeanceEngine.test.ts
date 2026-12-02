import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import {
  SeanceEngine,
  isSwitchIgnoredTarget,
  type EngineDeps,
} from '../src/engine/SeanceEngine.js';
import type { Candidate, Predictor, SignalAdapter, SignalSample } from '@planchette/core';
import type { Speaker } from '../src/engine/Speaker.js';
import type { SettingsStorage } from '../src/engine/settings.js';
import type { EngineState, Settings } from '../src/engine/types.js';

// TimerDriver (core) uses the global setTimeout, so the engine runs on Vitest fake timers and the
// injected clock reads the faked Date.now().

const DWELL_MS = 1200;

/** Resolves every prediction immediately with `nextResult`. */
class StubPredictor implements Predictor {
  public calls: string[] = [];
  public nextResult: Candidate[] = [];

  predict(context: { prefix: string }): Promise<Candidate[]> {
    this.calls.push(context.prefix);
    return Promise.resolve(this.nextResult);
  }
}

/** Holds every prediction until the test resolves it, to interleave results with ticks. */
class DeferredPredictor implements Predictor {
  public pending: Array<(c: Candidate[]) => void> = [];

  predict(): Promise<Candidate[]> {
    return new Promise((resolve) => {
      this.pending.push(resolve);
    });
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

class StubAdapter implements SignalAdapter {
  public readonly source = 'keyboard' as const;
  private sampleHandler: ((sample: SignalSample) => void) | null = null;

  start(): Promise<void> {
    return Promise.resolve();
  }

  stop(): void {}

  onSample(handler: (sample: SignalSample) => void): void {
    this.sampleHandler = handler;
  }

  onError(_handler: (error: Error) => void): void {}

  emit(score: number): void {
    this.sampleHandler?.({ score, timestampMs: Date.now(), source: 'keyboard' });
  }
}

type SpeakFn = Speaker['speak'];

function createDeps(
  predictor: Predictor = new StubPredictor(),
  overrides: Partial<Omit<EngineDeps, 'predictor' | 'storage' | 'speaker'>> = {},
): EngineDeps & {
  speak: ReturnType<typeof vi.fn<SpeakFn>>;
  storage: StubStorage;
  adapter: StubAdapter;
} {
  const speak = vi.fn<SpeakFn>(() => Promise.resolve());
  const speaker: Speaker = { available: true, voices: () => [], speak };
  const storage = new StubStorage();
  const adapter = new StubAdapter();
  return {
    predictor,
    speaker,
    speak,
    storage,
    adapter,
    now: () => Date.now(),
    setTimeout: (fn: () => void, ms: number) => window.setTimeout(fn, ms),
    clearTimeout: (id: number) => {
      window.clearTimeout(id);
    },
    createAdapter: () => adapter,
    prefersReducedMotion: () => false,
    isSwitchBlocked: () => false,
    ...overrides,
  };
}

/** Lets resolved prediction promises run their continuations. */
async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await Promise.resolve();
  }
}

/** A switch press held for `holdMs`, then released, then the refractory period passes. */
function press(adapter: StubAdapter, holdMs: number): void {
  adapter.emit(1);
  vi.advanceTimersByTime(holdMs);
  adapter.emit(0);
}

const select = (a: StubAdapter): void => {
  press(a, 400);
};
const undo = (a: StubAdapter): void => {
  // UNDO fires while the switch is still held past longHoldMs (1000).
  a.emit(1);
  vi.advanceTimersByTime(1100);
  a.emit(1);
  a.emit(0);
};
const rest = (): void => {
  vi.advanceTimersByTime(700); // past the 600 ms refractory period
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('SeanceEngine', () => {
  it('starts with default settings when storage is empty', () => {
    const engine = new SeanceEngine(createDeps());
    const state = engine.store.getSnapshot();
    expect(state.settings.dwellMs).toBe(DWELL_MS);
    expect(state.settings.inputType).toBe('keyboard');
    expect(state.candidates.has('char:a')).toBe(true);
  });

  it('loads settings from storage', () => {
    const deps = createDeps();
    deps.storage.data = {
      version: 1,
      dwellMs: 1500,
      inputType: 'blink',
      switchKey: 'Enter',
      voiceURI: null,
      speechRate: 1.0,
      calmMode: true,
      privacyMode: false,
      ambientSound: true,
      guideVoice: true,
      quickPhrases: ['custom'],
      setupDone: true,
    };
    const state = new SeanceEngine(deps).store.getSnapshot();
    expect(state.settings.dwellMs).toBe(1500);
    expect(state.settings.calmMode).toBe(true);
  });

  it('turns a held switch press into a chooser SELECT and marks the first selection', async () => {
    const deps = createDeps();
    const engine = new SeanceEngine(deps);
    engine.start();
    await flush();
    expect(engine.store.getSnapshot().firstSelectionDone).toBe(false);
    const before = engine.store.getSnapshot().chooser;
    select(deps.adapter);
    const after = engine.store.getSnapshot();
    expect(after.chooser).not.toBe(before);
    expect(after.firstSelectionDone).toBe(true);
    engine.stop();
  });

  it('ignores a tap shorter than the minimum hold', async () => {
    const deps = createDeps();
    const engine = new SeanceEngine(deps);
    engine.start();
    await flush();
    press(deps.adapter, 50);
    expect(engine.store.getSnapshot().firstSelectionDone).toBe(false);
    engine.stop();
  });

  it('drops switch samples while focus is in an ignored region (REQ-2.8)', async () => {
    const deps = createDeps(new StubPredictor(), { isSwitchBlocked: () => true });
    const engine = new SeanceEngine(deps);
    engine.start();
    await flush();
    select(deps.adapter);
    expect(engine.store.getSnapshot().firstSelectionDone).toBe(false);
    engine.stop();
  });

  it('applies a directly selected candidate and announces it', () => {
    const engine = new SeanceEngine(createDeps());
    engine.selectSlot('char:a');
    const state = engine.store.getSnapshot();
    expect(state.compose.text).toBe('a');
    expect(state.announcement?.text).toBe('a');
    engine.selectSlot('char:a');
    expect(engine.store.getSnapshot().announcement?.seq).toBe(2);
  });

  it('stamps spoken history with the wall clock, not the monotonic dwell clock', () => {
    // History is exported to Familiar, which summarizes the last 24 hours by real time.
    const engine = new SeanceEngine(
      createDeps(undefined, { now: () => 1234, wallClock: () => 1_764_590_400_000 }),
    );
    engine.selectSlot('char:h');
    engine.selectSlot('control:SPEAK');
    engine.selectSlot('control:SPEAK');
    expect(engine.store.getSnapshot().history[0]?.atMs).toBe(1_764_590_400_000);
  });

  it('keeps an empty saved-phrase list instead of restoring the defaults', () => {
    const engine = new SeanceEngine(createDeps());
    engine.setSettings({ quickPhrases: [] });
    expect(engine.store.getSnapshot().settings.quickPhrases).toEqual([]);
  });

  it('shows "Nothing to say yet" when speaking empty text', () => {
    const deps = createDeps();
    const engine = new SeanceEngine(deps);
    engine.selectSlot('control:SPEAK');
    engine.selectSlot('control:SPEAK');
    expect(engine.store.getSnapshot().speak.banner).toBe('Nothing to say yet');
    expect(deps.speak).not.toHaveBeenCalled();
  });

  it('speaks only on the second GOODBYE and clears the composition', () => {
    const deps = createDeps();
    const engine = new SeanceEngine(deps);
    engine.selectSlot('char:h');
    engine.selectSlot('char:i');
    engine.selectSlot('control:SPEAK');
    expect(engine.store.getSnapshot().speak.status).toBe('confirming');
    expect(deps.speak).not.toHaveBeenCalled();
    engine.selectSlot('control:SPEAK');
    expect(deps.speak).toHaveBeenCalledWith('Hi', expect.any(Object));
    const state = engine.store.getSnapshot();
    expect(state.compose.text).toBe('');
    expect(state.history.map((h) => h.text)).toEqual(['Hi']);
  });

  it('cancels the speak confirmation on UNDO without touching the text', async () => {
    const deps = createDeps();
    const engine = new SeanceEngine(deps);
    engine.start();
    await flush();
    engine.selectSlot('char:a');
    engine.selectSlot('control:SPEAK');
    undo(deps.adapter);
    const state = engine.store.getSnapshot();
    expect(state.speak.status).toBe('idle');
    expect(state.compose.text).toBe('a');
    expect(deps.speak).not.toHaveBeenCalled();
    engine.stop();
  });

  it('cancels the speak confirmation after 3 dwell ticks (REQ-3.3)', async () => {
    const deps = createDeps();
    const engine = new SeanceEngine(deps);
    engine.start();
    await flush();
    engine.selectSlot('char:a');
    await flush();
    engine.selectSlot('control:SPEAK');
    // One tick (the first fires within one dwell of start) is not enough to cancel.
    vi.advanceTimersByTime(DWELL_MS);
    expect(engine.store.getSnapshot().speak.status).toBe('confirming');
    // Missed scan cycles may lengthen the dwell up to maxDwellMs (2400), so allow for that.
    vi.advanceTimersByTime(2400 * 2);
    expect(engine.store.getSnapshot().speak.status).toBe('idle');
    engine.stop();
  });

  it('abandons the confirmation when another candidate is chosen', () => {
    const engine = new SeanceEngine(createDeps());
    engine.selectSlot('char:a');
    engine.selectSlot('control:SPEAK');
    engine.selectSlot('char:b');
    const state = engine.store.getSnapshot();
    expect(state.speak.status).toBe('idle');
    expect(state.compose.text).toBe('ab');
  });

  it('UNDO reverts the last applied candidate', async () => {
    const deps = createDeps();
    const engine = new SeanceEngine(deps);
    engine.start();
    await flush();
    engine.selectSlot('char:a');
    engine.selectSlot('char:b');
    undo(deps.adapter);
    expect(engine.store.getSnapshot().compose.text).toBe('a');
    engine.stop();
  });

  it('keeps at most 20 history lines, newest first', () => {
    const engine = new SeanceEngine(createDeps());
    for (let i = 0; i < 22; i++) {
      engine.selectSlot('char:a');
      engine.selectSlot('control:SPEAK');
      engine.selectSlot('control:SPEAK');
    }
    expect(engine.store.getSnapshot().history).toHaveLength(20);
  });

  it('keeps one tick per dwell after selections (no doubled tick chains)', async () => {
    const deps = createDeps();
    const engine = new SeanceEngine(deps);
    engine.start();
    await flush();
    for (let i = 0; i < 3; i++) {
      select(deps.adapter);
      await flush();
      rest();
      await flush();
    }
    let steps = 0;
    let prev = engine.store.getSnapshot().chooser;
    engine.store.subscribe(() => {
      const next = engine.store.getSnapshot().chooser;
      if (next !== prev && next.highlightedGroupIndex !== prev.highlightedGroupIndex) steps++;
      prev = next;
    });
    // At least 800 ms per dwell: 8 s can hold at most 10 highlight steps.
    vi.advanceTimersByTime(8000);
    expect(steps).toBeLessThanOrEqual(10);
    engine.stop();
  });

  it('validates and persists settings on setSettings', () => {
    const deps = createDeps();
    const engine = new SeanceEngine(deps);
    engine.setSettings({ dwellMs: 1800 });
    expect(deps.storage.data?.dwellMs).toBe(1800);
    expect(engine.store.getSnapshot().settings.dwellMs).toBe(1800);
    engine.setSettings({ dwellMs: 99999 });
    expect(engine.store.getSnapshot().settings.dwellMs).toBeLessThanOrEqual(2400);
  });
});

describe('isSwitchIgnoredTarget', () => {
  it('ignores text fields and [data-switch-ignore] regions only', () => {
    document.body.innerHTML =
      '<input id="i"><div data-switch-ignore><button id="b">x</button></div><button id="c">y</button>';
    expect(isSwitchIgnoredTarget(document.getElementById('i'))).toBe(true);
    expect(isSwitchIgnoredTarget(document.getElementById('b'))).toBe(true);
    expect(isSwitchIgnoredTarget(document.getElementById('c'))).toBe(false);
    expect(isSwitchIgnoredTarget(null)).toBe(false);
  });
});

type Op = 'select' | 'undo' | 'tick' | 'rest' | 'slotA' | 'slotSpace' | 'slotSpeak';
const opArb = fc.constantFrom<Op>(
  'select',
  'undo',
  'tick',
  'rest',
  'slotA',
  'slotSpace',
  'slotSpeak',
);

describe('Property: P-SEA-7 (speak only on confirm)', () => {
  it('every speak call happens from a pending confirmation, one per confirmed GOODBYE', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(opArb, { maxLength: 40 }), async (ops) => {
        vi.useFakeTimers();
        const deps = createDeps();
        const engine = new SeanceEngine(deps);
        let confirmedGoodbyes = 0;
        let prev: EngineState = engine.store.getSnapshot();
        engine.store.subscribe(() => {
          const next = engine.store.getSnapshot();
          if (prev.speak.status === 'confirming' && next.speak.status === 'speaking') {
            confirmedGoodbyes++;
          }
          prev = next;
        });
        deps.speak.mockImplementation(() => {
          // Never on the first GOODBYE: the engine must be waiting for confirmation.
          expect(engine.store.getSnapshot().speak.status).toBe('confirming');
          return Promise.resolve();
        });
        engine.start();
        await flush();
        for (const op of ops) {
          if (op === 'select') select(deps.adapter);
          else if (op === 'undo') undo(deps.adapter);
          else if (op === 'tick') vi.advanceTimersByTime(DWELL_MS);
          else if (op === 'rest') rest();
          else if (op === 'slotA') engine.selectSlot('char:a');
          else if (op === 'slotSpace') engine.selectSlot('control:SPACE');
          else engine.selectSlot('control:SPEAK');
          await flush();
        }
        engine.stop();
        expect(deps.speak).toHaveBeenCalledTimes(confirmedGoodbyes);
      }),
      { numRuns: 60 },
    );
  });
});

type Op8 = 'select' | 'tick' | 'rest' | 'resolveOldest' | 'resolveNewest' | 'slotA';
const op8Arb = fc.constantFrom<Op8>(
  'select',
  'tick',
  'rest',
  'resolveOldest',
  'resolveNewest',
  'slotA',
);

describe('Property: P-SEA-8 (no candidates during the undo window)', () => {
  it('the board distribution never changes while the chooser is in undo_window', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(op8Arb, { maxLength: 40 }), async (ops) => {
        vi.useFakeTimers();
        const predictor = new DeferredPredictor();
        const deps = createDeps(predictor);
        const engine = new SeanceEngine(deps);
        let prev: EngineState = engine.store.getSnapshot();
        let violations = 0;
        engine.store.subscribe(() => {
          const next = engine.store.getSnapshot();
          if (next.candidates !== prev.candidates && prev.chooser.phase === 'undo_window') {
            violations++;
          }
          prev = next;
        });
        engine.start();
        for (const op of ops) {
          if (op === 'select') select(deps.adapter);
          else if (op === 'tick') vi.advanceTimersByTime(DWELL_MS);
          else if (op === 'rest') rest();
          else if (op === 'slotA') engine.selectSlot('char:a');
          else {
            const resolve =
              op === 'resolveOldest' ? predictor.pending.shift() : predictor.pending.pop();
            resolve?.([{ id: 'char:e', kind: 'char', label: 'e', score: 0.9 }]);
          }
          await flush();
        }
        engine.stop();
        expect(violations).toBe(0);
      }),
      { numRuns: 60 },
    );
  });
});
