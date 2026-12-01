import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { validateSettings } from '../src/engine/settings.js';
import { DEFAULT_SETTINGS } from '../src/data/defaults.js';

describe('validateSettings', () => {
  it('returns defaults for null', () => {
    const result = validateSettings(null);
    expect(result).toEqual(DEFAULT_SETTINGS);
  });

  it('returns defaults for non-objects', () => {
    expect(validateSettings(42)).toEqual(DEFAULT_SETTINGS);
    expect(validateSettings('hello')).toEqual(DEFAULT_SETTINGS);
    expect(validateSettings(undefined)).toEqual(DEFAULT_SETTINGS);
  });

  it('clamps dwellMs to 800..2400 in 100ms steps', () => {
    expect(validateSettings({ dwellMs: 700 }).dwellMs).toBe(800);
    expect(validateSettings({ dwellMs: 2500 }).dwellMs).toBe(2400);
    expect(validateSettings({ dwellMs: 1234 }).dwellMs).toBe(1200);
    expect(validateSettings({ dwellMs: 1250 }).dwellMs).toBe(1300);
  });

  it('validates inputType', () => {
    expect(validateSettings({ inputType: 'keyboard' }).inputType).toBe('keyboard');
    expect(validateSettings({ inputType: 'blink' }).inputType).toBe('blink');
    expect(validateSettings({ inputType: 'invalid' }).inputType).toBe(DEFAULT_SETTINGS.inputType);
  });

  it('validates switchKey', () => {
    expect(validateSettings({ switchKey: 'a' }).switchKey).toBe('a');
    expect(validateSettings({ switchKey: '' }).switchKey).toBe(DEFAULT_SETTINGS.switchKey);
    expect(validateSettings({ switchKey: 42 }).switchKey).toBe(DEFAULT_SETTINGS.switchKey);
  });

  it('validates voiceURI', () => {
    expect(validateSettings({ voiceURI: 'en-US' }).voiceURI).toBe('en-US');
    expect(validateSettings({ voiceURI: null }).voiceURI).toBe(null);
    expect(validateSettings({ voiceURI: 42 }).voiceURI).toBe(DEFAULT_SETTINGS.voiceURI);
  });

  it('clamps speechRate to 0.8..1.2', () => {
    expect(validateSettings({ speechRate: 0.5 }).speechRate).toBe(0.8);
    expect(validateSettings({ speechRate: 1.5 }).speechRate).toBe(1.2);
    expect(validateSettings({ speechRate: 1.0 }).speechRate).toBe(1.0);
  });

  it('validates boolean settings', () => {
    expect(validateSettings({ calmMode: true }).calmMode).toBe(true);
    expect(validateSettings({ calmMode: 'yes' }).calmMode).toBe(DEFAULT_SETTINGS.calmMode);
    expect(validateSettings({ privacyMode: false }).privacyMode).toBe(false);
    expect(validateSettings({ setupDone: true }).setupDone).toBe(true);
  });

  it('validates quickPhrases array', () => {
    const valid = ['one', 'two', 'three'];
    expect(validateSettings({ quickPhrases: valid }).quickPhrases).toEqual(valid);

    const tooMany = Array.from({ length: 10 }, (_, i) => `phrase ${i}`);
    expect(validateSettings({ quickPhrases: tooMany }).quickPhrases).toHaveLength(8);

    const tooLong = ['a'.repeat(100)];
    expect(validateSettings({ quickPhrases: tooLong }).quickPhrases).toEqual(
      DEFAULT_SETTINGS.quickPhrases,
    );

    const mixed = ['valid', '', 42, 'also valid'];
    const result = validateSettings({ quickPhrases: mixed });
    expect(result.quickPhrases).toEqual(['valid', 'also valid']);
  });
});

describe('Property: P-SEA-9 (settings validation)', () => {
  it('always returns a valid Settings object', () => {
    fc.assert(
      fc.property(fc.anything(), (raw) => {
        const result = validateSettings(raw);
        expect(result.version).toBe(1);
        expect(result.dwellMs).toBeGreaterThanOrEqual(800);
        expect(result.dwellMs).toBeLessThanOrEqual(2400);
        expect(result.dwellMs % 100).toBe(0);
        expect(['keyboard', 'blink']).toContain(result.inputType);
        expect(typeof result.switchKey).toBe('string');
        expect(result.switchKey.length).toBeGreaterThan(0);
        expect(result.voiceURI === null || typeof result.voiceURI === 'string').toBe(true);
        expect(result.speechRate).toBeGreaterThanOrEqual(0.8);
        expect(result.speechRate).toBeLessThanOrEqual(1.2);
        expect(typeof result.calmMode).toBe('boolean');
        expect(typeof result.privacyMode).toBe('boolean');
        expect(Array.isArray(result.quickPhrases)).toBe(true);
        expect(result.quickPhrases.length).toBeLessThanOrEqual(8);
        result.quickPhrases.forEach((p) => {
          expect(typeof p).toBe('string');
          expect(p.length).toBeGreaterThan(0);
          expect(p.length).toBeLessThanOrEqual(60);
        });
        expect(typeof result.setupDone).toBe('boolean');
      }),
    );
  });

  it('is idempotent for valid settings', () => {
    fc.assert(
      fc.property(fc.anything(), (raw) => {
        const once = validateSettings(raw);
        const twice = validateSettings(once);
        expect(twice).toEqual(once);
      }),
    );
  });
});
