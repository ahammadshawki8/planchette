import { useEffect, useState, type JSX } from 'react';
import { useSeance } from '../engine/context.js';
import styles from './SpokenBanner.module.css';

const BANNER_MS = 6000;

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
  return (
    <div className={styles.banner} role="status">
      {speak.banner}
    </div>
  );
}
