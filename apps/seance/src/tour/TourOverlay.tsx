import { useEffect, useState, type JSX } from 'react';
import { useSeance } from '../engine/context.js';
import { t } from '../i18n/t.js';
import { X } from 'lucide-react';
import { LogoMark } from '../brand/LogoMark.js';
import styles from './TourOverlay.module.css';

const BRAND_INTRO_DURATION_MS = 3000;

export function TourOverlay({ onEnd }: { onEnd: () => void }): JSX.Element | null {
  const running = useSeance((s) => s.tour.running);
  // Mounted fresh for every tour, so the brand intro always starts visible.
  return running ? <RunningTour onEnd={onEnd} /> : null;
}

function RunningTour({ onEnd }: { onEnd: () => void }): JSX.Element {
  const caption = useSeance((s) => s.tour.caption);
  const [showBrandIntro, setShowBrandIntro] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShowBrandIntro(false);
    }, BRAND_INTRO_DURATION_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onEnd();
    };
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [onEnd]);

  return (
    <div className={styles.overlay} data-intro={showBrandIntro}>
      {showBrandIntro && (
        <div className={styles.brandIntro}>
          <LogoMark size={76} />
          <div className={styles.brandLogo}>Planchette</div>
          <div className={styles.brandTagline}>{t('tourBrandIntro')}</div>
        </div>
      )}
      {!showBrandIntro && caption && (
        <div className={styles.caption} role="status">
          {caption}
        </div>
      )}
      <button type="button" className={styles.endButton} onClick={onEnd}>
        <X size={16} aria-hidden="true" />
        {t('tourEnd')}
      </button>
    </div>
  );
}
