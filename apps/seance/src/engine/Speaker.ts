export interface Speaker {
  readonly available: boolean;
  voices(): SpeechSynthesisVoice[];
  speak(text: string, opts: { voiceURI: string | null; rate: number }): Promise<void>;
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

  speak(text: string, opts: { voiceURI: string | null; rate: number }): Promise<void> {
    if (!this.available) {
      return Promise.resolve();
    }

    speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = opts.rate;

    if (opts.voiceURI) {
      const voice = this.currentVoices.find((v) => v.voiceURI === opts.voiceURI);
      if (voice) {
        utterance.voice = voice;
      }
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

export class FakeSpeaker implements Speaker {
  public readonly available = true;
  public calls: Array<{ text: string; opts: { voiceURI: string | null; rate: number } }> = [];

  voices(): SpeechSynthesisVoice[] {
    return [];
  }

  speak(text: string, opts: { voiceURI: string | null; rate: number }): Promise<void> {
    this.calls.push({ text, opts });
    return Promise.resolve();
  }
}
