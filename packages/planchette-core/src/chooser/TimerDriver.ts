import type { ChooserEvent } from './types.js';

/**
 * Wires real timers to the chooser state machine.
 *
 * Uses setTimeout (not setInterval) so a changed dwell interval takes effect
 * on the very next tick rather than being locked to the current interval.
 *
 * Tests replace TimerDriver with a stub that fires ticks synchronously.
 */
export class TimerDriver {
  private timerId: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly dispatch: (event: ChooserEvent) => void,
    private readonly getDwellMs: () => number,
  ) {}

  /** Schedules the first DWELL_TICK if not already running. */
  start(): void {
    if (this.timerId !== null) return;
    this.schedule();
  }

  /** Cancels the pending tick. */
  stop(): void {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  /** Cancels the pending tick and immediately reschedules. */
  reset(): void {
    this.stop();
    this.schedule();
  }

  private schedule(): void {
    const delay = this.getDwellMs();
    this.timerId = setTimeout(() => {
      this.timerId = null;
      this.dispatch({ kind: 'DWELL_TICK' });
      // Schedule the next tick using the current dwell (may have changed).
      this.schedule();
    }, delay);
  }
}
