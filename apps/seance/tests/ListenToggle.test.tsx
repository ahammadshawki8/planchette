import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  ListenToggle,
  type AudioRecording,
  type SpeechRecognitionLike,
} from '../src/compose/ListenToggle.js';

class FakeRecognizer implements SpeechRecognitionLike {
  lang = '';
  interimResults = true;
  onresult: SpeechRecognitionLike['onresult'] = null;
  onerror: SpeechRecognitionLike['onerror'] = null;
  onend: SpeechRecognitionLike['onend'] = null;
  started = false;
  start(): void {
    this.started = true;
  }
  stop(): void {
    this.onend?.();
  }
  say(transcript: string): void {
    this.onresult?.({ results: [[{ transcript }]] });
  }
}

afterEach(() => {
  vi.useRealTimers();
});

describe('ListenToggle', () => {
  it('has an accessible name and starts idle', () => {
    render(<ListenToggle onTranscript={vi.fn()} createRecognizer={() => null} />);
    const button = screen.getByRole('button', { name: /listen to partner/i });
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  it('uses speech recognition in English and reports the transcript', () => {
    const recognizer = new FakeRecognizer();
    const onTranscript = vi.fn();
    render(<ListenToggle onTranscript={onTranscript} createRecognizer={() => recognizer} />);

    fireEvent.click(screen.getByRole('button', { name: /listen to partner/i }));
    expect(recognizer.started).toBe(true);
    expect(recognizer.lang).toBe('en-US');
    expect(recognizer.interimResults).toBe(false);
    expect(screen.getByRole('button', { name: /listen to partner/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    act(() => {
      recognizer.say('  Do you want tea or water?  ');
    });
    expect(onTranscript).toHaveBeenCalledWith('Do you want tea or water?');
    expect(screen.getByRole('button', { name: /listen to partner/i })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('ignores an empty transcript and a recognition error', () => {
    const recognizer = new FakeRecognizer();
    const onTranscript = vi.fn();
    render(<ListenToggle onTranscript={onTranscript} createRecognizer={() => recognizer} />);
    fireEvent.click(screen.getByRole('button', { name: /listen to partner/i }));
    act(() => {
      recognizer.say('   ');
      recognizer.onerror?.({ error: 'no-speech' });
    });
    expect(onTranscript).not.toHaveBeenCalled();
  });

  it('falls back to recording and transcribes after at most 8 seconds', async () => {
    vi.useFakeTimers();
    const audio = new Blob(['x'], { type: 'audio/webm' });
    const recording: AudioRecording = { stop: vi.fn(() => Promise.resolve(audio)) };
    const startRecording = vi.fn(() => Promise.resolve(recording));
    const transcribe = vi.fn((_audio: Blob) => Promise.resolve('Are you cold?'));
    const onTranscript = vi.fn();
    render(
      <ListenToggle
        onTranscript={onTranscript}
        createRecognizer={() => null}
        startRecording={startRecording}
        transcribe={transcribe}
      />,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /listen to partner/i }));
      await Promise.resolve();
    });
    expect(startRecording).toHaveBeenCalledOnce();

    await act(async () => {
      vi.advanceTimersByTime(8000);
      await vi.runAllTimersAsync();
    });
    expect(transcribe).toHaveBeenCalledWith(audio);
    expect(onTranscript).toHaveBeenCalledWith('Are you cold?');
  });

  it('stops the recording early when pressed again', async () => {
    const audio = new Blob(['x'], { type: 'audio/webm' });
    const stop = vi.fn(() => Promise.resolve(audio));
    const recording: AudioRecording = { stop };
    const transcribe = vi.fn((_audio: Blob) => Promise.resolve('Hello'));
    const onTranscript = vi.fn();
    render(
      <ListenToggle
        onTranscript={onTranscript}
        createRecognizer={() => null}
        startRecording={() => Promise.resolve(recording)}
        transcribe={transcribe}
      />,
    );
    const button = screen.getByRole('button', { name: /listen to partner/i });
    await act(async () => {
      fireEvent.click(button);
      await Promise.resolve();
    });
    await act(async () => {
      fireEvent.click(button);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(stop).toHaveBeenCalledOnce();
    expect(onTranscript).toHaveBeenCalledWith('Hello');
  });
});
