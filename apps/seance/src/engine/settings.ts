import type { Settings } from './types.js';
import { DEFAULT_SETTINGS } from '../data/defaults.js';

export interface SettingsStorage {
  readonly available: boolean;
  load(): Settings | null;
  save(settings: Settings): void;
}

export function validateSettings(raw: unknown): Settings {
  if (typeof raw !== 'object' || raw === null) {
    return { ...DEFAULT_SETTINGS };
  }

  const obj = raw as Record<string, unknown>;

  const dwellMs =
    typeof obj.dwellMs === 'number'
      ? Math.max(800, Math.min(2400, Math.round(obj.dwellMs / 100) * 100))
      : DEFAULT_SETTINGS.dwellMs;
  const inputType =
    obj.inputType === 'keyboard' || obj.inputType === 'blink'
      ? obj.inputType
      : DEFAULT_SETTINGS.inputType;
  const switchKey =
    typeof obj.switchKey === 'string' && obj.switchKey.length > 0
      ? obj.switchKey
      : DEFAULT_SETTINGS.switchKey;
  const voiceURI =
    typeof obj.voiceURI === 'string'
      ? obj.voiceURI
      : obj.voiceURI === null
        ? null
        : DEFAULT_SETTINGS.voiceURI;
  const speechRate =
    typeof obj.speechRate === 'number'
      ? Math.max(0.8, Math.min(1.2, obj.speechRate))
      : DEFAULT_SETTINGS.speechRate;
  const calmMode = typeof obj.calmMode === 'boolean' ? obj.calmMode : DEFAULT_SETTINGS.calmMode;
  const privacyMode =
    typeof obj.privacyMode === 'boolean' ? obj.privacyMode : DEFAULT_SETTINGS.privacyMode;
  const setupDone = typeof obj.setupDone === 'boolean' ? obj.setupDone : DEFAULT_SETTINGS.setupDone;
  const ambientSound =
    typeof obj.ambientSound === 'boolean' ? obj.ambientSound : DEFAULT_SETTINGS.ambientSound;
  const guideVoice =
    typeof obj.guideVoice === 'boolean' ? obj.guideVoice : DEFAULT_SETTINGS.guideVoice;

  let quickPhrases = DEFAULT_SETTINGS.quickPhrases;
  if (Array.isArray(obj.quickPhrases)) {
    const filtered = obj.quickPhrases
      .filter((p): p is string => typeof p === 'string')
      .map((p) => p.trim())
      .filter((p) => p.length > 0 && p.length <= 60)
      .slice(0, 8);
    // An empty list is a real choice (every phrase deleted); a list of only invalid entries is
    // damaged data, so it falls back to the defaults.
    if (filtered.length > 0 || obj.quickPhrases.length === 0) {
      quickPhrases = filtered;
    }
  }

  return {
    version: 1,
    dwellMs,
    inputType,
    switchKey,
    voiceURI,
    speechRate,
    calmMode,
    privacyMode,
    ambientSound,
    guideVoice,
    quickPhrases,
    setupDone,
  };
}

export class LocalSettingsStorage implements SettingsStorage {
  private readonly key = 'planchette:v1:settings';
  public readonly available: boolean;

  constructor() {
    this.available = this.checkAvailability();
  }

  private checkAvailability(): boolean {
    try {
      const test = '__storage_test__';
      localStorage.setItem(test, test);
      localStorage.removeItem(test);
      return true;
    } catch {
      return false;
    }
  }

  load(): Settings | null {
    if (!this.available) return null;
    try {
      const json = localStorage.getItem(this.key);
      if (json === null) return null;
      return validateSettings(JSON.parse(json));
    } catch {
      return null;
    }
  }

  save(settings: Settings): void {
    if (!this.available) return;
    try {
      localStorage.setItem(this.key, JSON.stringify(settings));
    } catch {
      // fail silently
    }
  }
}
