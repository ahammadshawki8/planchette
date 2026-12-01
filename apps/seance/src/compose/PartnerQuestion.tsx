import type { JSX } from 'react';
import { useSeance } from '../engine/context.js';
import styles from './PartnerQuestion.module.css';

export function PartnerQuestion(): JSX.Element | null {
  const partnerUtterance = useSeance((s) => s.partnerUtterance);

  if (!partnerUtterance) return null;

  return (
    <p className={styles.question}>
      <span className={styles.label}>They asked</span>
      <span className={styles.text}>{partnerUtterance}</span>
    </p>
  );
}
