import type { CSSProperties, JSX } from 'react';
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

const STARS = [
  { x: 30, y: 9, s: 1, d: 0 },
  { x: 38, y: 17, s: 0.6, d: 1.3 },
  { x: 62, y: 8, s: 0.8, d: 2.1 },
  { x: 70, y: 15, s: 0.55, d: 0.6 },
  { x: 50, y: 12, s: 0.5, d: 3.2 },
  { x: 24, y: 42, s: 0.5, d: 2.6 },
  { x: 76, y: 42, s: 0.6, d: 1.8 },
];

/**
 * Engraving on the board, the way a printed talking board is laid out: an inset frame, the rules
 * the letters stand on, a sun under YES, a moon under NO, and a few stars that twinkle.
 * Purely decorative and hidden in calm mode.
 */
export function Ornament(): JSX.Element {
  return (
    <div className={styles.ornament} aria-hidden="true">
      <svg className={styles.engraving} viewBox="0 0 200 100" preserveAspectRatio="none">
        <rect x="2" y="2" width="196" height="96" rx="6" className={styles.frame} />
        <rect x="3.6" y="3.6" width="192.8" height="92.8" rx="5" className={styles.frameInner} />
        <path d={arc(117, 136, 44)} className={styles.rule} />
        <path d={arc(88, 134, 46)} className={styles.rule} />
      </svg>

      <svg className={styles.sun} viewBox="-20 -20 40 40">
        <g className={styles.rays}>
          {Array.from({ length: 12 }, (_, i) => (
            <line
              key={i}
              x1="0"
              y1="-11"
              x2="0"
              y2={i % 2 === 0 ? '-17' : '-14.5'}
              transform={`rotate(${String(i * 30)})`}
            />
          ))}
        </g>
        <circle r="7.5" />
        <circle r="3.4" className={styles.dot} />
      </svg>

      <svg className={styles.moon} viewBox="-20 -20 40 40">
        <path d="M 4 -12 A 12 12 0 1 0 4 12 A 9.5 9.5 0 1 1 4 -12 Z" />
      </svg>

      {STARS.map((star, i) => (
        <svg
          key={i}
          className={styles.star}
          viewBox="-10 -10 20 20"
          style={
            {
              left: `${String(star.x)}%`,
              top: `${String(star.y)}%`,
              '--s': String(star.s),
              '--d': `${String(star.d)}s`,
            } as CSSProperties
          }
        >
          <path d="M0 -9 C1 -2 2 -1 9 0 C2 1 1 2 0 9 C-1 2 -2 1 -9 0 C-2 -1 -1 -2 0 -9 Z" />
        </svg>
      ))}
    </div>
  );
}
