import type { SignalAdapter, SignalSample, SignalSource } from '@planchette/core';

const SAMPLE_INTERVAL_MS = 1000 / 60; // ~16.67 ms for 60 Hz

/**
 * A SignalAdapter that emits controlled sequences of samples for the tour (REQ-7.3).
 *
 * When `hold(ms)` is called, it emits `score = 1.0` samples at 60 Hz for the given duration,
 * then one final `score = 0.0` sample. Timestamps come from an injected clock (defaults to
 * performance.now for production, Date.now for Vitest fake timers).
 */
export class ScriptedAdapter implements SignalAdapter {
  readonly source: SignalSource = 'keyboard';

  private sampleHandler: ((sample: SignalSample) => void) | null = null;
  private errorHandler: ((error: Error) => void) | null = null;
  private poller: ReturnType<typeof setInterval> | null = null;
  private holdUntilMs: number | null = null;

  constructor(private readonly clock: () => number = () => performance.now()) {}

  start(): Promise<void> {
    this.poller = setInterval(() => {
      this.tick();
    }, SAMPLE_INTERVAL_MS);
    return Promise.resolve();
  }

  stop(): void {
    if (this.poller !== null) {
      clearInterval(this.poller);
      this.poller = null;
    }
    this.holdUntilMs = null;
  }

  onSample(handler: (sample: SignalSample) => void): void {
    this.sampleHandler = handler;
  }

  onError(handler: (error: Error) => void): void {
    this.errorHandler = handler;
  }

  /**
   * Holds the signal high for the given duration, then releases it.
   * Emits `score = 1.0` at 60 Hz while held, then one `score = 0.0` sample on release.
   */
  hold(ms = 400): void {
    const now = this.clock();
    this.holdUntilMs = now + ms;
  }

  private tick(): void {
    if (!this.sampleHandler) return;
    const now = this.clock();

    if (this.holdUntilMs !== null) {
      if (now < this.holdUntilMs) {
        this.sampleHandler({ score: 1.0, timestampMs: now, source: 'keyboard' });
      } else {
        this.sampleHandler({ score: 0.0, timestampMs: now, source: 'keyboard' });
        this.holdUntilMs = null;
      }
    }
  }
}
