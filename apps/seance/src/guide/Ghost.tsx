import { useId, type JSX } from 'react';
import styles from './Ghost.module.css';

export type GhostMood =
  'idle' | 'wave' | 'happy' | 'thinking' | 'speaking' | 'alert' | 'sleepy' | 'love';

/** The planchette logo, small, for the hat emblem and the wand tip (centered on 0,0). */
const PLANCHETTE =
  'M3.2 -6.7 L8.2 2.3 A2.2 2.2 0 0 1 6.3 5.6 L-6.3 5.6 A2.2 2.2 0 0 1 -8.2 2.3 L-3.2 -6.7 A1.9 1.9 0 0 1 3.2 -6.7 Z M0 -0.2 A2.4 2.4 0 1 1 0 4.6 A2.4 2.4 0 1 1 0 -0.2 Z';

/**
 * Wisp, Planchette's guide: a little ghost in a witch hat with the planchette on it, carrying a
 * planchette wand. It floats, blinks, its hem ripples and its hat wobbles; each mood adds a pose
 * (a wave and "Hi!", a "?" while thinking, closed happy eyes, a worried scribble, sleepy zzz).
 */
export function Ghost({
  mood = 'idle',
  size = 56,
  wand = false,
}: {
  mood?: GhostMood;
  size?: number;
  /** Shows the planchette wand (the hero pose in the tour). */
  wand?: boolean;
}): JSX.Element {
  // React ids contain characters that url(#...) references do not accept.
  const id = useId().replace(/[^a-zA-Z0-9-]/g, '');
  const sheet = `wisp-sheet-${id}`;
  const shade = `wisp-shade-${id}`;
  const glow = `wisp-glow-${id}`;
  const closedEyes = mood === 'happy' || mood === 'sleepy' || mood === 'love';

  return (
    <span
      className={styles.ghost}
      data-mood={mood}
      data-wand={wand}
      style={{ width: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 170 184" className={styles.svg}>
        <defs>
          <radialGradient id={sheet} cx="38%" cy="30%" r="80%">
            <stop offset="0%" stopColor="#fffdfa" />
            <stop offset="55%" stopColor="#f4eefb" />
            <stop offset="100%" stopColor="#c7b6ee" />
          </radialGradient>
          <linearGradient id={shade} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a58bf5" />
            <stop offset="100%" stopColor="#6b4cc6" />
          </linearGradient>
          <radialGradient id={glow}>
            <stop offset="0%" stopColor="#ffc66b" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#ff8a1a" stopOpacity="0" />
          </radialGradient>
        </defs>

        <g className={styles.figure}>
          {/* Arms first, so the body overlaps their roots. */}
          <g className={styles.armLeft}>
            <ellipse
              cx="32"
              cy="112"
              rx="11"
              ry="8"
              fill={`url(#${sheet})`}
              transform="rotate(-30 32 112)"
            />
          </g>
          <g className={styles.armRight}>
            <ellipse
              cx="134"
              cy="104"
              rx="11"
              ry="8"
              fill={`url(#${sheet})`}
              transform="rotate(30 134 104)"
            />
            {wand && (
              <g className={styles.wand}>
                <line
                  x1="137"
                  y1="102"
                  x2="147"
                  y2="66"
                  stroke="#1c1528"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                <circle
                  cx="148"
                  cy="58"
                  r="16"
                  fill={`url(#${glow})`}
                  className={styles.wandGlow}
                />
                <path d={PLANCHETTE} fill="#ffb04a" transform="translate(148 59) scale(1.05)" />
              </g>
            )}
          </g>

          <path
            className={styles.sheet}
            fill={`url(#${sheet})`}
            d="M30 144 C26 116 32 78 48 58 C62 40 104 36 120 54 C134 70 134 108 136 144 C132 154 124 156 118 148 C113 158 103 160 97 150 C91 160 79 160 74 150 C68 158 56 158 51 148 C46 154 38 154 34 148 C32 147 30 146 30 144 Z"
          />
          {/* Soft lavender shading down the right side, like the drawing. */}
          <path
            fill="#b7a3e8"
            opacity="0.35"
            d="M120 54 C134 70 134 108 136 144 C132 154 124 156 118 148 C122 118 122 84 110 60 Z"
          />

          <g className={styles.face}>
            {closedEyes ? (
              <g className={styles.closed}>
                <path d="M65 95 Q72 88 79 95" />
                <path d="M92 95 Q99 88 106 95" />
              </g>
            ) : (
              <g className={styles.eyes}>
                <ellipse cx="72" cy="94" rx="7" ry="10" />
                <ellipse cx="99" cy="94" rx="7" ry="10" />
              </g>
            )}
            <g className={styles.blush}>
              <path d="M58 112 l4 -3 M63 112 l4 -3" />
              <path d="M105 112 l4 -3 M110 112 l4 -3" />
            </g>
            {mood === 'happy' && <path className={styles.smile} d="M80 108 Q86 114 92 108" />}
            {mood === 'speaking' && (
              <ellipse className={styles.mouth} cx="86" cy="111" rx="4" ry="4.6" />
            )}
            {mood === 'alert' && <path className={styles.smile} d="M80 112 Q86 107 92 112" />}
          </g>

          <g className={styles.hat}>
            {/* Crown with a bent tip, outlined so it reads on a black background. */}
            <path
              fill={`url(#${shade})`}
              stroke="#cdbcff"
              strokeOpacity="0.55"
              strokeWidth="1.4"
              strokeLinejoin="round"
              d="M60 54 C62 38 64 24 58 14 C54 7 44 7 38 13 C50 11 62 16 72 27 C84 37 98 46 110 54 Z"
            />
            {/* Brim, with a lighter rim on top. */}
            <ellipse cx="84" cy="56" rx="52" ry="12" fill="#5a3fb0" transform="rotate(-8 84 56)" />
            <ellipse
              cx="84"
              cy="54.5"
              rx="50"
              ry="9.5"
              fill="none"
              stroke="#c4b0ff"
              strokeWidth="1.6"
              opacity="0.7"
              transform="rotate(-8 84 54.5)"
            />
            {/* A dark band at the base of the crown, so the ember emblem stands out. */}
            <path
              d="M63.5 43.5 C76 41.5 90 41.5 101.5 45.5 L105.5 50 C93 46.5 77 46.5 62 49 Z"
              fill="#2b1f45"
            />
            <path d={PLANCHETTE} fill="#ffb04a" transform="translate(80 32) scale(1)" />
          </g>
        </g>

        {/* Mood props, drawn outside the figure so they float on their own. */}
        {mood === 'wave' && (
          <g className={styles.hi}>
            <text x="14" y="30">
              Hi!
            </text>
            <path d="M24 46 l-8 -4 M28 56 l-9 0 M26 38 l-5 -7" className={styles.dash} />
          </g>
        )}
        {mood === 'thinking' && (
          <text className={styles.question} x="136" y="34">
            ?
          </text>
        )}
        {mood === 'happy' && (
          <path
            className={`${styles.dash} ${styles.pop}`}
            d="M30 50 l-8 -4 M34 40 l-6 -7 M42 34 l-2 -8"
          />
        )}
        {mood === 'alert' && (
          <g className={styles.scribble}>
            <path d="M28 38 c-8 -6 4 -12 6 -4 c2 8 -12 6 -8 -2 c4 -8 14 0 8 6 c-6 6 -14 -4 -6 -8" />
          </g>
        )}
        {mood === 'sleepy' && (
          <g className={styles.zzz}>
            <text x="120" y="40">
              z
            </text>
            <text x="132" y="28">
              z
            </text>
            <text x="146" y="16">
              Z
            </text>
          </g>
        )}
        {mood === 'love' && (
          <path
            className={styles.heart}
            d="M34 46 C26 38 30 30 36 32 C38 33 39 35 40 36 C41 35 42 33 44 32 C50 30 54 38 46 46 L40 52 Z"
          />
        )}
        {wand && (
          <g className={styles.sparkles}>
            <path d="M156 30 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2 l6 -2 Z" />
            <path d="M162 84 l1.4 4 l4 1.4 l-4 1.4 l-1.4 4 l-1.4 -4 l-4 -1.4 l4 -1.4 Z" />
            <path d="M138 20 l1 3 l3 1 l-3 1 l-1 3 l-1 -3 l-3 -1 l3 -1 Z" />
          </g>
        )}
        <ellipse className={styles.shadow} cx="84" cy="176" rx="38" ry="5" />
      </svg>
    </span>
  );
}
