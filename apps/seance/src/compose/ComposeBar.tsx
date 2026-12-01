import type { JSX } from 'react';
import { useSeance } from '../engine/context.js';
import { ListenToggle } from './ListenToggle.js';
import { t } from '../i18n/t.js';
import styles from './ComposeBar.module.css';

export interface ComposeBarProps {
  /** Receives the partner's transcribed question; omit to hide the Listen button. */
  onPartnerTranscript?: (text: string) => void;
}

export function ComposeBar({ onPartnerTranscript }: ComposeBarProps = {}): JSX.Element {
  const text = useSeance((s) => s.compose.text);
  const speakStatus = useSeance((s) => s.speak.status);

  const displayText = capitalizeFirstLetter(text);

  return (
    <div className={styles.bar}>
      {speakStatus === 'confirming' && <div className={styles.confirm}>{t('confirmSpeak')}</div>}
      <div className={styles.text}>
        {displayText}
        <span className={styles.caret} aria-hidden="true">
          |
        </span>
      </div>
      {onPartnerTranscript !== undefined && <ListenToggle onTranscript={onPartnerTranscript} />}
    </div>
  );
}

function capitalizeFirstLetter(text: string): string {
  if (text.length === 0) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
