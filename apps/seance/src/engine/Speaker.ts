import { aiVoiceId, bestDeviceVoice, localVoiceId, type AiVoiceId } from './voices.js';
import type { LocalVoice } from './LocalVoice.js';
import { duckAmbience } from '../sound/audio.js';

export interface SpeakOptions {
  voiceURI: string | null;
  rate: number;
  /** Privacy mode: the text must not leave the device, so only the device voice is used. */
  privacy?: boolean;
}

export interface Speaker {
  readonly available: boolean;
  voices(): SpeechSynthesisVoice[];
  speak(text: string, opts: SpeakOptions): Promise<void>;
  /** Optional: start getting the audio ready (called while the person confirms). */
  prepare?(text: string, opts: SpeakOptions): void;
  /** Optional: load voices in the background soon after start. */
  warmUp?(opts: SpeakOptions): void;
}

export class WebSpeaker implements Speaker {
  public readonly available: boolean;
  private currentVoices: SpeechSynthesisVoice[] = [];

  constructor() {
    this.available =
      typeof speechSynthesis !== 'undefined' &&
      speechSynthesis !== null &&
      typeof SpeechSynthesisUtterance !== 'undefined';
    if (this.available) {
      this.updateVoices();
      speechSynthesis.addEventListener('voiceschanged', () => this.updateVoices());
    }
  }

  private updateVoices(): void {
    this.currentVoices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
  }

  voices(): SpeechSynthesisVoice[] {
    return this.currentVoices;
  }

  stop(): void {
    if (this.available) speechSynthesis.cancel();
  }

  speak(text: string, opts: SpeakOptions): Promise<void> {
    if (!this.available) {
      return Promise.resolve();
    }

    speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = opts.rate;

    // A chosen device voice, else the most natural one this device has (neural voices first).
    const chosen =
      opts.voiceURI === null
        ? undefined
        : this.currentVoices.find((v) => v.voiceURI === opts.voiceURI);
    const voice = chosen ?? bestDeviceVoice(this.currentVoices);
    if (voice) {
      utterance.voice = voice;
    }

    return new Promise<void>((resolve) => {
      utterance.addEventListener('end', () => resolve());
      utterance.addEventListener('error', (err) => {
        console.error('Speech synthesis error:', err);
        resolve();
      });
      speechSynthesis.speak(utterance);
    });
  }
}

/** The parts of an audio element the natural speaker uses (injectable for tests). */
export interface AudioLike {
  playbackRate: number;
  play(): Promise<void>;
  pause(): void;
  addEventListener(type: 'ended' | 'error', listener: () => void): void;
}

export interface NaturalSpeakerDeps {
  fetch?: typeof fetch;
  createAudio?: (url: string) => AudioLike;
  createObjectURL?: (blob: Blob) => string;
  revokeObjectURL?: (url: string) => void;
  isOnline?: () => boolean;
  timeoutMs?: number;
  /** The on-device natural voice (Kokoro), used when the AI voice is unavailable. */
  local?: LocalVoice;
  now?: () => number;
}

/** After the AI voice fails, skip it for this long so each message is not held back by it. */
const AI_RETRY_MS = 5 * 60_000;

const MAX_CACHED_LINES = 24;

/**
 * Speaks with a natural AI voice (Orpheus through the Worker's /api/speak) and falls back to the
 * device voice whenever that is not possible: privacy mode, offline, a device voice chosen, or
 * the request failing or taking too long.
 */
export class NaturalSpeaker implements Speaker {
  public readonly available = true;
  private readonly audioCache = new Map<string, Promise<Blob | null>>();
  private current: AudioLike | null = null;
  private readonly fetchImpl: typeof fetch;
  private readonly createAudio: (url: string) => AudioLike;
  private readonly createObjectURL: (blob: Blob) => string;
  private readonly revokeObjectURL: (url: string) => void;
  private readonly isOnline: () => boolean;
  private readonly timeoutMs: number;
  private readonly local: LocalVoice | undefined;
  private readonly now: () => number;
  private aiFailedAt = -Infinity;
  private readonly localCache = new Map<string, Promise<Blob | null>>();

  constructor(
    private readonly device: WebSpeaker | Speaker,
    deps: NaturalSpeakerDeps = {},
  ) {
    this.fetchImpl = deps.fetch ?? ((input, init) => fetch(input, init));
    this.createAudio = deps.createAudio ?? ((url) => new Audio(url));
    this.createObjectURL = deps.createObjectURL ?? ((blob) => URL.createObjectURL(blob));
    this.revokeObjectURL = deps.revokeObjectURL ?? ((url) => URL.revokeObjectURL(url));
    this.isOnline = deps.isOnline ?? (() => typeof navigator === 'undefined' || navigator.onLine);
    this.timeoutMs = deps.timeoutMs ?? 4000;
    this.local = deps.local;
    this.now = deps.now ?? (() => Date.now());
  }

