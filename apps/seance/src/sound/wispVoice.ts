import type { GhostMood } from '../guide/Ghost.js';
import { audio } from './audio.js';

/**
 * Wisp's voice: a murmured, sung gibberish, the way characters "talk" in games like Hollow Knight.
 * Each line is a run of short hummed syllables (mm, oo, ah, eh) on a little melody. The melody is
 * seeded from the line, so a line always sounds the same, and the mood picks the style: bright and
 * bouncy when happy, a rising question when thinking, quick and low when alarmed.
 */

interface Style {
  base: number; // Hz
  step: number; // seconds per syllable
  scale: number[]; // semitone steps the melody walks on
  vowels: Vowel[];
  contour: 'flat' | 'rise' | 'fall' | 'bounce';
  wave: OscillatorType;
  volume: number;
}

type Vowel = 'mm' | 'oo' | 'ah' | 'eh';

// Formant pairs (F1, F2) for each sound; "mm" is the closed hum.
const FORMANTS: Record<Vowel, [number, number]> = {
  mm: [260, 900],
  oo: [320, 800],
  ah: [750, 1200],
  eh: [530, 1850],
};

const PENTATONIC = [0, 2, 4, 7, 9, 12];
const MINOR = [0, 2, 3, 5, 7, 10, 12];

const STYLES: Record<GhostMood, Style> = {
  idle: {
    base: 330,
    step: 0.12,
    scale: PENTATONIC,
    vowels: ['mm', 'oo', 'mm', 'ah'],
    contour: 'flat',
    wave: 'sawtooth',
    volume: 0.47,
  },
  wave: {
    base: 440,
    step: 0.1,
    scale: PENTATONIC,
    vowels: ['ah', 'eh', 'mm'],
    contour: 'bounce',
    wave: 'sawtooth',
    volume: 0.49,
  },
  happy: {
    base: 440,
    step: 0.1,
    scale: PENTATONIC,
    vowels: ['ah', 'eh', 'oo'],
    contour: 'bounce',
    wave: 'sawtooth',
    volume: 0.49,
  },
  thinking: {
    base: 300,
    step: 0.15,
    scale: PENTATONIC,
    vowels: ['mm', 'oo', 'mm'],
    contour: 'rise',
    wave: 'sawtooth',
    volume: 0.45,
  },
  speaking: {
    base: 370,
    step: 0.11,
    scale: PENTATONIC,
    vowels: ['ah', 'eh', 'oo', 'mm'],
    contour: 'flat',
    wave: 'sawtooth',
    volume: 0.47,
  },
  alert: {
    base: 262,
    step: 0.09,
    scale: MINOR,
    vowels: ['eh', 'ah', 'mm'],
    contour: 'fall',
    wave: 'sawtooth',
    volume: 0.22,
  },
  sleepy: {
    base: 220,
    step: 0.2,
    scale: PENTATONIC,
    vowels: ['mm', 'oo'],
    contour: 'fall',
    wave: 'sine',
    volume: 0.25,
  },
  love: {
    base: 392,
    step: 0.13,
    scale: PENTATONIC,
    vowels: ['oo', 'mm', 'ah'],
    contour: 'fall',
    wave: 'sine',
    volume: 0.47,
  },
};

/** A small seeded random generator, so the same line hums the same tune. */
function seeded(text: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/**
 * Hums `text` in `mood`, about as long as the line takes to type out. Returns a function that
 * stops it early (when the person skips ahead).
 */
export function humLine(text: string, mood: GhostMood, durationS: number): () => void {
  const a = audio();
  if (a === null || text.trim() === '') return () => undefined;
  const { ctx, out } = a;
  const style = STYLES[mood];
  const random = seeded(`${mood}:${text}`);

  // Words become syllable groups with short breaths between them, like speech.
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  const maxSyllables = Math.max(4, Math.floor(Math.min(durationS, 4.5) / style.step));
  const voice = ctx.createGain();
  voice.gain.value = style.volume;
  voice.connect(out);

  const nodes: AudioScheduledSourceNode[] = [];
  let t = ctx.currentTime + 0.03;
  let degree = 2;
  let count = 0;

  for (let w = 0; w < words.length && count < maxSyllables; w++) {
    const syllables = Math.max(1, Math.min(3, Math.round((words[w]?.length ?? 1) / 3)));
    for (let s = 0; s < syllables && count < maxSyllables; s++, count++) {
      // The melody walks the scale; the contour bends the whole line.
      degree = Math.max(0, Math.min(style.scale.length - 1, degree + Math.round(random() * 2 - 1)));
      const progress = count / maxSyllables;
      let bend = 0;
      if (style.contour === 'rise') bend = progress > 0.75 ? (progress - 0.75) * 16 : 0;
      if (style.contour === 'fall') bend = -progress * 4;
      if (style.contour === 'bounce') bend = count % 2 === 0 ? 2 : 0;
      const semitones = (style.scale[degree] ?? 0) + bend;
      const freq = style.base * Math.pow(2, semitones / 12);
      const vowel = style.vowels[Math.floor(random() * style.vowels.length)] ?? 'mm';
      const length = style.step * (0.75 + random() * 0.35);
      nodes.push(syllable(ctx, voice, t, length, freq, vowel, style.wave));
      t += style.step;
    }
    t += style.step * 0.6; // a breath between words
  }

  const end = t + 0.3;
  return () => {
    const now = ctx.currentTime;
    voice.gain.cancelScheduledValues(now);
    voice.gain.setTargetAtTime(0, now, 0.03);
    for (const node of nodes) {
      try {
        node.stop(Math.min(end, now + 0.15));
      } catch {
        // Already stopped.
      }
    }
  };
}

function syllable(
  ctx: AudioContext,
  out: AudioNode,
  at: number,
  length: number,
  freq: number,
  vowel: Vowel,
  wave: OscillatorType,
): AudioScheduledSourceNode {
  const osc = ctx.createOscillator();
  osc.type = wave;
  // A little scoop into the note and a gentle vibrato make it sound sung, not beeped.
  osc.frequency.setValueAtTime(freq * 0.94, at);
  osc.frequency.exponentialRampToValueAtTime(freq, at + 0.04);
  const vibrato = ctx.createOscillator();
  vibrato.frequency.value = 5.5;
  const vibratoDepth = ctx.createGain();
  vibratoDepth.gain.value = freq * 0.012;
  vibrato.connect(vibratoDepth).connect(osc.frequency);

  // Two formant filters shape the buzz into a vowel.
  const [f1, f2] = FORMANTS[vowel];
  const body = ctx.createGain();
  for (const [f, q, g] of [
    [f1, 6, 1],
    [f2, 9, 0.5],
  ] as const) {
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = f;
    band.Q.value = q;
    const level = ctx.createGain();
    level.gain.value = g;
    osc.connect(band).connect(level).connect(body);
  }
  const soften = ctx.createBiquadFilter();
  soften.type = 'lowpass';
  soften.frequency.value = 2400;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(1, at + 0.02);
  env.gain.setValueAtTime(1, at + length * 0.6);
  env.gain.exponentialRampToValueAtTime(0.001, at + length);
  body.connect(soften).connect(env).connect(out);

  osc.start(at);
  vibrato.start(at);
  osc.stop(at + length + 0.05);
  vibrato.stop(at + length + 0.05);
  return osc;
}
