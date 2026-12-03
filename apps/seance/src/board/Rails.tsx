import { useLayoutEffect, useRef, type CSSProperties, type JSX, type ReactNode } from 'react';
import type { Candidate } from '@planchette/core';
import type { SlotId } from './layout.js';
import type { SlotRegistry } from './Board.js';
import styles from './Rails.module.css';

export const SAVED_ROWS = 8;
const PHRASE_ROWS = 3;
const WORD_ROWS = 5;

interface ColumnProps {
  /** True while the board's opening sequence plays. */
  intro: boolean;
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

/** Left column: the person's saved quick phrases, and the camera below them in blink mode. */
export function SavedColumn({
  footer,
  ...props
}: ColumnProps & { footer?: ReactNode }): JSX.Element {
  const quick = props.candidates
    .filter((c) => c.id.startsWith('quick:'))
    .sort((a, b) => parseInt(a.id.slice(6), 10) - parseInt(b.id.slice(6), 10));

  return (
    <section className={styles.column} aria-label="Saved phrases" data-tour="saved">
      <h2 className={styles.heading}>Saved phrases</h2>
      {/* With the camera below, only real phrases take a row; otherwise all eight slots show. */}
      <div
        className={styles.rows}
        data-intro={props.intro}
        data-compact={footer !== undefined}
        style={{
          gridTemplateRows: `repeat(${String(footer !== undefined ? Math.max(1, quick.length) : SAVED_ROWS)}, 1fr)`,
        }}
      >
        {padded(quick, footer !== undefined ? quick.length : SAVED_ROWS).map((c, i) =>
          c === null ? (
            <Empty key={`q${String(i)}`} order={i} />
          ) : (
            <Card key={c.id} candidate={c} order={i} {...props} />
          ),
        )}
      </div>
      {footer !== undefined && (
        <div className={styles.footer}>
          <h2 className={styles.heading}>Camera</h2>
          {footer}
        </div>
      )}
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
    <section className={styles.column} aria-label="Suggestions" data-tour="suggestions">
      <h2 className={styles.heading}>Suggestions</h2>
      <div
        className={styles.rows}
        data-intro={props.intro}
        style={{ gridTemplateRows: `repeat(${String(PHRASE_ROWS + WORD_ROWS)}, 1fr)` }}
      >
        {phrases.length === 0 ? (
          // No sentences yet: one quiet note where they will appear, in the same three rows.
          <p
            className={styles.phraseHint}
            style={{ ...orderStyle(0), gridRow: `span ${String(PHRASE_ROWS)}` }}
          >
            Whole sentences appear here as you write, or after Listen hears your partner.
          </p>
        ) : (
          padded(phrases, PHRASE_ROWS).map((c, i) =>
            c === null ? (
              <Empty key={`p${String(i)}`} order={i} />
            ) : (
              <Card key={c.id} candidate={c} variant="phrase" order={i} {...props} />
            ),
          )
        )}
        {padded(words, WORD_ROWS).map((c, i) =>
          c === null ? (
            <Empty key={`w${String(i)}`} first={i === 0} order={PHRASE_ROWS + i} />
          ) : (
            <Card
              key={c.id}
              candidate={c}
              variant="word"
              first={i === 0}
              order={PHRASE_ROWS + i}
              {...props}
            />
          ),
        )}
      </div>
    </section>
  );
}

const orderStyle = (order: number): CSSProperties => ({ '--i': String(order) }) as CSSProperties;

function Empty({ first = false, order }: { first?: boolean; order: number }): JSX.Element {
  return (
    <div className={styles.empty} data-first={first} style={orderStyle(order)} aria-hidden="true" />
  );
}

interface CardProps extends ColumnProps {
  candidate: Candidate;
  variant?: 'phrase' | 'word';
  first?: boolean;
  /** Row position, for the staggered entrance. */
  order: number;
}

function Card({
  candidate,
  slotMap,
  registry,
  onSelectSlot,
  highlightedIds,
  variant,
  first = false,
  order,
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

  if (slotId === undefined) return <Empty first={first} order={order} />;

  return (
    <button
      ref={ref}
      type="button"
      className={styles.card}
      data-variant={variant}
      data-first={first}
      data-focus={highlightedIds.has(candidate.id) ? 'in' : 'out'}
      style={orderStyle(order)}
      onClick={() => {
        onSelectSlot(candidate.id);
      }}
    >
      <span className={styles.label}>{candidate.label}</span>
    </button>
  );
}
