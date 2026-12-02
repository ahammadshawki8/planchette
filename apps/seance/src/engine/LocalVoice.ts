import type { KokoroReply } from './kokoro.worker.js';

/**
 * The on-device natural voice (Kokoro in a background worker). It loads lazily, the first time a
 * natural voice is wanted; until the model is ready, `synthesize` answers null at once so the
 * device voice can speak instead of keeping anyone waiting.
 */
export interface LocalVoice {
  /** Starts downloading and loading the model in the background (safe to call often). */
  warmUp(): void;
  /** WAV audio for `text`, or null when the voice is not ready or fails. */
  synthesize(text: string, voice: string): Promise<Blob | null>;
}

export class KokoroVoice implements LocalVoice {
  private worker: Worker | null = null;
  private ready = false;
  private failed = false;
  private nextId = 1;
  private readonly pending = new Map<number, (audio: Blob | null) => void>();

  private start(): Worker | null {
    if (this.failed) return null;
    if (this.worker !== null) return this.worker;
    if (typeof Worker === 'undefined') {
      this.failed = true;
      return null;
    }
    try {
      this.worker = new Worker(new URL('./kokoro.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      this.failed = true;
      return null;
    }
    this.worker.addEventListener('message', (event: MessageEvent<KokoroReply>) => {
      const reply = event.data;
      if (reply.kind === 'ready') {
        this.ready = true;
        console.info('[Planchette] The natural voice made on this device is ready.');
      } else if (reply.kind === 'audio') {
        this.pending.get(reply.id)?.(reply.audio);
        this.pending.delete(reply.id);
      } else if (reply.id !== undefined) {
        this.pending.get(reply.id)?.(null);
        this.pending.delete(reply.id);
      } else {
        // The model could not load (offline on first use, or an unsupported browser).
        console.warn('[Planchette] The on-device voice could not load:', reply.message);
        this.failed = true;
        this.worker?.terminate();
        this.worker = null;
      }
    });
    this.worker.addEventListener('error', (event) => {
      console.warn('[Planchette] The on-device voice worker failed:', event.message);
      this.failed = true;
    });
    this.worker.postMessage({ kind: 'load' });
    return this.worker;
  }

  warmUp(): void {
    this.start();
  }

  synthesize(text: string, voice: string): Promise<Blob | null> {
    const worker = this.start();
    if (worker === null || !this.ready) return Promise.resolve(null);
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      worker.postMessage({ kind: 'speak', id, text, voice });
      // Never hold a message back for long: after 8 s the device voice takes over.
      window.setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          resolve(null);
        }
      }, 8000);
    });
  }
}
