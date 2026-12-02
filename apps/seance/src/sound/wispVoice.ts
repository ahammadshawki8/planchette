import type { GhostMood } from '../guide/Ghost.js';
import { audio, duckAmbience } from './audio.js';

/**
 * Wisp talks. Not in words: in a soft, breathy murmur that follows the line it is saying, the way
 * creatures talk in Animal Crossing or Hollow Knight. Each word becomes syllables, each syllable
 * takes the vowel actually written there (a, e, i, o, u), and one continuous voice glides from
 * vowel to vowel with a little "mm" between syllables, short gaps between words and longer pauses
 * at commas and full stops. The pitch moves like speech: small wanders, a slow fall across the
 * sentence, a drop at a full stop and a rise on a question. The mood sets the voice: higher and
 * livelier when happy, slower when thinking, low and slow when sleepy.
 */

type Vowel = 'a' | 'e' | 'i' | 'o' | 'u' | 'm';

/** Formants (Hz) and their levels for a small, high voice; "m" is the closed hum between syllables. */
const FORMANTS: Record<Vowel, [number, number, number]> = {
  a: [850, 1250, 2900],
  e: [580, 2000, 2850],
  i: [360, 2500, 3300],
  o: [560, 950, 2750],
  u: [400, 1000, 2600],
  m: [290, 1300, 2500],
};

interface Voice {
  pitch: number; // Hz at the start of a sentence
  range: number; // semitones the pitch wanders
  syllable: number; // seconds per syllable
}

// A calm, low murmur: little pitch wander, unhurried syllables.
const VOICES: Record<GhostMood, Voice> = {
  idle: { pitch: 245, range: 0.9, syllable: 0.16 },
  wave: { pitch: 262, range: 1.3, syllable: 0.15 },
  happy: { pitch: 262, range: 1.3, syllable: 0.15 },
  thinking: { pitch: 235, range: 0.8, syllable: 0.18 },
  speaking: { pitch: 250, range: 1, syllable: 0.16 },
  alert: { pitch: 230, range: 1, syllable: 0.15 },
  sleepy: { pitch: 210, range: 0.6, syllable: 0.21 },
  love: { pitch: 255, range: 1, syllable: 0.17 },
};

const VOLUME = 0.17;
const MAX_SECONDS = 3.6;

interface Syllable {
  vowel: Vowel;
  /** Pause after it: none inside a word, short between words, long at punctuation. */
  gap: 'none' | 'word' | 'comma' | 'stop' | 'question';
}

/** Splits a line into syllables, keeping the written vowels and the punctuation pauses. */
export function syllables(text: string): Syllable[] {
  const out: Syllable[] = [];
  const words = text.toLowerCase().match(/[a-z']+[.,!?]?/g) ?? [];
  for (const word of words) {
    const groups = word.match(/[aeiouy]+/g) ?? ['m'];
    const count = Math.min(3, groups.length);
    for (let i = 0; i < count; i++) {
      const letter = groups[i]?.[0] ?? 'm';
      const vowel: Vowel = letter === 'y' ? 'i' : (letter as Vowel);
      out.push({ vowel, gap: 'none' });
    }
    const last = out[out.length - 1];
    if (last !== undefined) {
      last.gap = word.endsWith('?')
        ? 'question'
        : word.endsWith('.') || word.endsWith('!')
          ? 'stop'
          : word.endsWith(',')
            ? 'comma'
            : 'word';
    }
  }
  return out;
}

let room: ConvolverNode | null = null;

function reverb(ctx: AudioContext): ConvolverNode {
  if (room !== null && room.context === ctx) return room;
  const seconds = 2.2;
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 4);
    }
  }
  room = ctx.createConvolver();
  room.buffer = impulse;
  return room;
}

