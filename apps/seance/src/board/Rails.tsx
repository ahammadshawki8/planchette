import { useLayoutEffect, useRef, type JSX } from 'react';
import type { Candidate } from '@planchette/core';
import type { SlotId } from './layout.js';
import type { SlotRegistry } from './Board.js';
import styles from './Rails.module.css';

export const SAVED_ROWS = 8;
const PHRASE_ROWS = 3;
const WORD_ROWS = 5;

interface ColumnProps {
  candidates: Candidate[];
  slotMap: Map<string, SlotId>;
  registry: SlotRegistry;
  onSelectSlot: (id: string) => void;
  highlightedIds: Set<string>;
}

const byScore = (a: Candidate, b: Candidate): number =>
  b.score !== a.score ? b.score - a.score : a.id.localeCompare(b.id);

/** Fixed-length rows: empty slots keep their place so nothing moves while someone is scanning. */
function padded<T>(items: T[], rows: number): (T | null)[] {
  return Array.from({ length: rows }, (_, i) => items[i] ?? null);
}

/** Left column: the person's saved quick phrases. */
export function SavedColumn(props: ColumnProps): JSX.Element {
  const quick = props.candidates
    .filter((c) => c.id.startsWith('quick:'))
    .sort((a, b) => parseInt(a.id.slice(6), 10) - parseInt(b.id.slice(6), 10));

  return (
    <section className={styles.column} aria-label="Saved phrases">
      <h2 className={styles.heading}>Saved phrases</h2>
      <div className={styles.rows} style={{ gridTemplateRows: `repeat(${SAVED_ROWS}, 1fr)` }}>
        {padded(quick, SAVED_ROWS).map((c, i) =>
          c === null ? <Empty key={`q${i}`} /> : <Card key={c.id} candidate={c} {...props} />,
        )}
      </div>
    </section>
  );
}

/** Right column: AI phrase suggestions, then word completions. */
export function SuggestedColumn(props: ColumnProps): JSX.Element {
  const phrases = props.candidates
    .filter((c) => c.kind === 'phrase' && c.id.startsWith('phrase:'))
    .sort(byScore)
    .slice(0, PHRASE_ROWS);
  const words = props.candidates
    .filter((c) => c.kind === 'word')
    .sort(byScore)
    .slice(0, WORD_ROWS);

  return (
    <section className={styles.column} aria-label="Suggestions">
      <h2 className={styles.heading}>Suggestions</h2>
      <div
        className={styles.rows}
        style={{ gridTemplateRows: `repeat(${PHRASE_ROWS + WORD_ROWS}, 1fr)` }}
      >
        {padded(phrases, PHRASE_ROWS).map((c, i) =>
          c === null ? (
            <Empty key={`p${i}`} />
          ) : (
            <Card key={c.id} candidate={c} variant="phrase" {...props} />
          ),
        )}
        {padded(words, WORD_ROWS).map((c, i) =>
          c === null ? (
            <Empty key={`w${i}`} first={i === 0} />
          ) : (
            <Card key={c.id} candidate={c} variant="word" first={i === 0} {...props} />
          ),
        )}
      </div>
    </section>
  );
}

function Empty({ first = false }: { first?: boolean }): JSX.Element {
  return <div className={styles.empty} data-first={first} aria-hidden="true" />;
}

interface CardProps extends ColumnProps {
  candidate: Candidate;
  variant?: 'phrase' | 'word';
  first?: boolean;
}

function Card({
  candidate,
  slotMap,
  registry,
  onSelectSlot,
  highlightedIds,
  variant,
  first = false,
}: CardProps): JSX.Element | null {
  const ref = useRef<HTMLButtonElement>(null);
  const slotId = slotMap.get(candidate.id);

  // Layout effect: slots must be registered before the planchette measures its target.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || slotId === undefined) return;
    registry.register(slotId, element);
    return () => {
      registry.unregister(slotId);
    };
  }, [slotId, registry]);

  if (slotId === undefined) return <Empty first={first} />;

  return (
    <button
      ref={ref}
      type="button"
      className={styles.card}
      data-variant={variant}
      data-first={first}
      data-focus={highlightedIds.has(candidate.id) ? 'in' : 'out'}
      onClick={() => {
        onSelectSlot(candidate.id);
      }}
    >
      <span className={styles.label}>{candidate.label}</span>
    </button>
  );
}
