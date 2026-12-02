import { useEffect, useRef, useState, type JSX } from 'react';
import { Mic, MicOff } from 'lucide-react';
import styles from './ListenToggle.module.css';

/** The part of the Web Speech recognizer the toggle uses. */
export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

/** A recording session: stop() resolves with the recorded audio. */
export interface AudioRecording {
  stop(): Promise<Blob>;
}

export interface ListenToggleProps {
  onTranscript: (text: string) => void;
  /** Injected for tests; default uses SpeechRecognition or webkitSpeechRecognition when present. */
  createRecognizer?: () => SpeechRecognitionLike | null;
  /** Fallback when there is no recognizer; default records with MediaRecorder. */
  startRecording?: () => Promise<AudioRecording>;
  /** Sends audio to the Worker; default posts the raw blob to /api/transcribe. */
  transcribe?: (audio: Blob) => Promise<string>;
}

const MAX_RECORDING_MS = 8000;

type RecognizerCtor = new () => SpeechRecognitionLike;

function defaultCreateRecognizer(): SpeechRecognitionLike | null {
  const w = window as unknown as {
    SpeechRecognition?: RecognizerCtor;
    webkitSpeechRecognition?: RecognizerCtor;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return Ctor === undefined ? null : new Ctor();
}

async function defaultStartRecording(): Promise<AudioRecording> {
  // The microphone is requested only when the caregiver presses Listen.
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const recorder = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  recorder.addEventListener('dataavailable', (e) => {
    chunks.push(e.data);
  });
  recorder.start();
  return {
    stop: () =>
      new Promise<Blob>((resolve) => {
        recorder.addEventListener('stop', () => {
          for (const track of stream.getTracks()) track.stop();
          resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
        });
        recorder.stop();
      }),
  };
}

async function defaultTranscribe(audio: Blob): Promise<string> {
  // The Worker expects the raw audio body with an audio/* content type.
  const res = await fetch('/api/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': audio.type.split(';')[0] ?? 'audio/webm' },
    body: audio,
  });
  if (!res.ok) return '';
  const data = (await res.json()) as { text?: unknown; degraded?: boolean };
  return data.degraded === true || typeof data.text !== 'string' ? '' : data.text;
}

/**
 * Listen to the partner (S4): speech recognition when the browser has it, otherwise an up to 8 s
 * recording sent to /api/transcribe. The transcript becomes the partner's question.
 */
export function ListenToggle({
  onTranscript,
  createRecognizer = defaultCreateRecognizer,
  startRecording = defaultStartRecording,
  transcribe = defaultTranscribe,
}: ListenToggleProps): JSX.Element {
  const [active, setActive] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);

  // Stop listening if the component goes away mid-recording.
  useEffect(
    () => () => {
      stopRef.current?.();
    },
    [],
  );

  const finish = (text: string): void => {
    stopRef.current = null;
    setActive(false);
    const trimmed = text.trim();
    if (trimmed.length > 0) onTranscript(trimmed);
  };

  const start = (): void => {
    const recognizer = createRecognizer();
    if (recognizer !== null) {
      recognizer.lang = 'en-US';
      recognizer.interimResults = false;
      recognizer.onresult = (event) => {
        const last = event.results[event.results.length - 1];
        finish(last?.[0]?.transcript ?? '');
      };
      recognizer.onerror = () => {
        finish('');
      };
      recognizer.onend = () => {
        stopRef.current = null;
        setActive(false);
      };
      stopRef.current = () => {
        recognizer.stop();
      };
      setActive(true);
      recognizer.start();
      return;
    }

    setActive(true);
    startRecording()
      .then((recording) => {
        let done = false;
        const stop = (): void => {
          if (done) return;
          done = true;
          window.clearTimeout(timer);
          recording
            .stop()
            .then(transcribe)
            .then(finish)
            .catch(() => {
              finish('');
            });
        };
        const timer = window.setTimeout(stop, MAX_RECORDING_MS);
        stopRef.current = stop;
      })
      .catch(() => {
        finish('');
      });
  };

  return (
    <button
      type="button"
      className={styles.button}
      data-tour="listen"
      aria-label="Listen to partner"
      aria-pressed={active}
      data-active={active}
      data-switch-ignore=""
      onClick={() => {
        if (active) stopRef.current?.();
        else start();
      }}
    >
      {active ? <MicOff size={20} aria-hidden="true" /> : <Mic size={20} aria-hidden="true" />}
      <span>{active ? 'Listening' : 'Listen'}</span>
      {active && <span className={styles.indicator} aria-hidden="true" />}
    </button>
  );
}
