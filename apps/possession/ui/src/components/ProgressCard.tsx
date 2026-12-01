import type { JSX } from 'react';
// apps/possession/ui/src/components/ProgressCard.tsx

import styles from './ProgressCard.module.css';

export interface ProgressCardProps {
  text: string;
  status?: 'working' | 'complete' | 'error';
}

export function ProgressCard({ text, status = 'working' }: ProgressCardProps): JSX.Element {
  return (
    <div className={`${styles.card} ${styles[status]}`}>
      <div className={styles.indicator} aria-hidden="true">
        {status === 'working' && '◐'}
        {status === 'complete' && '✓'}
        {status === 'error' && '✗'}
      </div>
      <div className={styles.text}>{text}</div>
    </div>
  );
}
