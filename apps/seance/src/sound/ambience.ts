import { ambientOutput, audio, noiseBuffer, room } from './audio.js';

export type AmbienceMood = 'eerie' | 'calm';

/**
 * Background music, generated live (no audio files): soft chords that slowly crossfade from one
 * to the next in a wide reverb, drifting gently left and right.
 * - eerie: a dark minor progression over a faint low hum and a breath of wind, with the odd
 *   distant bell (its partials slightly out of tune, as old bells are);
 * - calm (calm mode): a warm, open major progression with soft air and an occasional bright chime.
 * Everything fades; nothing starts or stops abruptly. It steps aside (ducks) while Wisp talks or a
 * message is spoken.
 */

/** Chords as frequencies (Hz), low to high. */
const PROGRESSIONS: Record<AmbienceMood, number[][]> = {
  // Am(add9), Fmaj7, Dm9, Esus4: dark, but never harsh.
  eerie: [
    [110, 164.8, 246.9, 261.6],
    [87.3, 130.8, 164.8, 220],
    [73.4, 110, 174.6, 261.6],
    [82.4, 123.5, 164.8, 220],
  ],
  // Cmaj9, Am9, Fmaj9, G6: open and warm.
  calm: [
    [130.8, 196, 246.9, 293.7],
    [110, 164.8, 196, 261.6],
    [87.3, 130.8, 164.8, 220],
    [98, 146.8, 164.8, 246.9],
  ],
};

const CHORD_SECONDS = 16;
const CROSSFADE = 6;

interface ChordVoices {
  gain: GainNode;
  sources: OscillatorNode[];
}

export class Ambience {
  private bus: GainNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private chord: ChordVoices | null = null;
  private chordIndex = 0;
  private chordTimer: number | undefined;
  private bellTimer: number | undefined;
  private mood: AmbienceMood | null = null;
  private tone: BiquadFilterNode | null = null;
  private reverbSend: GainNode | null = null;

  constructor(
    private readonly levels: Record<AmbienceMood, number> = { eerie: 0.075, calm: 0.06 },
  ) {}

  get playing(): AmbienceMood | null {
    return this.mood;
  }

  start(mood: AmbienceMood): void {
    if (this.mood === mood) return;
    this.stop();
    const a = audio();
    const output = ambientOutput();
    if (a === null || output === null) return;
    const { ctx } = a;
    this.mood = mood;

    // Bus: a long fade in, a little dry, mostly through the room, drifting in the stereo field.
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0, ctx.currentTime);
    bus.gain.linearRampToValueAtTime(this.levels[mood], ctx.currentTime + 6);
    const dry = ctx.createGain();
    dry.gain.value = 0.45;
    const send = ctx.createGain();
    send.gain.value = 0.8;
    bus.connect(dry).connect(output);
    bus.connect(send).connect(room(ctx)).connect(output);
    this.bus = bus;
    this.reverbSend = send;

    const pan = ctx.createStereoPanner();
    this.lfo(ctx, pan.pan, 0.021, 0.35);
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = mood === 'eerie' ? 760 : 1500;
    tone.Q.value = 0.3;
    this.lfo(ctx, tone.frequency, 0.033, mood === 'eerie' ? 220 : 350);
    tone.connect(pan).connect(bus);
    this.tone = tone;

    if (mood === 'eerie') this.eerieBed(ctx, bus);
    else this.calmBed(ctx, bus);

    this.chordIndex = 0;
    this.nextChord(ctx, mood);

