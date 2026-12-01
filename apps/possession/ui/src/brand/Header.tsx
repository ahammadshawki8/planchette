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
      <div className={styles.brand}>
        <LogoMark size={28} className={styles.logo} />
        <h1 className={styles.wordmark}>Possession</h1>
        <p className={styles.tagline}>Drive Kiro with one switch</p>
      </div>

      <div className={styles.status} data-status={status} role="status">
        <span className={styles.dot} aria-hidden="true" />
        {STATUS_LABEL[status]}
      </div>

      <div className={styles.end}>
        <div className={styles.toggle} role="group" aria-label="Input method">
          {(['keyboard', 'camera'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className={styles.toggleButton}
              onClick={() => {
                onInputModeChange(mode);
              }}
              aria-pressed={inputMode === mode}
            >
              {mode === 'keyboard' ? 'Keyboard' : 'Camera blink'}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}
