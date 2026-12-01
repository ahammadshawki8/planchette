import type { JSX } from 'react';
import styles from './Ornament.module.css';

/** Arc path for a circle centered below the 200 x 100 board, between two angles in degrees. */
function arc(r: number, from: number, to: number): string {
  const cx = 100;
  const cy = 152;
  const point = (deg: number): string => {
    const rad = (deg * Math.PI) / 180;
    return `${(cx + r * Math.cos(rad)).toFixed(2)} ${(cy - r * Math.sin(rad)).toFixed(2)}`;
  };
  return `M ${point(from)} A ${r} ${r} 0 0 1 ${point(to)}`;
}

/**
 * Engraving on the board: an inset frame and the two rules the letters stand on, the way a printed
 * talking board is laid out. Purely decorative and hidden in calm mode.
 */
export function Ornament(): JSX.Element {
  return (
    <svg
      className={styles.ornament}
      viewBox="0 0 200 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <rect x="2.2" y="2.2" width="195.6" height="95.6" rx="5" className={styles.frame} />
      <path d={arc(117, 136, 44)} className={styles.rule} />
      <path d={arc(88, 134, 46)} className={styles.rule} />
      <path d="M 100 4.6 l 1.6 1.6 l -1.6 1.6 l -1.6 -1.6 z" className={styles.mark} />
    </svg>
  );
}
