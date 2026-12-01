import { describe, expect, it, vi } from 'vitest';
import { FakeSpeaker, NaturalSpeaker, type AudioLike } from '../src/engine/Speaker.js';
import { bestDeviceVoice } from '../src/engine/voices.js';

function fakeAudio(): { audio: AudioLike; played: () => boolean } {
  let played = false;
  const listeners: Record<string, () => void> = {};
  const audio: AudioLike = {
    playbackRate: 1,
    play: () => {
      played = true;
      queueMicrotask(() => listeners['ended']?.());
      return Promise.resolve();
    },
    pause: () => undefined,
    addEventListener: (type, fn) => {
      listeners[type] = fn;
    },
  };
  return { audio, played: () => played };
}

function audioResponse(): Response {
  return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'audio/wav' } });
}

function setup(fetchImpl: typeof fetch, online = true) {
  const device = new FakeSpeaker();
  const { audio, played } = fakeAudio();
  const speaker = new NaturalSpeaker(device, {
    fetch: fetchImpl,
    createAudio: () => audio,
    createObjectURL: () => 'blob:x',
    revokeObjectURL: () => undefined,
    isOnline: () => online,
  });
  return { device, speaker, audio, played };
}

describe('NaturalSpeaker', () => {
  it('speaks with the AI voice by default and plays at the chosen rate', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(audioResponse());
    const { device, speaker, audio, played } = setup(fetchImpl);

    await speaker.speak('I want water', { voiceURI: null, rate: 1.2 });

    expect(played()).toBe(true);
    expect(audio.playbackRate).toBe(1.2);
    expect(device.calls).toHaveLength(0);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/speak');
    expect(JSON.parse(init.body as string)).toEqual({ text: 'I want water', voice: 'hannah' });
  });

  it('never sends text in privacy mode and uses the device voice', async () => {
    const fetchImpl = vi.fn();
    const { device, speaker } = setup(fetchImpl);

    await speaker.speak('I am in pain', { voiceURI: 'ai:troy', rate: 1, privacy: true });

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(device.calls[0]?.text).toBe('I am in pain');
  });

  it('falls back to the device voice when the AI voice is unavailable', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('{}', { status: 503 }));
    const { device, speaker, played } = setup(fetchImpl);

    await speaker.speak('Thank you', { voiceURI: 'ai:diana', rate: 1 });

    expect(played()).toBe(false);
    expect(device.calls[0]).toEqual({ text: 'Thank you', opts: { voiceURI: null, rate: 1 } });
  });

  it('uses a chosen device voice without calling the network', async () => {
    const fetchImpl = vi.fn();
    const { device, speaker } = setup(fetchImpl);

    await speaker.speak('Hello', { voiceURI: 'device-voice-1', rate: 1 });

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(device.calls[0]?.opts.voiceURI).toBe('device-voice-1');
  });

  it('prepares while confirming, so speaking reuses the same request', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(audioResponse());
    const { speaker, played } = setup(fetchImpl);

    speaker.prepare('Please call the nurse', { voiceURI: null, rate: 1 });
    await speaker.speak('Please call the nurse', { voiceURI: null, rate: 1 });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(played()).toBe(true);
  });

  it('stays on the device voice when offline', async () => {
    const fetchImpl = vi.fn();
    const { device, speaker } = setup(fetchImpl, false);

    await speaker.speak('Yes', { voiceURI: null, rate: 1 });

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(device.calls).toHaveLength(1);
  });
});

describe('bestDeviceVoice', () => {
  it('prefers neural and online voices over basic ones', () => {
    const voices = [
      { name: 'Microsoft David - English (United States)', lang: 'en-US' },
      { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US' },
      { name: 'Google US English', lang: 'en-US' },
    ];
    expect(bestDeviceVoice(voices)?.name).toContain('Aria Online (Natural)');
  });
});
