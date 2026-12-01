import type { JSX } from 'react';
import { useSeance } from '../engine/context.js';
import { t } from '../i18n/t.js';
import styles from './History.module.css';

export function History(): JSX.Element {
  const history = useSeance((s) => s.history);

  if (history.length === 0) {
    return <div className={styles.empty}>{t('historyEmpty')}</div>;
  }

  return (
    <div className={styles.history}>
      {history.map((line, i) => (
        <div key={`${line.atMs}-${i}`} className={styles.line}>
          {line.text}
        </div>
      ))}
    </div>
  );
}
