import type { JSX } from 'react';
import { useSeance } from '../engine/context.js';
import styles from './PartnerQuestion.module.css';

export function PartnerQuestion(): JSX.Element | null {
  const partnerUtterance = useSeance((s) => s.partnerUtterance);

  if (!partnerUtterance) return null;

  return (
    <div className={styles.question}>
      <span className={styles.label}>The question:</span> {partnerUtterance}
    </div>
  );
}
