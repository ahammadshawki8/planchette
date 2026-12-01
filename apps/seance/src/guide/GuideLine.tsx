import type { JSX } from 'react';
import { useSeance } from '../engine/context.js';
import { PartnerQuestion } from '../compose/PartnerQuestion.js';
import { Ghost } from './Ghost.js';
import { guideTip } from './guide.js';
import styles from './GuideLine.module.css';

/** The guide's face in the message strip; its mood follows what is happening. */
export function GuideAvatar(): JSX.Element {
  const state = useSeance((s) => s);
  return (
    <div className={styles.avatar}>
      <Ghost mood={guideTip(state).mood} size={52} />
    </div>
  );
}

/** One short line from the guide above the message, or the partner's question when there is one. */
export function GuideLine(): JSX.Element {
  const state = useSeance((s) => s);
  if (state.partnerUtterance) return <PartnerQuestion />;
  const tip = guideTip(state);
  return (
    <p key={tip.text} className={styles.line} data-mood={tip.mood}>
      {tip.text}
    </p>
  );
}
