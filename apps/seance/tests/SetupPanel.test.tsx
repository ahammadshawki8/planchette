import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SetupPanel, type SetupChoice } from '../src/setup/SetupPanel.js';
import type { SignalAdapter, SignalSample } from '@planchette/core';
import { SerialSwitch } from '../src/hardware/serialSwitch.js';

class FakeSwitchAdapter implements SignalAdapter {
  readonly source = 'keyboard' as const;
  private sampleHandler: ((sample: SignalSample) => void) | null = null;

  start(): Promise<void> {
    return Promise.resolve();
  }

  stop(): void {}

  onSample(handler: (sample: SignalSample) => void): void {
    this.sampleHandler = handler;
  }

  onError(): void {}

  emit(score: number): void {
    if (this.sampleHandler) {
      this.sampleHandler({ score, timestampMs: Date.now(), source: 'keyboard' });
    }
  }
}

class FakeBlinkAdapter implements SignalAdapter {
  readonly source = 'blink' as const;
  private sampleHandler: ((sample: SignalSample) => void) | null = null;
  private errorHandler: ((error: Error) => void) | null = null;

  start(): Promise<void> {
    return Promise.resolve();
  }

  stop(): void {}

  onSample(handler: (sample: SignalSample) => void): void {
    this.sampleHandler = handler;
  }

  onError(handler: (error: Error) => void): void {
    this.errorHandler = handler;
  }

  triggerError(): void {
    if (this.errorHandler) {
      this.errorHandler(new Error('Camera not available'));
    }
  }
}

function stubResizeObserver(): void {
  vi.stubGlobal(
    'ResizeObserver',
    vi.fn(() => ({
      observe: vi.fn(),
      unobserve: vi.fn(),
      disconnect: vi.fn(),
    })),
  );
}

function restoreResizeObserver(): void {
  vi.unstubAllGlobals();
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  stubResizeObserver();
});

afterEach(() => {
  vi.useRealTimers();
  restoreResizeObserver();
});

describe('SetupPanel', () => {
  it('completes the switch test when a held switch is detected', async () => {
    const onComplete = vi.fn<(choice: SetupChoice) => void>();
    const switchAdapter = new FakeSwitchAdapter();

    render(
      <SetupPanel
        onComplete={onComplete}
        switchKey=" "
        createSwitchAdapter={() => switchAdapter}
      />,
    );

    // Choose keyboard input
    const keyboardButton = screen.getByRole('button', { name: /keyboard or switch/i });
    fireEvent.click(keyboardButton);

    // Wait for the switch test to start
    await waitFor(() => {
      expect(screen.getByText(/Press and hold Space/i)).toBeInTheDocument();
    });

    // Emit a held switch press
    switchAdapter.emit(1);
    vi.advanceTimersByTime(400);
    switchAdapter.emit(0);
    vi.advanceTimersByTime(100);

    // Wait for the success message
    await waitFor(() => {
      expect(screen.getByText(/Switch detected!/i)).toBeInTheDocument();
    });
  });

  it('calls onComplete with keyboard when Skip setup is clicked', () => {
    const onComplete = vi.fn<(choice: SetupChoice) => void>();

    render(<SetupPanel onComplete={onComplete} />);

    const skipButton = screen.getByRole('button', { name: /Skip setup/i });
    fireEvent.click(skipButton);

    expect(onComplete).toHaveBeenCalledWith({
      inputType: 'keyboard',
      blinkThreshold: null,
      calmMode: false,
    });
  });

  it('shows the camera fallback when the blink adapter triggers an error', async () => {
    const onComplete = vi.fn<(choice: SetupChoice) => void>();
    const blinkAdapter = new FakeBlinkAdapter();

    render(
      <SetupPanel
        onComplete={onComplete}
        createBlinkAdapter={() => blinkAdapter}
        calibrationTimeoutMs={5000}
      />,
    );

    // Choose blink input
    const blinkButton = screen.getByRole('button', { name: /camera blink/i });
    fireEvent.click(blinkButton);

    // Trigger a camera error
    act(() => {
      blinkAdapter.triggerError();
    });

    // Wait for the fallback message
    await waitFor(() => {
      expect(
        screen.getByText(/Camera not available. Using the keyboard switch./i),
      ).toBeInTheDocument();
    });

    // The "Use the keyboard switch" button should be present
    const useKeyboardButton = screen.getByRole('button', { name: /Use the keyboard switch/i });
    expect(useKeyboardButton).toBeInTheDocument();
  });

  it('allows switching to keyboard input from the camera fallback', async () => {
    const onComplete = vi.fn<(choice: SetupChoice) => void>();
    const blinkAdapter = new FakeBlinkAdapter();
    const switchAdapter = new FakeSwitchAdapter();

    render(
      <SetupPanel
        onComplete={onComplete}
        createBlinkAdapter={() => blinkAdapter}
        createSwitchAdapter={() => switchAdapter}
        calibrationTimeoutMs={5000}
      />,
    );

    // Choose blink input
    const blinkButton = screen.getByRole('button', { name: /camera blink/i });
    fireEvent.click(blinkButton);

    // Trigger a camera error
    act(() => {
      blinkAdapter.triggerError();
    });

    // Wait for the fallback message
    await waitFor(() => {
      expect(
        screen.getByText(/Camera not available. Using the keyboard switch./i),
      ).toBeInTheDocument();
    });

    // Click "Use the keyboard switch"
    const useKeyboardButton = screen.getByRole('button', { name: /Use the keyboard switch/i });
    fireEvent.click(useKeyboardButton);

    // Should now be on the switch test step
    await waitFor(() => {
      expect(screen.getByText(/Press and hold Space/i)).toBeInTheDocument();
    });
  });
});

describe('SetupPanel Arduino switch', () => {
  it('is unavailable without Web Serial', () => {
    render(
      <SetupPanel onComplete={vi.fn()} hardware={new SerialSwitch(undefined, new EventTarget())} />,
    );
    expect(screen.getByRole('button', { name: /Arduino switch/ })).toBeDisabled();
  });

  it('connects the board, then tests the switch', async () => {
    const port = {
      open: vi.fn(() => Promise.resolve()),
      close: vi.fn(() => Promise.resolve()),
      readable: new ReadableStream<Uint8Array>(),
    };
    const hardware = new SerialSwitch(
      { requestPort: vi.fn(() => Promise.resolve(port)) },
      new EventTarget(),
    );
    render(
      <SetupPanel
        onComplete={vi.fn()}
        hardware={hardware}
        createSwitchAdapter={() => new FakeSwitchAdapter()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Arduino switch/ }));
    expect(screen.getByText(/Plug in the board/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Connect Arduino' }));
    await waitFor(() => {
      expect(screen.getByText(/Press and hold Space/i)).toBeInTheDocument();
    });
    expect(hardware.getStatus().state).toBe('connected');
  });
});