/** A seeded random source, so a line always sounds the same. */
function seeded(text: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/**
 * Wisp says `text` in its murmur, in `mood`. Returns a function that fades it out (when the
 * person skips ahead).
 */
export function humLine(text: string, mood: GhostMood): () => void {
  const a = audio();
  const parts = syllables(text);
  if (a === null || parts.length === 0) return () => undefined;
  const { ctx, out } = a;
  const voice = VOICES[mood];
  const random = seeded(`${mood}:${text}`);

  // Long lines speak a little faster, then keep only what fits.
  const natural = parts.length * voice.syllable * 1.25;
  const pace = Math.max(0.75, Math.min(1, MAX_SECONDS / natural));
  const step = voice.syllable * pace;

  // Output: mostly dry, a touch of room.
  const level = ctx.createGain();
  level.gain.value = VOLUME;
  const wet = ctx.createGain();
  wet.gain.value = 0.42;
  level.connect(out);
  level.connect(reverb(ctx)).connect(wet).connect(out);

  // The source: a soft glottal buzz plus breath, both shaped by the same three formants.
  const glottal = ctx.createOscillator();
  glottal.type = 'triangle';
  const smooth = ctx.createBiquadFilter();
  smooth.type = 'lowpass';
  smooth.frequency.value = 1700;
  const buzz = ctx.createGain();
  buzz.gain.value = 0.9;
  glottal.connect(smooth).connect(buzz);

  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * (MAX_SECONDS + 2)), ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const air = ctx.createBufferSource();
  air.buffer = noise;
  const breath = ctx.createGain();
  breath.gain.value = 0.3;
  air.connect(breath);

  const env = ctx.createGain();
  env.gain.value = 0;
  env.connect(level);

  const formants = [0, 1, 2].map((n) => {
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = n === 0 ? 5 : 8;
    const gain = ctx.createGain();
    gain.gain.value = [1, 0.55, 0.18][n] ?? 0.2;
    buzz.connect(band);
    breath.connect(band);
    band.connect(gain).connect(env);
    return band;
  });

  // A gentle vibrato keeps the voice alive.
  const vibrato = ctx.createOscillator();
  vibrato.frequency.value = 4.5;
  const vibratoDepth = ctx.createGain();
  vibratoDepth.gain.value = voice.pitch * 0.006;
  vibrato.connect(vibratoDepth).connect(glottal.frequency);

  const start = ctx.currentTime + 0.05;
  let t = start;
  let sentenceStart = 0;
  glottal.frequency.setValueAtTime(voice.pitch, start);

  for (let i = 0; i < parts.length && t - start < MAX_SECONDS; i++) {
    const part = parts[i]!;
    const progress = Math.min(1, (i - sentenceStart) / 12);
    // Speech pitch: a small wander, falling slowly across the sentence.
    let semitones = (random() * 2 - 1) * voice.range - progress * 1.2;
    if (part.gap === 'question') semitones += 2;
    if (part.gap === 'stop') semitones -= 1.5;
    if (part.gap === 'comma') semitones += 0.5;
    const pitch = voice.pitch * Math.pow(2, semitones / 12);
    glottal.frequency.setTargetAtTime(pitch, t, 0.08);

    // Vowel: the formants glide to it.
    const [f1, f2, f3] = FORMANTS[part.vowel];
    formants[0]?.frequency.setTargetAtTime(f1, t, 0.045);
    formants[1]?.frequency.setTargetAtTime(f2, t, 0.045);
    formants[2]?.frequency.setTargetAtTime(f3, t, 0.045);

    // Loudness: swell into the vowel, then soften into a hum before the next syllable.
    const length = step * (0.85 + random() * 0.3);
    // Syllables flow into each other: a soft swell, never a hard stop.
    env.gain.setTargetAtTime(1, t, 0.05);
    env.gain.setTargetAtTime(0.6, t + length * 0.7, 0.06);
    t += length;

    if (part.gap === 'none') continue;
    // Between words a soft "m"; at punctuation, a real pause.
    formants[0]?.frequency.setTargetAtTime(FORMANTS.m[0], t, 0.03);
    formants[1]?.frequency.setTargetAtTime(FORMANTS.m[1], t, 0.03);
    const pause = part.gap === 'word' ? step * 0.3 : part.gap === 'comma' ? step * 1.3 : step * 2.2;
    env.gain.setTargetAtTime(part.gap === 'word' ? 0.3 : 0.02, t, 0.06);
    t += pause;
    if (part.gap === 'stop' || part.gap === 'question') sentenceStart = i + 1;
  }

  const end = t;
  duckAmbience(end - ctx.currentTime + 0.4);
  env.gain.setTargetAtTime(0, end, 0.12);
  const sources = [glottal, air, vibrato];
  for (const node of sources) {
    node.start(start);
    node.stop(end + 0.8);
  }

  return () => {
    const now = ctx.currentTime;
    env.gain.cancelScheduledValues(now);
    env.gain.setTargetAtTime(0, now, 0.05);
    for (const node of sources) {
      try {
        node.stop(now + 0.3);
      } catch {
        // Already stopped.
      }
    }
  };
}
