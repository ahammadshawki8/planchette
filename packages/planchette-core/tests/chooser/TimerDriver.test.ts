import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TimerDriver } from '../../src/chooser/TimerDriver.js';
import type { ChooserEvent } from '../../src/chooser/types.js';

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('TimerDriver', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('dispatches DWELL_TICK after dwellMs', () => {
    const dispatched: ChooserEvent[] = [];
    const dwellMs = 1200;
    const driver = new TimerDriver(
      (e) => dispatched.push(e),
      () => dwellMs,
    );

    driver.start();
    expect(dispatched).toHaveLength(0);

    vi.advanceTimersByTime(dwellMs);
    expect(dispatched).toHaveLength(1);
    expect(dispatched[0]?.kind).toBe('DWELL_TICK');
  });

  it('continues firing DWELL_TICK on subsequent ticks', () => {
    const dispatched: ChooserEvent[] = [];
    const dwellMs = 500;
    const driver = new TimerDriver(
      (e) => dispatched.push(e),
      () => dwellMs,
    );

    driver.start();
    vi.advanceTimersByTime(dwellMs * 3);
    expect(dispatched.length).toBeGreaterThanOrEqual(3);
  });

  it('changed dwell takes effect on the next tick', () => {
    const dispatched: ChooserEvent[] = [];
    let currentDwell = 1000;
    const driver = new TimerDriver(
      (e) => {
        dispatched.push(e);
        // After first tick, change the dwell.
        currentDwell = 200;
      },
      () => currentDwell,
    );

    driver.start();
    // Advance past the first tick.
    vi.advanceTimersByTime(1000);
    expect(dispatched).toHaveLength(1);

    // The second tick should fire after the new dwell of 200 ms.
    vi.advanceTimersByTime(200);
    expect(dispatched).toHaveLength(2);
  });

  it('stop() cancels the pending tick', () => {
    const dispatched: ChooserEvent[] = [];
    const driver = new TimerDriver(
      (e) => dispatched.push(e),
      () => 1000,
    );

    driver.start();
    driver.stop();
    vi.advanceTimersByTime(2000);
    expect(dispatched).toHaveLength(0);
  });

  it('start() is idempotent (calling it twice does not double-schedule)', () => {
    const dispatched: ChooserEvent[] = [];
    const driver = new TimerDriver(
      (e) => dispatched.push(e),
      () => 1000,
    );

    driver.start();
    driver.start();
    vi.advanceTimersByTime(1000);
    expect(dispatched).toHaveLength(1);
  });

  it('reset() cancels and reschedules from zero', () => {
    const dispatched: ChooserEvent[] = [];
    const driver = new TimerDriver(
      (e) => dispatched.push(e),
      () => 1000,
    );

    driver.start();
    // Advance halfway through the dwell.
    vi.advanceTimersByTime(500);
    expect(dispatched).toHaveLength(0);

    // Reset: the full dwell should start over.
    driver.reset();
    vi.advanceTimersByTime(500);
    // Should not have fired yet (only 500 ms since reset).
    expect(dispatched).toHaveLength(0);

    vi.advanceTimersByTime(500);
    expect(dispatched).toHaveLength(1);
  });

  it('stop() after stop() does not throw', () => {
    const driver = new TimerDriver(
      () => undefined,
      () => 1000,
    );
    driver.start();
    driver.stop();
    expect(() => driver.stop()).not.toThrow();
  });
});