  /** Starts loading the on-device voice in the background, so it is ready when needed. */
  warmUp(opts: SpeakOptions): void {
    if (localVoiceId(opts.voiceURI) !== null) this.local?.warmUp();
  }

  voices(): SpeechSynthesisVoice[] {
    return this.device.voices();
  }

  private aiVoice(opts: SpeakOptions): AiVoiceId | null {
    if (opts.privacy === true || !this.isOnline()) return null;
    if (this.now() - this.aiFailedAt < AI_RETRY_MS) return null;
    return aiVoiceId(opts.voiceURI);
  }

  prepare(text: string, opts: SpeakOptions): void {
    if (text.trim() === '') return;
    const voice = this.aiVoice(opts);
    const local = localVoiceId(opts.voiceURI);
    if (voice !== null) {
      // If the AI voice turns out to be unavailable, start the on-device voice right away.
      void this.audioFor(text, voice).then((blob) => {
        if (blob !== null) return;
        this.aiFailedAt = this.now();
        if (local !== null) void this.localFor(text, local);
      });
    } else if (local !== null) {
      void this.localFor(text, local);
    }
  }

  private localFor(text: string, voice: string): Promise<Blob | null> {
    if (this.local === undefined) return Promise.resolve(null);
    const key = `local:${voice}:${text}`;
    const cached = this.localCache.get(key);
    if (cached !== undefined) return cached;
    const pending = this.local.synthesize(text, voice);
    this.localCache.set(key, pending);
    void pending.then((blob) => {
      if (blob === null) this.localCache.delete(key);
    });
    if (this.localCache.size > 24) {
      const oldest = this.localCache.keys().next().value;
      if (oldest !== undefined) this.localCache.delete(oldest);
    }
    return pending;
  }

  async speak(text: string, opts: SpeakOptions): Promise<void> {
    this.stop();
    // The background steps aside while the message is said (about 70 ms a character).
    duckAmbience(Math.min(12, 1 + text.length * 0.07));
    const voice = this.aiVoice(opts);
    if (voice !== null) {
      const audio = await this.audioFor(text, voice);
      if (audio !== null && (await this.play(audio, opts.rate))) return;
      if (audio === null) this.aiFailedAt = this.now();
    }
    // Next, the natural voice made on this device (also fine in privacy mode).
    const local = localVoiceId(opts.voiceURI);
    if (local !== null) {
      const audio = await this.localFor(text, local);
      if (audio !== null && (await this.play(audio, opts.rate))) return;
    }
    // A device voice was chosen, or no natural voice is ready: let the device pick its best.
    const deviceVoice = aiVoiceId(opts.voiceURI) === null ? opts.voiceURI : null;
    await this.device.speak(text, { voiceURI: deviceVoice, rate: opts.rate });
  }

  private stop(): void {
    this.current?.pause();
    this.current = null;
    if (this.device instanceof WebSpeaker) this.device.stop();
  }

  private audioFor(text: string, voice: AiVoiceId): Promise<Blob | null> {
    const key = `${voice}\n${text}`;
    const cached = this.audioCache.get(key);
    if (cached !== undefined) return cached;

    const pending = this.fetchAudio(text, voice);
    this.audioCache.set(key, pending);
    // A failure is not cached, so the next attempt can try the network again.
    void pending.then((blob) => {
      if (blob === null) this.audioCache.delete(key);
    });
    if (this.audioCache.size > MAX_CACHED_LINES) {
      const oldest = this.audioCache.keys().next().value;
      if (oldest !== undefined) this.audioCache.delete(oldest);
    }
    return pending;
  }

  private async fetchAudio(text: string, voice: AiVoiceId): Promise<Blob | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, this.timeoutMs);
    try {
      const res = await this.fetchImpl('/api/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice }),
        signal: controller.signal,
      });
      if (!res.ok || !(res.headers.get('Content-Type') ?? '').startsWith('audio/')) return null;
      return await res.blob();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  /** Plays the audio; false when the browser refuses (for example an autoplay rule). */
  private async play(blob: Blob, rate: number): Promise<boolean> {
    const url = this.createObjectURL(blob);
    const audio = this.createAudio(url);
    audio.playbackRate = rate;
    this.current = audio;
    const done = new Promise<void>((resolve) => {
      audio.addEventListener('ended', () => {
        resolve();
      });
      audio.addEventListener('error', () => {
        resolve();
      });
    });
    try {
      await audio.play();
    } catch {
      this.revokeObjectURL(url);
      return false;
    }
    await done;
    this.revokeObjectURL(url);
    return true;
  }
}

export class FakeSpeaker implements Speaker {
  public readonly available = true;
  public calls: Array<{ text: string; opts: SpeakOptions }> = [];

  voices(): SpeechSynthesisVoice[] {
    return [];
  }

  speak(text: string, opts: SpeakOptions): Promise<void> {
    this.calls.push({ text, opts });
    return Promise.resolve();
  }
}
