import type { JSX } from 'react';
import { Check, Circle, LoaderCircle, MessageSquareText, X } from 'lucide-react';
import styles from './ProgressCard.module.css';

export interface ProgressCardProps {
  text: string;
  title?: string;
  status?: 'pending' | 'in_progress' | 'completed' | 'failed';
  kind?: 'agent_text' | 'tool_call' | 'done';
}

const TOOL_ICON = {
  pending: Circle,
  in_progress: LoaderCircle,
  completed: Check,
  failed: X,
} as const;

/** One step in Kiro's turn: what it said, a tool it ran, or the end of the turn. */
export function ProgressCard({
  text,
  title,
  status = 'in_progress',
  kind = 'agent_text',
}: ProgressCardProps): JSX.Element {
  const Icon =
    kind === 'agent_text' ? MessageSquareText : kind === 'done' ? Check : TOOL_ICON[status];
  return (
    <div className={styles.card} data-kind={kind} data-status={status}>
      <span className={styles.icon} aria-hidden="true">
        <Icon size={16} />
      </span>
      <div className={styles.body}>
        {kind === 'tool_call' ? (
          <span className={styles.toolTitleText}>{title ?? 'Tool'}</span>
        ) : (
          <span className={styles.text}>{text}</span>
        )}
      </div>
    </div>
  );
}
