import { useEffect, useSyncExternalStore, type JSX } from 'react';
import { Cpu, Unplug } from 'lucide-react';
import { serialSwitch, type SerialSwitch } from '../hardware/serialSwitch.js';
import styles from './SettingsDrawer.module.css';

interface HardwareSwitchProps {
  switchKey: string;
  /** Called on connect, so the board is the active input (switch mode). */
  onConnected: () => void;
  device?: SerialSwitch;
}

/** Connect an Arduino switch over USB; a live light shows each press. */
export function HardwareSwitch({
  switchKey,
  onConnected,
  device = serialSwitch,
}: HardwareSwitchProps): JSX.Element {
  const status = useSyncExternalStore(device.subscribe, device.getStatus);

  useEffect(() => {
    device.setKey(switchKey);
  }, [device, switchKey]);

  if (status.state === 'unsupported') {
    return (
      <p className={styles.hint}>
        Plug in an Arduino switch and open Planchette in Chrome or Edge on a computer to use it
        (those browsers can talk to USB boards).
      </p>
    );
  }

  const connected = status.state === 'connected';
  return (
    <div className={styles.field}>
      <div className={styles.row}>
        <span className={styles.hwStatus}>
          <span
            className={styles.hwLight}
            data-state={status.state}
            data-pressed={status.pressed}
            aria-hidden="true"
          />
          <span role="status">
            {connected
              ? status.pressed
                ? 'Pressed'
                : `Connected · ${String(status.presses)} ${status.presses === 1 ? 'press' : 'presses'}`
              : status.state === 'connecting'
                ? 'Choose the board…'
                : 'Not connected'}
          </span>
        </span>
        {connected ? (
          <button
            type="button"
            className={styles.dataButton}
            onClick={() => {
              void device.disconnect();
            }}
          >
            <Unplug size={16} aria-hidden="true" />
            Disconnect
          </button>
        ) : (
          <button
            type="button"
            className={styles.dataButton}
            disabled={status.state === 'connecting'}
            onClick={() => {
              void device.connect().then(() => {
                if (device.getStatus().state === 'connected') onConnected();
              });
            }}
          >
            <Cpu size={16} aria-hidden="true" />
            Connect Arduino
          </button>
        )}
      </div>
      <p className={styles.hint}>
        {status.message !== null && status.state === 'error'
          ? `Could not use the board: ${status.message}`
          : 'Any button, foot pedal, sip-and-puff or muscle sensor wired to an Arduino works as the switch. Each press acts like the switch key.'}
      </p>
    </div>
  );
}
