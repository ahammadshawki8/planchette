import type { JSX } from 'react';
import { LogoMark } from './LogoMark.js';
import styles from './Header.module.css';

export type StatusKind = 'no_project' | 'ready' | 'working' | 'waiting';
export type InputMode = 'keyboard' | 'camera';

export interface HeaderProps {
  status: StatusKind;
  inputMode: InputMode;
  onInputModeChange: (mode: InputMode) => void;
}

const STATUS_LABEL: Record<StatusKind, string> = {
  no_project: 'No project',
  ready: 'Ready',
  working: 'Kiro is working',
  waiting: 'Waiting for you',
};

export function Header({ status, inputMode, onInputModeChange }: HeaderProps): JSX.Element {
  return (
    <header className={styles.header}>
      <div className={styles.left}>
        <LogoMark size={28} />
        <h1 className={styles.wordmark}>Possession</h1>
        <div className={styles.tagline}>
          <span className={styles.taglineLine1}>Where Every Blink</span>
          <span className={styles.taglineLine2}>Becomes a Conversation.</span>
        </div>
      </div>
      <div className={styles.right}>
        <div className={styles.toggle} role="group" aria-label="Input method">
          <button
            type="button"
            className={`${styles.toggleButton} ${inputMode === 'keyboard' ? styles.active : ''}`}
            onClick={() => {
              onInputModeChange('keyboard');
            }}
            aria-pressed={inputMode === 'keyboard'}
          >
            Keyboard
          </button>
          <button
            type="button"
            className={`${styles.toggleButton} ${inputMode === 'camera' ? styles.active : ''}`}
            onClick={() => {
              onInputModeChange('camera');
            }}
            aria-pressed={inputMode === 'camera'}
          >
            Camera blink
          </button>
        </div>
        <div className={styles.statusPill} data-status={status}>
          {STATUS_LABEL[status]}
        </div>
      </div>
    </header>
  );
}
