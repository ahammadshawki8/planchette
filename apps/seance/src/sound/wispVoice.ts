import type { GhostMood } from '../guide/Ghost.js';
import { audio } from './audio.js';

/**
 * Wisp's voice. Like the characters of Hollow Knight and Silksong, Wisp does not read its lines
 * aloud: each line opens with one short vocal phrase, and the tone and rhythm of that phrase carry
 * the feeling. Here the phrase is a soft, closed-lips hum ("mm-hm-mmm"): a few notes that glide
 * into each other, a warm tone with a little breath, a vibrato that eases in, and a gentle reverb.
 * The mood picks the melody; the line picks small variations, so each line has its own phrase.
 */

/** A melody in semitones from the base note, with each note's length in beats. */
interface Phrase {
  base: number; // Hz
  beat: number; // seconds per beat
  notes: Array<[semitones: number, beats: number]>;
}

const PHRASES: Record<GhostMood, Phrase[]> = {
  idle: [
    {
      base: 262,
      beat: 0.24,
      notes: [
        [0, 1],
        [4, 1],
        [2, 2],
      ],
    },
    {
      base: 262,
      beat: 0.24,
      notes: [
        [2, 1],
        [0, 1],
        [4, 2],
      ],
    },
  ],
  wave: [
    {
      base: 294,
      beat: 0.2,
      notes: [
        [0, 1],
        [4, 1],
        [7, 1],
        [12, 2],
      ],
    },
  ],
  happy: [
    {
      base: 294,
      beat: 0.2,
      notes: [
        [0, 1],
        [4, 1],
        [7, 2],
      ],
    },
    {
      base: 294,
      beat: 0.2,
      notes: [
        [4, 1],
        [7, 1],
        [9, 2],
      ],
    },
  ],
  thinking: [
    {
      base: 247,
      beat: 0.27,
      notes: [
        [2, 1],
        [0, 1],
        [5, 2],
      ],
    },
    {
      base: 247,
      beat: 0.27,
      notes: [
        [0, 1],
        [2, 1],
        [7, 2],
      ],
    },
  ],
  speaking: [
    {
      base: 262,
      beat: 0.22,
      notes: [
        [0, 1],
        [2, 1],
        [0, 1],
        [4, 2],
      ],
    },
    {
      base: 262,
      beat: 0.22,
      notes: [
        [4, 1],
        [2, 1],
        [0, 2],
      ],
    },
  ],
  alert: [
    {
      base: 247,
      beat: 0.22,
      notes: [
        [7, 1],
        [5, 1],
        [3, 2],
      ],
    },
  ],
  sleepy: [
    {
      base: 196,
      beat: 0.4,
      notes: [
        [4, 1],
        [2, 1],
        [0, 3],
      ],
    },
  ],
  love: [
    {
      base: 294,
      beat: 0.26,
      notes: [
        [9, 1],
        [7, 1],
        [4, 1],
        [0, 3],
      ],
    },
  ],
};

const VOLUME = 0.1;

let reverb: ConvolverNode | null = null;
let warmWave: PeriodicWave | null = null;

/** A soft room: two seconds of decaying noise as the impulse response, made once. */
function room(ctx: AudioContext): ConvolverNode {
  if (reverb !== null && reverb.context === ctx) return reverb;
  const seconds = 2.2;
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3);
    }
  }
  reverb = ctx.createConvolver();
  reverb.buffer = impulse;
  return reverb;
}

/** The hum's tone: a strong fundamental and quiet overtones, like humming through closed lips. */
function warm(ctx: AudioContext): PeriodicWave {
  if (warmWave !== null) return warmWave;
  const real = new Float32Array([0, 0, 0, 0, 0, 0]);
  const imag = new Float32Array([0, 1, 0.32, 0.12, 0.05, 0.02]);
  warmWave = ctx.createPeriodicWave(real, imag);
  return warmWave;
}

function pick<T>(items: T[], text: string): T {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return items[h % items.length] ?? (items[0] as T);
}

