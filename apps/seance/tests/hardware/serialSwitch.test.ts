import { describe, expect, it, vi } from 'vitest';
import { SerialSwitch, parseSwitchLine } from '../../src/hardware/serialSwitch.js';

function fakeSerial(chunks: string[]) {
  const encoder = new TextEncoder();
  const readable = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  const port = {
    open: vi.fn(() => Promise.resolve()),
    close: vi.fn(() => Promise.resolve()),
    readable,
  };
  return { serial: { requestPort: vi.fn(() => Promise.resolve(port)) }, port };
}

function keyLog(target: EventTarget): string[] {
  const log: string[] = [];
  for (const type of ['keydown', 'keyup']) {
    target.addEventListener(type, (event) => {
      log.push(`${type}:${(event as KeyboardEvent).key}`);
    });
  }
  return log;
}

describe('parseSwitchLine', () => {
  it('reads presses and releases and ignores anything else', () => {
    expect(parseSwitchLine('D')).toBe('down');
    expect(parseSwitchLine(' down \r')).toBe('down');
    expect(parseSwitchLine('1')).toBe('down');
    expect(parseSwitchLine('U')).toBe('up');
    expect(parseSwitchLine('0')).toBe('up');
    expect(parseSwitchLine('# Planchette switch ready')).toBeNull();
    expect(parseSwitchLine('')).toBeNull();
  });
});

describe('SerialSwitch', () => {
  it('is unsupported without Web Serial', () => {
    expect(new SerialSwitch(undefined, new EventTarget()).getStatus().state).toBe('unsupported');
  });

  it('turns each press into the switch key, once per press', () => {
    const target = new EventTarget();
    const log = keyLog(target);
    const device = new SerialSwitch({ requestPort: vi.fn() }, target);
    device.setKey('Enter');
    device.handleLine('D');
    device.handleLine('D'); // repeated: still one press
    device.handleLine('U');
    device.handleLine('U');
    expect(log).toEqual(['keydown:Enter', 'keyup:Enter']);
    expect(device.getStatus().presses).toBe(1);
    expect(device.getStatus().pressed).toBe(false);
  });

  it('reads lines split across USB chunks, then reports the board gone', async () => {
    const target = new EventTarget();
    const log = keyLog(target);
    const { serial, port } = fakeSerial(['# ready\r\nD', '\r\nU\r\n', 'D\nU\n']);
    const device = new SerialSwitch(serial, target);
    await device.connect();
    expect(port.open).toHaveBeenCalledWith({ baudRate: 115200 });
    await vi.waitFor(() => {
      expect(device.getStatus().state).toBe('idle');
    });
    expect(log).toEqual(['keydown: ', 'keyup: ', 'keydown: ', 'keyup: ']);
    expect(device.getStatus().presses).toBe(2);
  });

  it('releases a held switch when the board is unplugged', async () => {
    const target = new EventTarget();
    const log = keyLog(target);
    const { serial } = fakeSerial(['D\n']);
    const device = new SerialSwitch(serial, target);
    await device.connect();
    await vi.waitFor(() => {
      expect(device.getStatus().state).toBe('idle');
    });
    expect(log).toEqual(['keydown: ', 'keyup: ']);
  });

  it('stays idle when the port picker is closed', async () => {
    const serial = {
      requestPort: vi.fn(() => Promise.reject(new DOMException('No port', 'NotFoundError'))),
    };
    const device = new SerialSwitch(serial, new EventTarget());
    await device.connect();
    expect(device.getStatus()).toMatchObject({ state: 'idle', message: null });
  });
});
