import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SwitchMonitor } from '../../src/hardware/SwitchMonitor.js';
import { SerialSwitch } from '../../src/hardware/serialSwitch.js';

describe('SwitchMonitor', () => {
  it('shows the connection, lights up while pressed and counts presses', async () => {
    const port = {
      open: vi.fn(() => Promise.resolve()),
      close: vi.fn(() => Promise.resolve()),
      readable: new ReadableStream<Uint8Array>(),
    };
    const device = new SerialSwitch(
      { requestPort: vi.fn(() => Promise.resolve(port)) },
      new EventTarget(),
    );
    const { container } = render(<SwitchMonitor device={device} />);
    expect(screen.getByRole('status')).toHaveTextContent('Not connected');
    await act(async () => {
      await device.connect();
    });
    expect(screen.getByRole('status')).toHaveTextContent('0 presses');
    const monitor = container.firstElementChild;
    act(() => {
      device.handleLine('D');
    });
    expect(monitor).toHaveAttribute('data-pressed', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('1 press');
    act(() => {
      device.handleLine('U');
    });
    expect(monitor).toHaveAttribute('data-pressed', 'false');
    void userEvent;
  });
});
