import { useEffect, useState, type JSX } from 'react';
import { Volume2 } from 'lucide-react';
import { useSeance } from '../engine/context.js';
import styles from './SpokenBanner.module.css';

const BANNER_MS = 6000;

/** Covers the message strip with what was just said, large enough for the partner to read. */
export function SpokenBanner(): JSX.Element | null {
  // The speak object changes identity on every speak, so repeating the same line shows it again.
  const speak = useSeance((s) => s.speak);
  const [expired, setExpired] = useState<typeof speak | null>(null);

  useEffect(() => {
    if (speak.banner === null) return undefined;
    const timer = window.setTimeout(() => {
      setExpired(speak);
    }, BANNER_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [speak]);

  if (speak.banner === null || expired === speak) return null;
  const spoken = speak.status === 'speaking';
  return (
    <div className={styles.banner} role="status" data-spoken={spoken}>
      {spoken && <Volume2 className={styles.icon} size={22} aria-hidden="true" />}
      <span className={styles.line}>{speak.banner}</span>
    </div>
  );
}
