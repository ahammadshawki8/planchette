import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  MAX_IMPORT_BYTES,
  MAX_SUMMARY_CHARS,
  parseSeanceExport,
  summarize,
} from '../backend/src/familiar/familiar.js';

const NOW = new Date(2026, 11, 1, 20, 0, 0).getTime();
const at = (hoursAgo: number): number => NOW - hoursAgo * 60 * 60 * 1000;

describe('parseSeanceExport', () => {
  it('accepts a Seance export', () => {
    const result = parseSeanceExport(JSON.stringify({ history: [{ text: 'Hi', atMs: 1 }] }));
    expect(result).toEqual({ ok: true, history: [{ text: 'Hi', atMs: 1 }] });
  });

  it('rejects invalid JSON, a missing history and malformed entries with 400', () => {
    for (const body of ['{', '{}', '{"history":[{"text":1,"atMs":2}]}', '{"history":[null]}']) {
      const result = parseSeanceExport(body);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.status).toBe(400);
    }
  });

  it('rejects a payload over 1 MB with 413', () => {
    const body = JSON.stringify({ history: [{ text: 'x'.repeat(MAX_IMPORT_BYTES), atMs: 1 }] });
    const result = parseSeanceExport(body);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.status).toBe(413);
  });
});

describe('summarize', () => {
  it('says so when nothing was said in the last 24 hours', () => {
    expect(summarize([{ text: 'old', atMs: at(30) }], NOW)).toBe(
      'No messages in the last 24 hours.',
    );
  });

  it('counts messages, ranks frequent lines and names the busiest part of the day', () => {
    const history = [
      { text: 'I want water', atMs: at(1) },
      { text: 'I want water', atMs: at(2) },
      { text: 'i want WATER ', atMs: at(3) },
      { text: 'Thank you', atMs: at(2.5) },
      { text: 'I am cold', atMs: at(12) },
    ];
    const summary = summarize(history, NOW);
    expect(summary).toContain('5 messages');
    expect(summary).toContain('mostly in the evening');
    expect(summary).toContain('In the last 24 hours they shared 5 messages');
    // Lines that differ only in case or spacing count together, shown as first spoken.
    expect(summary).toContain('"I want water" 3 times');
    expect(summary.indexOf('I want water')).toBeLessThan(summary.indexOf('Thank you'));
  });
});

describe('Property: P-PO-familiar (summary is safe and short)', () => {
  it('never throws, stays ASCII and never exceeds 600 characters', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            text: fc.string({ maxLength: 200 }),
            atMs: fc.integer({ min: NOW - 3 * 24 * 60 * 60 * 1000, max: NOW + 1000 }),
          }),
          { maxLength: 200 },
        ),
        (history) => {
          const summary = summarize(history, NOW);
          expect(summary.length).toBeLessThanOrEqual(MAX_SUMMARY_CHARS);
          expect(/^[\x20-\x7e]*$/.test(summary)).toBe(true);
        },
      ),
    );
  });
});
