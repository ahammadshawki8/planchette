import { BlinkAdapter, KeyboardAdapter, type SignalAdapter } from '@planchette/core';
import { SeanceEngine } from './SeanceEngine.js';
import { createLocalPredictor } from './predictor.js';
import { WebSpeaker } from './Speaker.js';
import { LocalSettingsStorage } from './settings.js';
import type { InputType } from './types.js';

/** Builds the browser engine: local predictor, Web Speech, localStorage, real input adapters. */
export function createBrowserEngine(): SeanceEngine {
  const createAdapter = (type: InputType | 'scripted'): SignalAdapter => {
    if (type === 'blink') return new BlinkAdapter();
    // Read the switch key at creation time so a changed key takes effect on restart.
    return new KeyboardAdapter({ triggerKey: engine.store.getSnapshot().settings.switchKey });
  };

  const engine: SeanceEngine = new SeanceEngine({
    predictor: createLocalPredictor(null),
    speaker: new WebSpeaker(),
    storage: new LocalSettingsStorage(),
    createAdapter,
    now: () => performance.now(),
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: (id) => {
      window.clearTimeout(id);
    },
  });
  return engine;
}
