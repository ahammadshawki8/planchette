import type { JSX } from 'react';
import styles from './App.module.css';

export function App(): JSX.Element {
  return (
    <main className={styles.root}>
      <h1 className={styles.wordmark}>Planchette</h1>
      <p className={styles.tagline}>
        Spirit boards were for hearing the dead. We built one for the living.
      </p>
    </main>
  );
}
