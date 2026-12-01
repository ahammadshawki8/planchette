// packages/planchette-core/src/signal/adapters/KeyboardAdapter.ts

import type { SignalAdapter, SignalSample, SignalSource } from '../types.js';

export interface KeyboardAdapterConfig {
  /** The key name that triggers signals. Defaults to `' '` (Space). */
  triggerKey: string;
}

const DEFAULT_KEY = ' ';
const SAMPLE_INTERVAL_MS = 1000 / 60; // ~16.67 ms for 60 Hz

/**
 * Emits `SignalSample` values in response to keyboard or USB switch events.
 *
 * While the trigger key is held, samples with `score = 1` are emitted at 60 Hz.
 * On key release, one final sample with `score = 0` is emitted.
 *
 * This adapter requires a DOM-compatible `EventTarget` and uses `setInterval`
 * for the 60 Hz polling. It never loads a camera.
 *
 * @param config - Optional config; defaults to Space as the trigger key.
 * @param target - The event target to attach listeners to. Defaults to `globalThis`
 *                 (which is `window` in browsers and an EventEmitter-compatible
 *                 object in Node 24+).
 */
export class KeyboardAdapter implements SignalAdapter {
  readonly source: SignalSource = 'keyboard';

  private readonly triggerKey: string;
  private sampleHandler: ((sample: SignalSample) => void) | null = null;
  private errorHandler: ((error: Error) => void) | null = null;
  private poller: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private readonly target: EventTarget;

  private readonly boundKeyDown: (event: Event) => void;
  private readonly boundKeyUp: (event: Event) => void;

  constructor(config: Partial<KeyboardAdapterConfig> = {}, target?: EventTarget) {
    this.triggerKey = config.triggerKey ?? DEFAULT_KEY;
    this.target = target ?? globalThis;
    this.boundKeyDown = (event: Event) => {
      this.onKeyDown(event);
    };
    this.boundKeyUp = (event: Event) => {
      this.onKeyUp(event);
    };
  }

  /**
   * Registers the sample callback. Must be called before `start()`.
   */
  onSample(handler: (sample: SignalSample) => void): void {
    this.sampleHandler = handler;
  }

  /**
   * Registers the error callback.
   */
  onError(handler: (error: Error) => void): void {
    this.errorHandler = handler;
  }

  /**
   * Attaches keydown and keyup listeners. The adapter begins emitting samples
   * as soon as the trigger key is pressed.
   */
  start(): Promise<void> {
    if (this.running) return Promise.resolve();
    this.running = true;
    this.target.addEventListener('keydown', this.boundKeyDown);
    this.target.addEventListener('keyup', this.boundKeyUp);
    return Promise.resolve();
  }

  /**
   * Removes event listeners and stops any active polling. No further samples
   * are emitted after this call.
   */
  stop(): void {
    if (!this.running) return;
    this.running = false;
    this.target.removeEventListener('keydown', this.boundKeyDown);
    this.target.removeEventListener('keyup', this.boundKeyUp);
    this.stopPoller();
  }

  private onKeyDown(event: Event): void {
    const key = (event as { key?: string }).key;
    if (key !== this.triggerKey) return;
    if (this.poller !== null) return; // already polling

    this.poller = setInterval(() => {
      this.emit(1.0);
    }, SAMPLE_INTERVAL_MS);
  }

  private onKeyUp(event: Event): void {
    const key = (event as { key?: string }).key;
    if (key !== this.triggerKey) return;
    this.stopPoller();
    this.emit(0.0);
  }

  private stopPoller(): void {
    if (this.poller !== null) {
      clearInterval(this.poller);
      this.poller = null;
    }
  }

  private emit(score: number): void {
    if (this.sampleHandler === null) return;
    this.sampleHandler({
      score,
      timestampMs: performance.now(),
      source: 'keyboard',
    });
  }
}
