import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { buildExport, parseImport } from '../src/engine/personalData.js';
import { DEFAULT_SETTINGS } from '../src/data/defaults.js';
import type { EngineState } from '../src/engine/types.js';

const validEngineState = (): EngineState => ({
  chooser: {
    phase: 'scanning',
    groups: [],
    highlightedGroupIndex: 0,
    dwellMs: 1200,
    missedCycles: 0,
    history: [],
    chosen: null,
  },
  candidates: new Map(),
  compose: { text: '', undo: [] },
  speak: { status: 'idle', banner: null },
  history: [
    { text: 'Hello', atMs: Date.now() - 1000 },
    { text: 'How are you', atMs: Date.now() - 500 },
  ],
  settings: DEFAULT_SETTINGS,
  input: { active: 'keyboard', notice: null },
  tour: { running: false, caption: null },
  firstSelectionDone: false,
  storageAvailable: true,
  announcement: null,
  partnerUtterance: '',
  activeBoard: 'spirit',
  boardSelections: [],
});

const validPersonalCacheData = () => ({
  entries: [
    {
      candidateId: 'word:hello',
      label: 'hello',
      kind: 'word',
      selectedAtMs: Date.now() - 2000,
    },
  ],
  halfLifeMs: 86400000,
});

describe('personalData (TASK-SEA-20)', () => {
  describe('buildExport', () => {
    it('creates a valid export with all required fields', () => {
      const state = validEngineState();
      const cache = validPersonalCacheData();
      const result = buildExport(state, cache);

      expect(result.version).toBe(1);
      expect(result.settings).toEqual(state.settings);
      expect(result.quickPhrases).toEqual(state.settings.quickPhrases);
      expect(result.history).toEqual(state.history);
      expect(result.personal).toEqual(cache);
    });
  });

  describe('parseImport', () => {
    it('parses a valid export', () => {
      const state = validEngineState();
      const cache = validPersonalCacheData();
      const exported = buildExport(state, cache);
      const json = JSON.stringify(exported);

      const result = parseImport(json);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.version).toBe(1);
        expect(result.data.settings.dwellMs).toBe(state.settings.dwellMs);
        expect(result.data.history).toHaveLength(2);
        expect(result.data.personal.entries).toHaveLength(1);
      }
    });

    it('rejects files larger than 1 MB', () => {
      const large = JSON.stringify({ data: 'x'.repeat(1024 * 1024 + 1) });
      const result = parseImport(large);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain('too large');
      }
    });

    it('rejects invalid JSON', () => {
      const result = parseImport('not json');
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain('Invalid JSON');
      }
    });

    it('rejects unsupported version', () => {
      const result = parseImport(JSON.stringify({ version: 2 }));
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain('version');
      }
    });

    it('rejects missing personal cache', () => {
      const result = parseImport(
        JSON.stringify({ version: 1, settings: DEFAULT_SETTINGS, quickPhrases: [], history: [] }),
      );
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain('personal');
      }
    });

    it('rejects invalid personal cache format', () => {
      const result = parseImport(
        JSON.stringify({
          version: 1,
          settings: DEFAULT_SETTINGS,
          quickPhrases: [],
          history: [],
          personal: { entries: 'not an array' },
        }),
      );
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain('personal cache');
      }
    });

    it('rejects invalid cache entries', () => {
      const result = parseImport(
        JSON.stringify({
          version: 1,
          settings: DEFAULT_SETTINGS,
          quickPhrases: [],
          history: [],
          personal: {
            entries: [{ candidateId: 'test', label: 'test' }], // missing kind and selectedAtMs
            halfLifeMs: 86400000,
          },
        }),
      );
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain('cache entry');
      }
    });

    it('validates and clamps settings', () => {
      const invalid = {
        version: 1,
        settings: { ...DEFAULT_SETTINGS, dwellMs: 5000 }, // out of range
        quickPhrases: [],
        history: [],
        personal: validPersonalCacheData(),
      };
      const result = parseImport(JSON.stringify(invalid));
      expect(result.ok).toBe(true);
      if (result.ok) {
        // dwellMs should be clamped to max 2400
        expect(result.data.settings.dwellMs).toBe(2400);
      }
    });

    it('filters and validates quick phrases', () => {
      const invalid = {
        version: 1,
        settings: DEFAULT_SETTINGS,
        quickPhrases: [
          'valid',
          'x'.repeat(70), // too long
          '', // empty
          ...Array.from({ length: 10 }, () => 'phrase'), // too many
        ],
        history: [],
        personal: validPersonalCacheData(),
      };
      const result = parseImport(JSON.stringify(invalid));
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.quickPhrases).toHaveLength(8); // max 8
        expect(result.data.quickPhrases.every((p) => p.length <= 60)).toBe(true);
      }
    });

    it('validates history entries', () => {
      const invalid = {
        version: 1,
        settings: DEFAULT_SETTINGS,
        quickPhrases: [],
        history: [
          { text: 'valid', atMs: 123 },
          { text: 'missing time' }, // no atMs
          { atMs: 456 }, // no text
        ],
        personal: validPersonalCacheData(),
      };
      const result = parseImport(JSON.stringify(invalid));
      expect(result.ok).toBe(true);
      if (result.ok) {
        // Only the valid entry should be kept
        expect(result.data.history).toHaveLength(1);
        expect(result.data.history[0]?.text).toBe('valid');
      }
    });
  });

  describe('round-trip property', () => {
    it('parseImport(JSON.stringify(buildExport(x))) preserves data', () => {
      fc.assert(
        fc.property(
          fc.record({
            // Settings keep dwell in 100 ms steps.
            dwellMs: fc.integer({ min: 8, max: 24 }).map((d) => d * 100),
            calmMode: fc.boolean(),
            privacyMode: fc.boolean(),
            // Valid quick phrases are trimmed and non-blank (blank ones are rejected on import).
            quickPhrases: fc.array(
              fc
                .string({ minLength: 1, maxLength: 60 })
                .map((p) => p.trim())
                .filter((p) => p.length > 0),
              {
                minLength: 0,
                maxLength: 8,
              },
            ),
            history: fc.array(
              fc.record({
                text: fc.string({ minLength: 1, maxLength: 100 }),
                atMs: fc.integer({ min: 0, max: Date.now() }),
              }),
              { minLength: 0, maxLength: 20 },
            ),
          }),
          ({ dwellMs, calmMode, privacyMode, quickPhrases, history }) => {
            const state: EngineState = {
              ...validEngineState(),
              settings: { ...DEFAULT_SETTINGS, dwellMs, calmMode, privacyMode, quickPhrases },
              history,
            };
            const cache = validPersonalCacheData();
            const exported = buildExport(state, cache);
            const json = JSON.stringify(exported);
            const result = parseImport(json);

            expect(result.ok).toBe(true);
            if (result.ok) {
              expect(result.data.settings.dwellMs).toBe(dwellMs);
              expect(result.data.settings.calmMode).toBe(calmMode);
              expect(result.data.settings.privacyMode).toBe(privacyMode);
              expect(result.data.quickPhrases).toEqual(quickPhrases);
              expect(result.data.history).toEqual(history);
            }
          },
        ),
      );
    });

    it('parseImport never throws on any string', () => {
      fc.assert(
        fc.property(fc.string({ maxLength: 1000 }), (text) => {
          const result = parseImport(text);
          expect(result).toBeDefined();
          expect(typeof result.ok).toBe('boolean');
        }),
      );
    });
  });
});
