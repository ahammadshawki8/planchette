import type { CSSProperties, JSX } from 'react';
import { Play, Settings2 } from 'lucide-react';
import { LogoMark } from './LogoMark.js';
import { boards } from '../boards/index.js';
import { t } from '../i18n/t.js';
import styles from './Header.module.css';

interface HeaderProps {
  firstSelectionDone: boolean;
  activeBoard: string;
  onTourClick: () => void;
  onSettingsClick: () => void;
  onBoardChange: (boardId: string) => void;
}

export function Header({
  firstSelectionDone,
  activeBoard,
  onTourClick,
  onSettingsClick,
  onBoardChange,
}: HeaderProps): JSX.Element {
  return (
    <header className={styles.header}>
      <div className={styles.brand}>
        <LogoMark size={30} className={styles.logo} />
        <h1 className={styles.wordmark}>{t('appName')}</h1>
        {!firstSelectionDone && (
          <p className={styles.tagline}>
            <span>{t('taglineLine1')}</span> <span>{t('taglineLine2')}</span>
          </p>
        )}
      </div>

      <div
        className={styles.switcher}
        data-tour="switcher"
        role="radiogroup"
        aria-label={t('boardSwitcher')}
        data-switch-ignore=""
        style={
          {
            '--count': String(Object.keys(boards).length),
            '--active': String(Math.max(0, Object.keys(boards).indexOf(activeBoard))),
          } as CSSProperties
        }
      >
        <span className={styles.indicator} aria-hidden="true" />
        {Object.values(boards).map((b) => (
          <button
            key={b.id}
            type="button"
            role="radio"
            aria-checked={b.id === activeBoard}
            className={styles.segment}
            onClick={() => {
              onBoardChange(b.id);
            }}
          >
            {b.title}
          </button>
        ))}
      </div>

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.action}
          onClick={onTourClick}
          aria-label={t('tourStart')}
        >
          <Play size={16} aria-hidden="true" />
          <span>{t('tourStart')}</span>
        </button>
        <button
          type="button"
          className={styles.action}
          onClick={onSettingsClick}
          data-tour="settings"
          aria-label={t('settingsHeading')}
        >
          <Settings2 size={16} aria-hidden="true" />
          <span>{t('settingsHeading')}</span>
        </button>
      </div>
    </header>
  );
}
