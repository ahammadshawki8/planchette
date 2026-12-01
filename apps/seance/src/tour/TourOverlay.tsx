import { useEffect, type JSX } from 'react';
import { useSeance } from '../engine/context.js';
import { t } from '../i18n/t.js';
import { X } from 'lucide-react';
import styles from './TourOverlay.module.css';

export function TourOverlay({ onEnd }: { onEnd: () => void }): JSX.Element | null {
  const running = useSeance((s) => s.tour.running);
  const caption = useSeance((s) => s.tour.caption);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && running) {
        onEnd();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [running, onEnd]);

  if (!running) return null;

  return (
    <div className={styles.overlay}>
      {caption && <div className={styles.caption}>{caption}</div>}
      <button type="button" className={styles.endButton} onClick={onEnd}>
        <X size={20} />
        {t('tourEnd')}
      </button>
    </div>
  );
}
