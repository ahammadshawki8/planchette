import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HardwareSwitch } from '../../src/settings/HardwareSwitch.js';
import { SerialSwitch } from '../../src/hardware/serialSwitch.js';

describe('HardwareSwitch', () => {
  it('explains which browsers can use a board when Web Serial is missing', () => {
    render(
      <HardwareSwitch
        switchKey=" "
        onConnected={vi.fn()}
        device={new SerialSwitch(undefined, new EventTarget())}
      />,
    );
    expect(screen.getByText(/Chrome or Edge/)).toBeInTheDocument();
  });

  it('connects, switches to switch input and shows each press', async () => {
    const port = {
      open: vi.fn(() => Promise.resolve()),
      close: vi.fn(() => Promise.resolve()),
      readable: new ReadableStream<Uint8Array>(),
    };
    const device = new SerialSwitch(
      { requestPort: vi.fn(() => Promise.resolve(port)) },
      new EventTarget(),
    );
    const onConnected = vi.fn();
    render(<HardwareSwitch switchKey=" " onConnected={onConnected} device={device} />);
    expect(screen.getByRole('status')).toHaveTextContent('Not connected');
    await userEvent.click(screen.getByRole('button', { name: /Connect Arduino/ }));
    expect(onConnected).toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Connected · 0 presses');
    act(() => {
      device.handleLine('D');
    });
    expect(screen.getByRole('status')).toHaveTextContent('Pressed');
    act(() => {
      device.handleLine('U');
    });
    expect(screen.getByRole('status')).toHaveTextContent('Connected · 1 press');
  });
});
