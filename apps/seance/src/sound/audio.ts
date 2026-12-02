/**
 * One shared Web Audio context for Planchette's sounds. Browsers only allow audio after the person
 * interacts with the page, so the context is created on the first click or key press. Everything
 * here is a no-op where Web Audio does not exist (tests, very old browsers).
 */
let context: AudioContext | null = null;
let master: GainNode | null = null;
/** The background's own stage, so it can step aside (duck) while Wisp or a message speaks. */
let ambientStage: GainNode | null = null;
let duckRelease: number | undefined;
const readyListeners = new Set<() => void>();

type AudioContextCtor = new () => AudioContext;

function audioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** The running context and master gain, or null before the first interaction. */
export function audio(): { ctx: AudioContext; out: GainNode } | null {
  return context !== null && master !== null ? { ctx: context, out: master } : null;
}

/** Where background sound plays: through the ducking stage. */
export function ambientOutput(): AudioNode | null {
  return ambientStage;
}

/**
 * Lowers the background smoothly for about `seconds` (while Wisp talks or a line is spoken), then
 * lets it swell back. Overlapping calls extend the dip.
 */
export function duckAmbience(seconds: number): void {
  const a = audio();
  if (a === null || ambientStage === null) return;
  const now = a.ctx.currentTime;
  ambientStage.gain.cancelScheduledValues(now);
  ambientStage.gain.setTargetAtTime(0.35, now, 0.25);
  window.clearTimeout(duckRelease);
  duckRelease = window.setTimeout(() => {
    const ctx = audio()?.ctx;
    if (ctx === undefined || ambientStage === null) return;
    ambientStage.gain.setTargetAtTime(1, ctx.currentTime, 1.2);
  }, seconds * 1000);
}

/** Runs `listener` once audio is allowed (immediately if it already is). Returns unsubscribe. */
export function whenAudioReady(listener: () => void): () => void {
  if (audio() !== null) {
    listener();
    return () => undefined;
  }
  readyListeners.add(listener);
  return () => {
    readyListeners.delete(listener);
  };
}

function unlock(): void {
  const Ctor = audioContextCtor();
  if (Ctor === null) return;
  if (context === null) {
    context = new Ctor();
    master = context.createGain();
    master.gain.value = 1;
    // A gentle limiter keeps every sound soft at the edges, whatever plays together.
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.knee.value = 12;
    limiter.ratio.value = 4;
    limiter.attack.value = 0.01;
    limiter.release.value = 0.4;
    master.connect(limiter).connect(context.destination);
    ambientStage = context.createGain();
    ambientStage.gain.value = 1;
    ambientStage.connect(master);
  }
  void context.resume().then(() => {
    for (const listener of readyListeners) listener();
    readyListeners.clear();
  });
}

/** Call once at startup: the first pointer or key press unlocks audio. */
export function installAudioUnlock(): void {
  if (typeof window === 'undefined' || audioContextCtor() === null) return;
  const onFirst = (): void => {
    window.removeEventListener('pointerdown', onFirst, true);
    window.removeEventListener('keydown', onFirst, true);
    unlock();
  };
  window.addEventListener('pointerdown', onFirst, true);
  window.addEventListener('keydown', onFirst, true);
}

let sharedRoom: ConvolverNode | null = null;

/** A soft, wide room: a few seconds of decaying stereo noise as the impulse response, made once. */
export function room(ctx: AudioContext, seconds = 3.5): ConvolverNode {
  if (sharedRoom !== null && sharedRoom.context === ctx) return sharedRoom;
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2.6);
    }
  }
  sharedRoom = ctx.createConvolver();
  sharedRoom.buffer = impulse;
  return sharedRoom;
}

/** A buffer of soft noise, used for wind and air. */
export function noiseBuffer(ctx: AudioContext, seconds = 4): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Brown-ish noise: random steps, smoothed, so it sounds like air rather than hiss.
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.5;
  }
  return buffer;
}
