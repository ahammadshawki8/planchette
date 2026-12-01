import type { JSX } from 'react';
import { Play, Settings2 } from 'lucide-react';
import { LogoMark } from './LogoMark.js';
import { t } from '../i18n/t.js';
import styles from './Header.module.css';

interface HeaderProps {
  firstSelectionDone: boolean;
  onTourClick: () => void;
  onSettingsClick: () => void;
}

export function Header({
  firstSelectionDone,
  onTourClick,
  onSettingsClick,
}: HeaderProps): JSX.Element {
  return (
    <header className={styles.header}>
      <div className={styles.left}>
        <LogoMark size={28} />
        <h1 className={styles.wordmark}>{t('appName')}</h1>
        {!firstSelectionDone && (
          <div className={styles.tagline}>
            <span className={styles.taglineLine1}>{t('taglineLine1')}</span>
            <span className={styles.taglineLine2}>{t('taglineLine2')}</span>
          </div>
        )}
      </div>
      <div className={styles.right}>
        <button
          type="button"
          className={styles.button}
          onClick={onTourClick}
          aria-label={t('tourStart')}
        >
          <Play size={20} />
          <span>{t('tourStart')}</span>
        </button>
        <button
          type="button"
          className={styles.button}
          onClick={onSettingsClick}
          aria-label={t('settingsHeading')}
        >
          <Settings2 size={20} />
          <span>{t('settingsHeading')}</span>
        </button>
      </div>
    </header>
  );
}
