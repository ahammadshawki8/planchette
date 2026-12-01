import type { JSX } from 'react';
import styles from './Atmosphere.module.css';

/**
 * The room behind the interface: a slow, faint fog, a vignette and, now and then, a bat crossing
 * the sky. Decorative only; hidden from assistive tech and off in calm mode and reduced motion.
 */
export function Atmosphere(): JSX.Element {
  return (
    <div className={styles.atmosphere} aria-hidden="true">
      <div className={`${styles.fog} ${styles.fogA}`} />
      <div className={`${styles.fog} ${styles.fogB}`} />
      <svg className={styles.bat} viewBox="0 0 64 32">
        <g className={styles.wings}>
          <path d="M32 14 C26 4 14 2 2 8 C8 10 10 14 9 18 C14 14 20 16 24 20 C26 16 29 15 32 18 Z" />
          <path d="M32 14 C38 4 50 2 62 8 C56 10 54 14 55 18 C50 14 44 16 40 20 C38 16 35 15 32 18 Z" />
        </g>
        <ellipse cx="32" cy="17" rx="3.2" ry="5" />
        <path d="M29.6 12.6 L30.4 9.6 L31.4 12 Z M34.4 12.6 L33.6 9.6 L32.6 12 Z" />
      </svg>
      <div className={styles.vignette} />
    </div>
  );
}
