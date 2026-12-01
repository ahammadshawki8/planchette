import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { WebSpeaker, FakeSpeaker } from '../src/engine/Speaker.js';

describe('WebSpeaker', () => {
  let mockSpeechSynthesis: {
    getVoices: () => SpeechSynthesisVoice[];
    addEventListener: (type: string, listener: () => void) => void;
    cancel: () => void;
    speak: (utterance: SpeechSynthesisUtterance) => void;
  };

  beforeEach(() => {
    mockSpeechSynthesis = {
      getVoices: vi.fn(() => [
        { lang: 'en-US', name: 'Voice A', voiceURI: 'en-US-1' } as SpeechSynthesisVoice,
        { lang: 'en-GB', name: 'Voice B', voiceURI: 'en-GB-1' } as SpeechSynthesisVoice,
        { lang: 'fr-FR', name: 'Voix C', voiceURI: 'fr-FR-1' } as SpeechSynthesisVoice,
      ]),
      addEventListener: vi.fn(),
      cancel: vi.fn(),
      speak: vi.fn(),
    };
    global.speechSynthesis = mockSpeechSynthesis as unknown as SpeechSynthesis;
    // jsdom has no SpeechSynthesisUtterance; an EventTarget subclass is enough for end/error.
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class extends EventTarget {
        voice: SpeechSynthesisVoice | null = null;
        rate = 1;
        constructor(public text: string) {
          super();
        }
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('filters voices to English only', () => {
    const speaker = new WebSpeaker();
    const voices = speaker.voices();
    expect(voices).toHaveLength(2);
    expect(voices.every((v) => v.lang.startsWith('en'))).toBe(true);
  });

  it('refreshes voices on voiceschanged', () => {
    new WebSpeaker(); // construction registers the listener
    expect(mockSpeechSynthesis.addEventListener).toHaveBeenCalledWith(
      'voiceschanged',
      expect.any(Function),
    );
  });

  it('cancels before speak', async () => {
    const speaker = new WebSpeaker();
    const promise = speaker.speak('hello', { voiceURI: null, rate: 1.0 });
    expect(mockSpeechSynthesis.cancel).toHaveBeenCalled();
    // Simulate end event
    const speakCall = vi.mocked(mockSpeechSynthesis.speak).mock.calls[0];
    if (speakCall) {
      const utterance = speakCall[0];
      utterance?.dispatchEvent(new Event('end'));
    }
    await promise;
  });

  it('resolves on error', async () => {
    const promise = new WebSpeaker().speak('hello', { voiceURI: null, rate: 1.0 });
    const speakCall = vi.mocked(mockSpeechSynthesis.speak).mock.calls[0];
    if (speakCall) {
      const utterance = speakCall[0];
      utterance?.dispatchEvent(new Event('error'));
    }
    await expect(promise).resolves.toBeUndefined();
  });

  it('is unavailable when speechSynthesis is missing', () => {
    global.speechSynthesis = undefined as unknown as SpeechSynthesis;
    const speaker = new WebSpeaker();
    expect(speaker.available).toBe(false);
    expect(speaker.voices()).toEqual([]);
  });
});

describe('FakeSpeaker', () => {
  it('records calls', async () => {
    const speaker = new FakeSpeaker();
    await speaker.speak('hello', { voiceURI: 'test', rate: 1.0 });
    expect(speaker.calls).toHaveLength(1);
    expect(speaker.calls[0]).toEqual({ text: 'hello', opts: { voiceURI: 'test', rate: 1.0 } });
  });
});
