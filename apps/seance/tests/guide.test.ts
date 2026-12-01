import { describe, expect, it } from 'vitest';
import { guideTip } from '../src/guide/guide.js';
import { SeanceEngine, type EngineDeps } from '../src/engine/SeanceEngine.js';
import { FakeSpeaker } from '../src/engine/Speaker.js';
import type { Predictor, SignalAdapter } from '@planchette/core';
import type { SettingsStorage } from '../src/engine/settings.js';

const predictor: Predictor = { predict: () => Promise.resolve([]) };
const storage: SettingsStorage = { load: () => null, save: () => undefined, available: true };
const adapter: SignalAdapter = {
  source: 'keyboard',
  onSample: () => undefined,
  onError: () => undefined,
  start: () => Promise.resolve(),
  stop: () => undefined,
};

function engine(): SeanceEngine {
  const deps: EngineDeps = {
    predictor,
    speaker: new FakeSpeaker(),
    storage,
    createAdapter: () => adapter,
    now: () => 0,
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: (id) => {
      window.clearTimeout(id);
    },
  };
  return new SeanceEngine(deps);
}

describe('guideTip', () => {
  it('explains how to select before the first selection', () => {
    expect(guideTip(engine().store.getSnapshot()).text).toMatch(/Hold Space/);
  });

  it('asks for the second GOODBYE while confirming, then reports the line as spoken', () => {
    const e = engine();
    e.selectSlot('char:h');
    e.selectSlot('control:SPEAK');
    expect(guideTip(e.store.getSnapshot())).toMatchObject({ mood: 'alert' });
    expect(guideTip(e.store.getSnapshot()).text).toMatch(/GOODBYE again/);
    e.selectSlot('control:SPEAK');
    expect(guideTip(e.store.getSnapshot()).mood).toBe('speaking');
  });

  it('puts a camera or input notice first', () => {
    const state = engine().store.getSnapshot();
    const tip = guideTip({
      ...state,
      input: { active: 'keyboard', notice: 'Camera not available.' },
    });
    expect(tip).toEqual({ text: 'Camera not available.', mood: 'alert' });
  });
});
