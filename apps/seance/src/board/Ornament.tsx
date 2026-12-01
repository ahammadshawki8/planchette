import type { JSX } from 'react';
import styles from './Ornament.module.css';

export function Ornament(): JSX.Element {
  return (
    <div className={styles.ornament} aria-hidden="true">
      <svg className={styles.ghost} viewBox="0 0 100 150" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M 50 10 Q 30 10 20 30 Q 15 45 15 60 L 15 120 L 20 120 Q 25 110 30 120 Q 35 130 40 120 Q 45 110 50 120 Q 55 130 60 120 Q 65 110 70 120 Q 75 130 80 120 L 85 120 L 85 60 Q 85 45 80 30 Q 70 10 50 10 Z M 35 50 Q 35 40 40 40 Q 45 40 45 50 Q 45 60 40 60 Q 35 60 35 50 Z M 55 50 Q 55 40 60 40 Q 65 40 65 50 Q 65 60 60 60 Q 55 60 55 50 Z"
          fill="var(--color-ghost)"
        />
      </svg>
      <svg className={styles.cobweb} viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        <path
          d="M 10 10 L 50 50 M 10 10 L 10 50 M 10 10 L 50 10 M 50 50 L 90 10 M 50 50 L 10 90 M 50 50 L 90 90"
          stroke="var(--color-ghost)"
          strokeWidth="1"
          fill="none"
        />
        <circle cx="50" cy="50" r="30" stroke="var(--color-ghost)" strokeWidth="1" fill="none" />
        <circle cx="50" cy="50" r="15" stroke="var(--color-ghost)" strokeWidth="1" fill="none" />
      </svg>
    </div>
  );
}
