/**
 * One shared Web Audio context for Planchette's sounds. Browsers only allow audio after the person
 * interacts with the page, so the context is created on the first click or key press. Everything
 * here is a no-op where Web Audio does not exist (tests, very old browsers).
 */
let context: AudioContext | null = null;
let master: GainNode | null = null;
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
    master.connect(context.destination);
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
