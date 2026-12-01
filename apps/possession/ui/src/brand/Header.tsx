import type { JSX } from 'react';
import { LogoMark } from './LogoMark.js';
import styles from './Header.module.css';

export type StatusKind = 'no_project' | 'ready' | 'working' | 'waiting';

export interface HeaderProps {
  status: StatusKind;
}

const STATUS_LABEL: Record<StatusKind, string> = {
  no_project: 'No project',
  ready: 'Ready',
  working: 'Kiro is working',
  waiting: 'Waiting for you',
};

export function Header({ status }: HeaderProps): JSX.Element {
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
        <div className={styles.statusPill} data-status={status}>
          {STATUS_LABEL[status]}
        </div>
      </div>
    </header>
  );
}
