import { audio, noiseBuffer } from './audio.js';

export type AmbienceMood = 'eerie' | 'calm';

/**
 * Quiet background sound, generated live (no audio files):
 * - eerie: a low drone that slowly breathes, a faint wind, and now and then a distant bell with
 *   an echo;
 * - calm (calm mode): a warm major pad, soft air, and the odd bright chime.
 * Kept well under speech level; fades in and out.
 */
export class Ambience {
  private bus: GainNode | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private bellTimer: number | undefined;
  private mood: AmbienceMood | null = null;

  constructor(private readonly level = 0.07) {}

  get playing(): AmbienceMood | null {
    return this.mood;
  }

  start(mood: AmbienceMood): void {
    if (this.mood === mood) return;
    this.stop();
    const a = audio();
    if (a === null) return;
    const { ctx, out } = a;
    this.mood = mood;

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0, ctx.currentTime);
    bus.gain.linearRampToValueAtTime(this.level, ctx.currentTime + 4);
    bus.connect(out);
    this.bus = bus;

    // A shared echo for bells and chimes.
    const echo = ctx.createDelay(2);
    echo.delayTime.value = mood === 'eerie' ? 0.62 : 0.45;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.42;
    echo.connect(feedback).connect(echo);
    echo.connect(bus);

    if (mood === 'eerie') this.eerie(ctx, bus);
    else this.calm(ctx, bus);

    const ring = (): void => {
      this.bell(ctx, bus, echo, mood);
      const wait = mood === 'eerie' ? 14000 + Math.random() * 12000 : 9000 + Math.random() * 9000;
      this.bellTimer = window.setTimeout(ring, wait);
    };
    this.bellTimer = window.setTimeout(ring, 5000);
  }

  stop(): void {
    window.clearTimeout(this.bellTimer);
    const a = audio();
    const bus = this.bus;
    const sources = this.sources;
    this.bus = null;
    this.sources = [];
    this.mood = null;
    if (a === null || bus === null) return;
    const now = a.ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setTargetAtTime(0, now, 0.6);
    for (const s of sources) {
      try {
        s.stop(now + 3);
      } catch {
        // Already stopped.
      }
    }
    window.setTimeout(() => {
      bus.disconnect();
    }, 3500);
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

  private eerie(ctx: AudioContext, bus: GainNode): void {
    // Drone: a low fifth plus a slightly detuned, filtered saw that slowly opens and closes.
    const drone = ctx.createBiquadFilter();
    drone.type = 'lowpass';
    drone.frequency.value = 260;
    drone.Q.value = 4;
    this.lfo(ctx, drone.frequency, 0.04, 140);
    const droneLevel = ctx.createGain();
    droneLevel.gain.value = 0.55;
    this.lfo(ctx, droneLevel.gain, 0.07, 0.2);
    drone.connect(droneLevel).connect(bus);
    for (const [freq, type, gain] of [
      [55, 'sine', 0.9],
      [82.4, 'sine', 0.5],
      [110.6, 'sawtooth', 0.18],
      [109.4, 'sawtooth', 0.18],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = gain;
      osc.connect(g).connect(drone);
      this.keep(osc);
    }

    // Wind: filtered noise whose band drifts like gusts.
    const wind = ctx.createBufferSource();
    wind.buffer = noiseBuffer(ctx);
    wind.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 500;
    band.Q.value = 0.9;
    this.lfo(ctx, band.frequency, 0.05, 300);
    const windLevel = ctx.createGain();
    windLevel.gain.value = 0.35;
    this.lfo(ctx, windLevel.gain, 0.09, 0.2);
    wind.connect(band).connect(windLevel).connect(bus);
    this.keep(wind);
  }

  private calm(ctx: AudioContext, bus: GainNode): void {
    // Pad: a soft C major chord through a gentle filter, breathing slowly.
    const pad = ctx.createBiquadFilter();
    pad.type = 'lowpass';
    pad.frequency.value = 900;
    const padLevel = ctx.createGain();
    padLevel.gain.value = 0.5;
    this.lfo(ctx, padLevel.gain, 0.06, 0.15);
    pad.connect(padLevel).connect(bus);
    for (const [freq, detune] of [
      [130.8, 0],
      [196, 4],
      [261.6, -3],
      [329.6, 2],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = 0.22;
      osc.connect(g).connect(pad);
      this.keep(osc);
    }

    // Soft air.
    const air = ctx.createBufferSource();
    air.buffer = noiseBuffer(ctx);
    air.loop = true;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 420;
    const airLevel = ctx.createGain();
    airLevel.gain.value = 0.12;
    air.connect(low).connect(airLevel).connect(bus);
    this.keep(air);
  }

  /** A distant bell (eerie: a minor note with an inharmonic partial) or a bright chime (calm). */
  private bell(ctx: AudioContext, bus: GainNode, echo: DelayNode, mood: AmbienceMood): void {
    const notes =
      mood === 'eerie' ? [220, 261.6, 311.1, 329.6, 207.7] : [523.3, 587.3, 659.3, 784, 880];
    const freq = notes[Math.floor(Math.random() * notes.length)] ?? 440;
    const now = ctx.currentTime;
    const decay = mood === 'eerie' ? 5 : 3;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(mood === 'eerie' ? 0.22 : 0.18, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, now + decay);
    env.connect(bus);
    env.connect(echo);
    for (const [ratio, gain] of mood === 'eerie'
      ? ([
          [1, 1],
          [2.76, 0.35],
          [5.4, 0.12],
        ] as const)
      : ([
          [1, 1],
          [2, 0.25],
        ] as const)) {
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
