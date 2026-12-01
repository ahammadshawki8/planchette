import type { JSX } from 'react';
import styles from './ProgressCard.module.css';

export interface ProgressCardProps {
  text: string;
  title?: string;
  status?: 'pending' | 'in_progress' | 'completed' | 'failed';
  kind?: 'agent_text' | 'tool_call' | 'done';
}

const STATUS_INDICATOR: Record<string, string> = {
  pending: '○',
  in_progress: '◐',
  completed: '✓',
  failed: '✗',
};

export function ProgressCard({
  text,
  title,
  status = 'in_progress',
  kind = 'agent_text',
}: ProgressCardProps): JSX.Element {
  return (
    <div className={`${styles.card} ${styles[status]} ${styles[kind]}`}>
      {kind === 'tool_call' && (
        <div className={styles.toolTitle}>
          <div className={styles.indicator} aria-hidden="true">
            {STATUS_INDICATOR[status] ?? '◐'}
          </div>
          <div className={styles.toolTitleText}>{title ?? 'Tool'}</div>
        </div>
      )}
      {kind === 'agent_text' && (
        <>
          <div className={styles.indicator} aria-hidden="true">
            {STATUS_INDICATOR[status] ?? '◐'}
          </div>
          <div className={styles.text}>{text}</div>
        </>
      )}
      {kind === 'done' && (
        <>
          <div className={styles.indicator} aria-hidden="true">
            ✓
          </div>
          <div className={styles.text}>{text}</div>
        </>
      )}
    </div>
  );
}
