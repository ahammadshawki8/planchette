import type { JSX } from 'react';
import { useSeance } from '../engine/context.js';
import { ListenToggle } from './ListenToggle.js';
import { t } from '../i18n/t.js';
import { getBoard } from '../boards/index.js';
import styles from './ComposeBar.module.css';

export interface ComposeBarProps {
  /** Receives the partner's transcribed question; omit to hide the Listen button. */
  onPartnerTranscript?: (text: string) => void;
}

export function ComposeBar({ onPartnerTranscript }: ComposeBarProps = {}): JSX.Element {
  // On a custom board (the Pain map), the message is the sentence its choices compose so far.
  const text = useSeance((s) =>
    s.activeBoard === 'spirit'
      ? s.compose.text
      : getBoard(s.activeBoard).compose(s.boardSelections),
  );
  const speakStatus = useSeance((s) => s.speak.status);
  const confirming = speakStatus === 'confirming';

  const displayText = capitalizeFirstLetter(text);

  return (
    <div className={styles.bar} data-confirming={confirming}>
      <div className={styles.text}>
        {displayText.length > 0 ? (
          <>
            <span className={styles.srOnly}>{displayText}</span>
            {/* Each letter arrives like spirit writing: ember and blurred, then settles. */}
            <span aria-hidden="true">
              {Array.from(displayText).map((ch, i) => (
                <span key={i} className={styles.glyph}>
                  {ch === ' ' ? ' ' : ch}
                </span>
              ))}
            </span>
          </>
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
