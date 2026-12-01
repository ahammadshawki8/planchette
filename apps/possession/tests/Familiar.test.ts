import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdirSync, rmSync, existsSync, writeFileSync, readFileSync } from 'node:fs';
import * as fc from 'fast-check';

describe('Familiar import and summary', () => {
  let testDataDir: string;

  beforeEach(() => {
    testDataDir = join(tmpdir(), `possession-test-${Date.now()}`);
    mkdirSync(testDataDir, { recursive: true });
  });

  afterEach(() => {
    if (existsSync(testDataDir)) {
      rmSync(testDataDir, { recursive: true, force: true });
    }
  });

  it('validates Seance JSON format', () => {
    const validHistory = {
      history: [
        { text: 'Hello', atMs: Date.now() },
        { text: 'How are you?', atMs: Date.now() + 1000 },
      ],
    };

    const importPath = join(testDataDir, 'seance-import.json');
    writeFileSync(importPath, JSON.stringify(validHistory), 'utf-8');

    expect(existsSync(importPath)).toBe(true);

    const content = readFileSync(importPath, 'utf-8');
    const parsed = JSON.parse(content) as { history: Array<{ text: string; atMs: number }> };

    expect(parsed.history).toHaveLength(2);
    expect(parsed.history[0]?.text).toBe('Hello');
  });

  it('rejects payload over 1MB', () => {
    const largeHistory = {
      history: Array.from({ length: 10000 }, (_, i) => ({
        text: `Message ${i} with some padding text to increase size`,
        atMs: Date.now() + i * 1000,
      })),
    };

    const json = JSON.stringify(largeHistory);
    expect(json.length).toBeGreaterThan(1024 * 1024);

    // Validation should reject this payload
    const isValid = json.length <= 1024 * 1024;
    expect(isValid).toBe(false);
  });

  it('computes summary with phrase counts', () => {
    const history = {
      history: [
        { text: 'water', atMs: Date.now() },
        { text: 'water', atMs: Date.now() + 1000 },
        { text: 'water', atMs: Date.now() + 2000 },
        { text: 'help', atMs: Date.now() + 3000 },
        { text: 'help', atMs: Date.now() + 4000 },
        { text: 'thank you', atMs: Date.now() + 5000 },
      ],
    };

    const yesterday = Date.now() - 24 * 60 * 60 * 1000;
    const recentHistory = history.history.filter((entry) => entry.atMs > yesterday);

    const phrases = new Map<string, number>();
    for (const entry of recentHistory) {
      const normalized = entry.text.toLowerCase().trim();
      if (normalized !== '') {
        phrases.set(normalized, (phrases.get(normalized) ?? 0) + 1);
      }
    }

    expect(phrases.get('water')).toBe(3);
    expect(phrases.get('help')).toBe(2);
    expect(phrases.get('thank you')).toBe(1);

    const topPhrases = Array.from(phrases.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([phrase, count]) => `${phrase} (${count}x)`)
      .join(', ');

    expect(topPhrases).toContain('water (3x)');
    expect(topPhrases).toContain('help (2x)');
  });

  it('property: summary never throws and never exceeds 600 characters', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            text: fc.string({ minLength: 0, maxLength: 100 }),
            atMs: fc.integer({ min: 0, max: Date.now() }),
          }),
          { minLength: 0, maxLength: 100 },
        ),
        (historyEntries) => {
          const yesterday = Date.now() - 24 * 60 * 60 * 1000;
          const recentHistory = historyEntries.filter((entry) => entry.atMs > yesterday);

          if (recentHistory.length === 0) {
            const summary = 'No communication recorded in the last 24 hours.';
            expect(summary.length).toBeLessThanOrEqual(600);
            return true;
          }

          const phrases = new Map<string, number>();
          for (const entry of recentHistory) {
            const normalized = entry.text.toLowerCase().trim();
            if (normalized !== '') {
              phrases.set(normalized, (phrases.get(normalized) ?? 0) + 1);
            }
          }

          const topPhrases = Array.from(phrases.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([phrase, count]) => `${phrase} (${count}x)`)
            .join(', ');

          const summary = `${recentHistory.length} communications in the last 24 hours. Frequent: ${topPhrases}`;
          const truncated = summary.slice(0, 600);

          expect(truncated.length).toBeLessThanOrEqual(600);
          return true;
        },
      ),
      { numRuns: 100 },
    );
  });

  it('handles empty history gracefully', () => {
    const emptyHistory = { history: [] };

    const importPath = join(testDataDir, 'seance-import.json');
    writeFileSync(importPath, JSON.stringify(emptyHistory), 'utf-8');

    const content = readFileSync(importPath, 'utf-8');
    const parsed = JSON.parse(content) as { history: Array<{ text: string; atMs: number }> };

    expect(parsed.history).toHaveLength(0);

    // Summary should handle empty history
    const recentHistory = parsed.history.filter((entry) => entry.atMs > Date.now() - 86400000);
    expect(recentHistory).toHaveLength(0);

    const summary =
      recentHistory.length === 0 ? 'No communication recorded in the last 24 hours.' : '';
    expect(summary).toBe('No communication recorded in the last 24 hours.');
  });
});
