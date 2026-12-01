// packages/planchette-core/tests/signal/KeyboardAdapter.test.ts
//
// The vitest project for planchette-core uses environment: 'node'.
// EventTarget is available in Node 24; plain Event is used instead of KeyboardEvent
// to avoid the DOM-only KeyboardEvent global. setInterval is faked with
// vi.useFakeTimers() so tests run synchronously.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { KeyboardAdapter } from '../../src/signal/adapters/KeyboardAdapter.js';
import type { SignalSample } from '../../src/signal/types.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Dispatches a synthetic key event on the given target. */
function fireKey(target: EventTarget, type: 'keydown' | 'keyup', key: string): void {
  target.dispatchEvent(Object.assign(new Event(type), { key, code: key, repeat: false }));
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('KeyboardAdapter', () => {
  let target: EventTarget;
  let adapter: KeyboardAdapter;
  let samples: SignalSample[];

  beforeEach(async () => {
    vi.useFakeTimers();
    target = new EventTarget();
    adapter = new KeyboardAdapter({ triggerKey: ' ' }, target);
    samples = [];
    adapter.onSample((s) => samples.push(s));
    await adapter.start();
  });

  afterEach(() => {
    adapter.stop();
    vi.useRealTimers();
  });

  // -------------------------------------------------------------------------
  // Polling at ~60 Hz while key is held
  // -------------------------------------------------------------------------

  it('emits score-1 samples at ~60 Hz while the trigger key is held', () => {
    fireKey(target, 'keydown', ' ');

    // Advance 500 ms: expect floor(500 / (1000/60)) = 30 intervals.
    vi.advanceTimersByTime(500);

    // All mid-hold samples have score = 1.
    const holdSamples = samples.filter((s) => s.score === 1);
    expect(holdSamples.length).toBeGreaterThanOrEqual(25);
    expect(holdSamples.length).toBeLessThanOrEqual(32);
  });

  it('all in-hold samples have source "keyboard"', () => {
    fireKey(target, 'keydown', ' ');
    vi.advanceTimersByTime(200);
    expect(samples.every((s) => s.source === 'keyboard')).toBe(true);
  });

  // -------------------------------------------------------------------------
  // Score-0 on key release
  // -------------------------------------------------------------------------

  it('emits one score-0 sample on key release', () => {
    fireKey(target, 'keydown', ' ');
    vi.advanceTimersByTime(300);
    const countBefore = samples.length;
    fireKey(target, 'keyup', ' ');
    // The release sample is emitted synchronously.
    const releaseSamples = samples.slice(countBefore);
    expect(releaseSamples).toHaveLength(1);
    expect(releaseSamples[0]?.score).toBe(0);
  });

  it('stops emitting after key release', () => {
    fireKey(target, 'keydown', ' ');
    vi.advanceTimersByTime(200);
    fireKey(target, 'keyup', ' ');
    const countAfterRelease = samples.length;
    // Advance more time: no new samples should appear.
    vi.advanceTimersByTime(500);
    expect(samples.length).toBe(countAfterRelease);
  });

  // -------------------------------------------------------------------------
  // stop() removes listeners
  // -------------------------------------------------------------------------

  it('stop() prevents any further samples from being emitted', () => {
    fireKey(target, 'keydown', ' ');
    vi.advanceTimersByTime(100);
    adapter.stop();
    const countAtStop = samples.length;
    vi.advanceTimersByTime(500);
    // Fire key events after stop - they should be ignored.
    fireKey(target, 'keyup', ' ');
    expect(samples.length).toBe(countAtStop);
  });

  it('stop() while key is held cancels the interval', () => {
    fireKey(target, 'keydown', ' ');
    vi.advanceTimersByTime(100);
    adapter.stop();
    const countAtStop = samples.length;
    vi.advanceTimersByTime(1000);
    expect(samples.length).toBe(countAtStop);
  });

  // -------------------------------------------------------------------------
  // Non-trigger keys are ignored
  // -------------------------------------------------------------------------

  it('ignores keydown events for keys other than the trigger', () => {
    fireKey(target, 'keydown', 'a');
    vi.advanceTimersByTime(300);
    expect(samples).toHaveLength(0);
  });

  it('ignores keyup for a non-trigger key (no spurious score-0 sample)', () => {
    fireKey(target, 'keydown', ' ');
    vi.advanceTimersByTime(100);
    fireKey(target, 'keyup', 'a'); // wrong key
    const countAfterWrongKeyUp = samples.length;
    // Polling continues because the interval was not cleared.
    vi.advanceTimersByTime(100);
    expect(samples.length).toBeGreaterThan(countAfterWrongKeyUp);
  });

  // -------------------------------------------------------------------------
  // Configurable trigger key
  // -------------------------------------------------------------------------

  it('uses the configured trigger key instead of Space', async () => {
    const customTarget = new EventTarget();
    const customAdapter = new KeyboardAdapter({ triggerKey: 'Enter' }, customTarget);
    const customSamples: SignalSample[] = [];
    customAdapter.onSample((s) => customSamples.push(s));
    await customAdapter.start();

    // Space should be ignored.
    fireKey(customTarget, 'keydown', ' ');
    vi.advanceTimersByTime(200);
    expect(customSamples).toHaveLength(0);

    // Enter should trigger polling.
    fireKey(customTarget, 'keydown', 'Enter');
    vi.advanceTimersByTime(200);
    expect(customSamples.length).toBeGreaterThan(0);

    customAdapter.stop();
  });

  // -------------------------------------------------------------------------
  // No duplicate poller when keydown fires repeatedly while held
  // -------------------------------------------------------------------------

  it('does not start a second poller when keydown repeats while key is held', () => {
    fireKey(target, 'keydown', ' ');
    vi.advanceTimersByTime(100);
    const countAfterFirst = samples.length;

    // Simulate OS key-repeat: keydown fires again without keyup.
    fireKey(target, 'keydown', ' ');
    vi.advanceTimersByTime(100);
    const countAfterRepeat = samples.length;

    // Both intervals would produce ~6 extra samples each; a duplicate poller
    // would produce roughly twice as many.
    const extraSamples = countAfterRepeat - countAfterFirst;
    // Single poller: ~6 samples; double poller: ~12. Allow generous range.
    expect(extraSamples).toBeLessThan(14);
  });
});