/**
 * Hums one short phrase for `text` in `mood`. Returns a function that fades it out early (when
 * the person skips ahead). The phrase keeps its own natural length, whatever the line's.
 */
export function humLine(text: string, mood: GhostMood): () => void {
  const a = audio();
  if (a === null || text.trim() === '') return () => undefined;
  const { ctx, out } = a;
  const phrase = pick(PHRASES[mood], text);

  // Output: a little dry, mostly through the soft room.
  const voice = ctx.createGain();
  voice.gain.value = VOLUME;
  const dry = ctx.createGain();
  dry.gain.value = 0.75;
  const wet = ctx.createGain();
  wet.gain.value = 0.45;
  voice.connect(dry).connect(out);
  voice.connect(room(ctx)).connect(wet).connect(out);

  // Tone: warm and dark, with the nasal "mm" resonance lifted a little.
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 1300;
  tone.Q.value = 0.4;
  const nasal = ctx.createBiquadFilter();
  nasal.type = 'peaking';
  nasal.frequency.value = 320;
  nasal.gain.value = 5;
  nasal.Q.value = 1.2;
  const env = ctx.createGain();
  tone.connect(nasal).connect(env).connect(voice);

  const start = ctx.currentTime + 0.04;
  const total = phrase.notes.reduce((sum, [, beats]) => sum + beats * phrase.beat, 0);
  const end = start + total;

  // Two voices a few cents apart, for a soft chorus.
  const oscillators = [0, 7].map((cents) => {
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(warm(ctx));
    osc.detune.value = cents;
    const level = ctx.createGain();
    level.gain.value = cents === 0 ? 1 : 0.35;
    osc.connect(level).connect(tone);
    return osc;
  });

  // Envelope: a slow swell in and a long, soft release.
  env.gain.setValueAtTime(0, start);
  env.gain.linearRampToValueAtTime(1, start + 0.12);

  // The melody glides from note to note (legato), with a soft dip between notes, like "mm-hm".
  let t = start;
  for (const [semitones, beats] of phrase.notes) {
    const freq = phrase.base * Math.pow(2, semitones / 12);
    for (const osc of oscillators) {
      if (t === start) osc.frequency.setValueAtTime(freq, t);
      else osc.frequency.setTargetAtTime(freq, t, 0.035);
    }
    if (t > start) {
      env.gain.setTargetAtTime(0.78, t, 0.02);
      env.gain.setTargetAtTime(1, t + 0.05, 0.05);
    }
    t += beats * phrase.beat;
  }
  env.gain.setTargetAtTime(0, end - 0.05, 0.16);

  // Vibrato that eases in after the first note, as a singer's does.
  const vibrato = ctx.createOscillator();
  vibrato.frequency.value = 5;
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(0, start);
  depth.gain.linearRampToValueAtTime(phrase.base * 0.009, start + 0.5);
  vibrato.connect(depth);
  for (const osc of oscillators) depth.connect(osc.frequency);

  // A little breath under the hum.
  const breath = ctx.createBufferSource();
  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * (total + 1)), ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  breath.buffer = noise;
  const breathBand = ctx.createBiquadFilter();
  breathBand.type = 'bandpass';
  breathBand.frequency.value = 1400;
  breathBand.Q.value = 0.8;
  const breathLevel = ctx.createGain();
  breathLevel.gain.value = 0.035;
  breath.connect(breathBand).connect(breathLevel).connect(env);

  const sources: AudioScheduledSourceNode[] = [...oscillators, vibrato, breath];
  for (const node of sources) {
    node.start(start);
    node.stop(end + 1);
  }

  return () => {
    const now = ctx.currentTime;
    env.gain.cancelScheduledValues(now);
    env.gain.setTargetAtTime(0, now, 0.08);
    for (const node of sources) {
      try {
        node.stop(now + 0.5);
      } catch {
        // Already stopped.
      }
    }
  };
}
