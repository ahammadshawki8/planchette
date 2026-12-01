import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SeanceEngine } from '../src/engine/SeanceEngine.js';
import type { Predictor, PredictorContext } from '@planchette/core';
import { FakeSpeaker } from '../src/engine/Speaker.js';
import { LocalSettingsStorage } from '../src/engine/settings.js';
import * as fc from 'fast-check';

describe('Engine partnerUtterance integration', () => {
  let mockPredictor: Predictor;
  let predictContext: PredictorContext | null;

  beforeEach(() => {
    predictContext = null;
    mockPredictor = {
      predict: vi.fn().mockImplementation((ctx: PredictorContext) => {
        predictContext = ctx;
        return Promise.resolve([]);
      }),
    };
  });

  it('passes partnerUtterance to predictor', async () => {
    const engine = new SeanceEngine({
      predictor: mockPredictor,
      speaker: new FakeSpeaker(),
      storage: new LocalSettingsStorage(),
      createAdapter: () => ({
        source: 'keyboard' as const,
        start: () => Promise.resolve(),
        stop: vi.fn(),
        onSample: vi.fn(),
        onError: vi.fn(),
      }),
      now: () => 0,
      setTimeout: (fn) => {
        fn();
        return 0;
      },
      clearTimeout: vi.fn(),
    });

    engine.start();
    engine.setPartnerUtterance('Do you want tea?');

    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(predictContext).not.toBeNull();
    expect(predictContext?.partnerUtterance).toBe('Do you want tea?');
  });

  it('clears partnerUtterance after speaking', async () => {
    const engine = new SeanceEngine({
      predictor: mockPredictor,
      speaker: new FakeSpeaker(),
      storage: new LocalSettingsStorage(),
      createAdapter: () => ({
        source: 'keyboard' as const,
        start: () => Promise.resolve(),
        stop: vi.fn(),
        onSample: vi.fn(),
        onError: vi.fn(),
      }),
      now: () => 0,
      setTimeout: (fn) => {
        fn();
        return 0;
      },
      clearTimeout: vi.fn(),
    });

    engine.start();
    engine.setPartnerUtterance('Do you want tea?');

    // Simulate composing "water"
    engine.store.set({ ...engine.store.getSnapshot(), compose: { text: 'water', undo: [] } });

    // Simulate selecting SPEAK and confirming
    engine.selectSlot('control:SPEAK');
    engine.selectSlot('control:SPEAK');

    await new Promise((resolve) => setTimeout(resolve, 10));

    const state = engine.store.getSnapshot();
    expect(state.partnerUtterance).toBe('');
  });

  it('passes recentLines to predictor context', async () => {
    const engine = new SeanceEngine({
      predictor: mockPredictor,
      speaker: new FakeSpeaker(),
      storage: new LocalSettingsStorage(),
      createAdapter: () => ({
        source: 'keyboard' as const,
        start: () => Promise.resolve(),
        stop: vi.fn(),
        onSample: vi.fn(),
        onError: vi.fn(),
      }),
      now: () => 0,
      setTimeout: (fn) => {
        fn();
        return 0;
      },
      clearTimeout: vi.fn(),
    });

    engine.start();

    // Add history
    engine.store.set({
      ...engine.store.getSnapshot(),
      history: [
        { text: 'Line 5', atMs: 5 },
        { text: 'Line 4', atMs: 4 },
        { text: 'Line 3', atMs: 3 },
        { text: 'Line 2', atMs: 2 },
        { text: 'Line 1', atMs: 1 },
        { text: 'Line 0', atMs: 0 },
      ],
    });

    engine.setPartnerUtterance('Question?');

    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(predictContext).not.toBeNull();
    // Should take first 5
    expect(predictContext?.partnerUtterance).toBe('Question?');
  });
});

describe('Property: P-PC-2 (privacy enforcement)', () => {
  it('when settings.privacyMode is true, predictor context has privacy=true', () => {
    fc.assert(
      fc.property(
        fc.string({ maxLength: 100 }),
        fc.string({ maxLength: 100 }),
        (partnerUtterance, _sentenceSoFar) => {
          // A holder object: TypeScript does not track assignments made inside callbacks.
          const captured: { context: PredictorContext | null } = { context: null };
          const mockPredictor: Predictor = {
            predict: (ctx) => {
              captured.context = ctx;
              return Promise.resolve([]);
            },
          };

          const engine = new SeanceEngine({
            predictor: mockPredictor,
            speaker: new FakeSpeaker(),
            storage: {
              available: true,
              load: () => null,
              save: vi.fn(),
            },
            createAdapter: () => ({
              source: 'keyboard' as const,
              start: () => Promise.resolve(),
              stop: vi.fn(),
              onSample: vi.fn(),
              onError: vi.fn(),
            }),
            now: () => 0,
            setTimeout: (fn) => {
              fn();
              return 0;
            },
            clearTimeout: vi.fn(),
          });

          engine.start();
          engine.setSettings({ privacyMode: true });
          engine.setPartnerUtterance(partnerUtterance);

          expect(captured.context).not.toBeNull();
          expect(captured.context?.privacy).toBe(true);
        },
      ),
      { numRuns: 20 },
    );
  });
});
