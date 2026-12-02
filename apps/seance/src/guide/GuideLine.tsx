import { useEffect, useState, type JSX } from 'react';
import { useSeance } from '../engine/context.js';
import { PartnerQuestion } from '../compose/PartnerQuestion.js';
import { Ghost } from './Ghost.js';
import { guideTip } from './guide.js';
import styles from './GuideLine.module.css';

/** The guide's face in the message strip; its mood follows what is happening. */
const NAP_AFTER_MS = 45_000;

/**
 * Wisp's seat in the corner of the message strip. Its mood follows what is happening, and it
 * dozes off (zzz) when nothing has been chosen for a while, waking at the next choice.
 */
export function GuideAvatar(): JSX.Element {
  const state = useSeance((s) => s);
  const activity = `${String(state.announcement?.seq ?? 0)}|${state.compose.text}|${state.partnerUtterance}|${state.speak.status}`;
  const [napAt, setNapAt] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setNapAt(activity);
    }, NAP_AFTER_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [activity]);
  const tip = guideTip(state);
  const mood = napAt === activity && tip.mood === 'idle' ? 'sleepy' : tip.mood;
  return (
    <div className={styles.avatar} data-guide-seat="">
      <Ghost mood={mood} size={60} />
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
