/**
 * A hardware switch on an Arduino (or any microcontroller), connected over USB with Web Serial.
 *
 * The board sends one line per change: `D` when the switch closes (pressed, or a sensor crossed
 * its threshold) and `U` when it opens. Each press becomes the configured switch key, so a
 * hardware switch drives everything the keyboard switch drives: setup, the tour and the board.
 * Firmware: hardware/arduino/planchette-switch/planchette-switch.ino.
 *
 * Web Serial works in Chrome and Edge on desktop. No drivers, no app to install.
 */

export type SwitchEdge = 'down' | 'up';

/** Reads one line from the board. Unknown lines (a greeting, a debug print) are ignored. */
export function parseSwitchLine(line: string): SwitchEdge | null {
  const word = line.trim().toUpperCase();
  if (word === 'D' || word === 'DOWN' || word === '1') return 'down';
  if (word === 'U' || word === 'UP' || word === '0') return 'up';
  return null;
}

export type SerialSwitchState = 'unsupported' | 'idle' | 'connecting' | 'connected' | 'error';

export interface SerialSwitchStatus {
  state: SerialSwitchState;
  /** True while the hardware switch is held. */
  pressed: boolean;
  /** Presses counted since connecting. */
  presses: number;
  message: string | null;
}

/** The parts of Web Serial used here (not yet in TypeScript's DOM types). */
interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
}
interface SerialLike {
  requestPort(options?: unknown): Promise<SerialPortLike>;
}

export const BAUD_RATE = 115200;

function describeError(err: unknown): string {
  // Windows lets only one program use a port at a time.
  if (
    err instanceof DOMException &&
    (err.name === 'NetworkError' || err.name === 'InvalidStateError')
  )
    return 'another tab or program is using it. Close other Planchette tabs and any serial monitor, or unplug the board and plug it back in, then try again.';
  return err instanceof Error ? err.message : 'Could not connect';
}

export class SerialSwitch {
  private status: SerialSwitchStatus;
  private readonly listeners = new Set<() => void>();
  private port: SerialPortLike | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private key = ' ';

  constructor(
    private readonly serial: SerialLike | undefined = (
      globalThis.navigator as (Navigator & { serial?: SerialLike }) | undefined
    )?.serial,
    private readonly target: EventTarget = globalThis.document,
  ) {
    this.status = {
      state: serial === undefined ? 'unsupported' : 'idle',
      pressed: false,
      presses: 0,
      message: null,
    };
  }

  getStatus = (): SerialSwitchStatus => this.status;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** The key each press stands for (the user's switch key). */
  setKey(key: string): void {
    this.key = key;
  }

  /** Asks the browser for the board (it shows its own port picker), then listens. */
  async connect(): Promise<void> {
    if (this.serial === undefined || this.status.state === 'connecting') return;
    if (this.status.state === 'connected') return;
    this.update({ state: 'connecting', message: null });
    try {
      const port = await this.serial.requestPort();
      await port.open({ baudRate: BAUD_RATE });
      this.port = port;
      this.update({ state: 'connected', pressed: false, presses: 0 });
      void this.listen(port);
    } catch (err) {
      // Closing the picker without choosing a port is not an error worth showing.
      const cancelled = err instanceof DOMException && err.name === 'NotFoundError';
      this.update({
        state: cancelled ? 'idle' : 'error',
        message: cancelled ? null : describeError(err),
      });
    }
  }

  async disconnect(): Promise<void> {
    const port = this.port;
    this.port = null;
    this.release();
    try {
      await this.reader?.cancel();
    } catch {
      // Already closed.
    }
    try {
      await port?.close();
    } catch {
      // Already closed.
    }
    this.update({ state: this.serial === undefined ? 'unsupported' : 'idle', pressed: false });
  }

  /** Feeds one line, as if it came from the board (also used by tests and the dev console). */
  handleLine(line: string): void {
    const edge = parseSwitchLine(line);
    if (edge === 'down' && !this.status.pressed) {
      this.update({ pressed: true, presses: this.status.presses + 1 });
      this.dispatch('keydown');
    } else if (edge === 'up' && this.status.pressed) {
      this.release();
    }
  }

  private release(): void {
    if (!this.status.pressed) return;
    this.update({ pressed: false });
    this.dispatch('keyup');
  }

  private dispatch(type: 'keydown' | 'keyup'): void {
    this.target.dispatchEvent(new KeyboardEvent(type, { key: this.key, bubbles: true }));
  }

  private async listen(port: SerialPortLike): Promise<void> {
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      while (this.port === port && port.readable !== null) {
        const reader = port.readable.getReader();
        this.reader = reader;
        try {
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            let newline = buffer.search(/[\r\n]/);
            while (newline !== -1) {
              this.handleLine(buffer.slice(0, newline));
              buffer = buffer.slice(newline + 1);
              newline = buffer.search(/[\r\n]/);
            }
          }
        } finally {
          reader.releaseLock();
          this.reader = null;
        }
        if (this.port === port) break;
      }
    } catch (err) {
      // Unplugged or reset mid-read.
      if (this.port === port) {
        this.port = null;
        this.release();
        this.update({
          state: 'error',
          message: err instanceof Error ? err.message : 'The board was disconnected',
        });
      }
      return;
    }
    if (this.port === port) {
      this.port = null;
      this.release();
      this.update({ state: 'idle', message: 'The board was disconnected' });
    }
  }

  private update(patch: Partial<SerialSwitchStatus>): void {
    this.status = { ...this.status, ...patch };
    for (const listener of this.listeners) listener();
  }
}

/** The app's one hardware switch. */
export const serialSwitch = new SerialSwitch();