    const ring = (): void => {
      this.bell(ctx, mood);
      const wait = mood === 'eerie' ? 13000 + Math.random() * 12000 : 9000 + Math.random() * 8000;
      this.bellTimer = window.setTimeout(ring, wait);
    };
    this.bellTimer = window.setTimeout(ring, 7000);
  }

  stop(): void {
    window.clearTimeout(this.bellTimer);
    window.clearTimeout(this.chordTimer);
    const a = audio();
    const bus = this.bus;
    const sources = [...this.sources, ...(this.chord?.sources ?? [])];
    this.bus = null;
    this.sources = [];
    this.chord = null;
    this.mood = null;
    this.tone = null;
    this.reverbSend = null;
    if (a === null || bus === null) return;
    const now = a.ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(bus.gain.value, now);
    bus.gain.linearRampToValueAtTime(0, now + 2.5);
    for (const s of sources) {
      try {
        s.stop(now + 2.6);
      } catch {
        // Already stopped.
      }
    }
    window.setTimeout(() => {
      bus.disconnect();
    }, 3000);
  }

  private keep<T extends AudioScheduledSourceNode>(node: T): T {
    node.start();
    this.sources.push(node);
    return node;
  }

  /** A slow LFO wired to `param`, swinging it by `depth` around its value. */
  private lfo(ctx: AudioContext, param: AudioParam, rate: number, depth: number): void {
    const osc = ctx.createOscillator();
    osc.frequency.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = depth;
    osc.connect(gain).connect(param);
    this.keep(osc);
  }

  /** The next chord fades in over the last one, which fades out and is released. */
  private nextChord(ctx: AudioContext, mood: AmbienceMood): void {
    const tone = this.tone;
    if (tone === null) return;
    const progression = PROGRESSIONS[mood];
    const notes = progression[this.chordIndex % progression.length] ?? [];
    this.chordIndex++;
    const now = ctx.currentTime;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1, now + CROSSFADE);
    gain.connect(tone);
    const sources: OscillatorNode[] = [];
    notes.forEach((freq, i) => {
      // Each note: a pure tone and a softer triangle a few cents away, for warmth and slow beating.
      const layers: ReadonlyArray<readonly [OscillatorType, number, number]> = [
        ['sine', 0, 0.22],
        ['triangle', 5 + i, 0.07],
      ];
      for (const [type, detune, level] of layers) {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = freq;
        osc.detune.value = detune;
        const g = ctx.createGain();
        g.gain.value = level * (i === 0 ? 1.2 : 1);
        osc.connect(g).connect(gain);
        osc.start(now);
        sources.push(osc);
      }
    });

    const previous = this.chord;
    if (previous !== null) {
      previous.gain.gain.cancelScheduledValues(now);
      previous.gain.gain.setValueAtTime(previous.gain.gain.value, now);
      previous.gain.gain.linearRampToValueAtTime(0, now + CROSSFADE);
      for (const s of previous.sources) s.stop(now + CROSSFADE + 0.2);
    }
    this.chord = { gain, sources };
    this.chordTimer = window.setTimeout(() => {
      this.nextChord(ctx, mood);
    }, CHORD_SECONDS * 1000);
  }

  private eerieBed(ctx: AudioContext, bus: GainNode): void {
    // A faint low hum that breathes.
    const hum = ctx.createOscillator();
    hum.frequency.value = 55;
    const humLevel = ctx.createGain();
    humLevel.gain.value = 0.18;
    this.lfo(ctx, humLevel.gain, 0.05, 0.08);
    hum.connect(humLevel).connect(bus);
    this.keep(hum);

    // A breath of wind: soft noise in a slowly wandering band, panned on its own.
    const wind = ctx.createBufferSource();
    wind.buffer = noiseBuffer(ctx, 6);
    wind.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 450;
    band.Q.value = 0.7;
    this.lfo(ctx, band.frequency, 0.037, 220);
    const windLevel = ctx.createGain();
    windLevel.gain.value = 0.16;
    this.lfo(ctx, windLevel.gain, 0.06, 0.1);
    const windPan = ctx.createStereoPanner();
    this.lfo(ctx, windPan.pan, 0.013, 0.6);
    wind.connect(band).connect(windLevel).connect(windPan).connect(bus);
    this.keep(wind);
  }

  private calmBed(ctx: AudioContext, bus: GainNode): void {
    // Soft air, like a quiet room.
    const air = ctx.createBufferSource();
    air.buffer = noiseBuffer(ctx, 6);
    air.loop = true;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 380;
    const airLevel = ctx.createGain();
    airLevel.gain.value = 0.07;
    air.connect(low).connect(airLevel).connect(bus);
    this.keep(air);
  }

  /**
   * A distant bell (eerie) or a bright chime (calm), always a note of the current chord so it
   * belongs to the music. Most of it goes to the room, so it sounds far away.
   */
  private bell(ctx: AudioContext, mood: AmbienceMood): void {
    const bus = this.bus;
    const send = this.reverbSend;
    if (bus === null || send === null) return;
    const progression = PROGRESSIONS[mood];
    const chord =
      progression[(this.chordIndex - 1 + progression.length) % progression.length] ?? [];
    const upper = chord.slice(1);
    const root = upper[Math.floor(Math.random() * upper.length)] ?? 220;
    const freq = root * (mood === 'eerie' ? 2 : 4);
    const now = ctx.currentTime;
    const decay = mood === 'eerie' ? 6 : 4;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(mood === 'eerie' ? 0.16 : 0.12, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, now + decay);
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.2 - 0.6;
    env.connect(pan);
    pan.connect(send);
    const dry = ctx.createGain();
    dry.gain.value = 0.3;
    pan.connect(dry).connect(bus);
    const partials: ReadonlyArray<readonly [number, number]> =
      mood === 'eerie'
        ? [
            [1, 1],
            [2.76, 0.22],
            [5.4, 0.06],
          ]
        : [
            [1, 1],
            [2, 0.18],
            [3, 0.05],
          ];
    for (const [ratio, gain] of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq * ratio;
      const g = ctx.createGain();
      g.gain.value = gain;
      osc.connect(g).connect(env);
      osc.start(now);
      osc.stop(now + decay + 0.1);
    }
  }
}
