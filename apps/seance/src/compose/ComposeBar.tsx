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
  const confirming = speakStatus === 'confirming';

  const displayText = capitalizeFirstLetter(text);

  return (
    <div className={styles.bar} data-confirming={confirming}>
      <div className={styles.text}>
        {displayText.length > 0 ? (
          displayText
        ) : (
          <span className={styles.placeholder}>Your message</span>
        )}
        <span className={styles.caret} aria-hidden="true" />
      </div>
      {confirming && <div className={styles.confirm}>{t('confirmSpeak')}</div>}
      {onPartnerTranscript !== undefined && <ListenToggle onTranscript={onPartnerTranscript} />}
    </div>
  );
}

function capitalizeFirstLetter(text: string): string {
  if (text.length === 0) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
