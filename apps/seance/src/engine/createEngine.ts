import {
  BlinkAdapter,
  KeyboardAdapter,
  PersonalCache,
  type SignalAdapter,
  type PersonalCacheData,
} from '@planchette/core';
import { SeanceEngine } from './SeanceEngine.js';
import { createLocalPredictor } from './predictor.js';
import { NaturalSpeaker, WebSpeaker } from './Speaker.js';
import { KokoroVoice } from './LocalVoice.js';
import { LocalSettingsStorage } from './settings.js';
import { ScriptedAdapter } from './ScriptedAdapter.js';
import { FetchPhraseProvider } from './phraseProvider.js';
import type { InputType } from './types.js';

/** Shared ScriptedAdapter instance used by the tour. */
const sharedScriptedAdapter = new ScriptedAdapter(() => performance.now());

const PERSONAL_CACHE_KEY = 'planchette:v1:personal';

function loadPersonalCache(): PersonalCacheData | null {
  try {
    const json = localStorage.getItem(PERSONAL_CACHE_KEY);
    if (json === null) return null;
    const data = JSON.parse(json) as unknown;
    // Basic validation: PersonalCache.deserialize will throw if the data is corrupt
    if (typeof data !== 'object' || data === null) return null;
    const obj = data as Record<string, unknown>;
    if (!Array.isArray(obj.entries) || typeof obj.halfLifeMs !== 'number') return null;
    return data as PersonalCacheData;
  } catch (err) {
    console.error('Failed to load personal cache, using empty cache:', err);
    return null;
  }
}

export function savePersonalCache(cache: PersonalCache): void {
  try {
    localStorage.setItem(PERSONAL_CACHE_KEY, JSON.stringify(cache.serialize()));
  } catch (err) {
    console.error('Failed to save personal cache:', err);
  }
}

/** Builds the browser engine: local predictor, Web Speech, localStorage, real input adapters. */
export function createBrowserEngine(): SeanceEngine {
  const phraseProvider = new FetchPhraseProvider(window.location.origin);
  const cacheData = loadPersonalCache();
  const personalCache = cacheData ? PersonalCache.deserialize(cacheData) : new PersonalCache();

  const createAdapter = (type: InputType | 'scripted'): SignalAdapter => {
    if (type === 'scripted') return sharedScriptedAdapter;
    if (type === 'blink') return new BlinkAdapter();
    // Read the switch key at creation time so a changed key takes effect on restart.
    return new KeyboardAdapter({ triggerKey: engine.store.getSnapshot().settings.switchKey });
  };

  const engine: SeanceEngine = new SeanceEngine({
    predictor: createLocalPredictor(personalCache, phraseProvider),
    personalCache,
    speaker: new NaturalSpeaker(new WebSpeaker(), { local: new KokoroVoice() }),
    storage: new LocalSettingsStorage(),
    createAdapter,
    now: () => performance.now(),
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: (id) => {
      window.clearTimeout(id);
    },
    savePersonalCache: () => {
      savePersonalCache(personalCache);
    },
  });

  return engine;
}
