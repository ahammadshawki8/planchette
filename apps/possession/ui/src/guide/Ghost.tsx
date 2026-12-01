import type { JSX } from 'react';
import styles from './Ghost.module.css';

export type GhostMood = 'idle' | 'thinking' | 'speaking' | 'happy' | 'alert';

/**
 * The guide: a small ghost that floats, blinks and reacts. It thinks while the board narrows a
 * group down, talks while a line is spoken and perks up when something needs attention.
 */
export function Ghost({
  mood = 'idle',
  size = 56,
}: {
  mood?: GhostMood;
  size?: number;
}): JSX.Element {
  return (
    <span className={styles.ghost} data-mood={mood} style={{ width: size }} aria-hidden="true">
      <svg viewBox="0 0 100 104" className={styles.body}>
        <defs>
          <linearGradient id="ghost-sheet" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fffaf1" />
            <stop offset="100%" stopColor="#ddd3c4" />
          </linearGradient>
        </defs>
        <path
          className={styles.sheet}
          d="M50 6 C27 6 14 23 14 46 L14 90 C14 95 19 97 23 93 L29 87 L36 94 C39 97 43 97 46 94 L50 89 L54 94 C57 97 61 97 64 94 L71 87 L77 93 C81 97 86 95 86 90 L86 46 C86 23 73 6 50 6 Z"
          fill="url(#ghost-sheet)"
        />
        <g className={styles.face}>
          <g className={styles.eyes}>
            <ellipse cx="38" cy="45" rx="5.5" ry="7.5" />
            <ellipse cx="62" cy="45" rx="5.5" ry="7.5" />
            <circle cx="40" cy="42" r="1.8" className={styles.glint} />
            <circle cx="64" cy="42" r="1.8" className={styles.glint} />
          </g>
          <ellipse cx="29" cy="57" rx="5" ry="3" className={styles.cheek} />
          <ellipse cx="71" cy="57" rx="5" ry="3" className={styles.cheek} />
          <path d="M44 60 Q50 65 56 60" className={styles.smile} />
          <ellipse cx="50" cy="62" rx="4.2" ry="5" className={styles.mouth} />
        </g>
      </svg>
      <span className={styles.shadow} />
    </span>
  );
}
