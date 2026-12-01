import { useLayoutEffect, useRef, type JSX } from 'react';
import type { Candidate } from '@planchette/core';
import type { SlotId } from './layout.js';
import type { SlotRegistry } from './Board.js';
import styles from './Rails.module.css';

interface RailsProps {
  candidates: Candidate[];
  slotMap: Map<string, SlotId>;
  registry: SlotRegistry;
  onSelectSlot: (id: string) => void;
  highlightedIds: Set<string>;
}

export function Rails({
  candidates,
  slotMap,
  registry,
  onSelectSlot,
  highlightedIds,
}: RailsProps): JSX.Element {
  const words = candidates
    .filter((c) => c.kind === 'word')
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.id.localeCompare(b.id);
    })
    .slice(0, 5);

  const phrases = candidates
    .filter((c) => c.kind === 'phrase' && c.id.startsWith('phrase:'))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.id.localeCompare(b.id);
    })
    .slice(0, 3);

  const quickPhrases = candidates
    .filter((c) => c.id.startsWith('quick:'))
    .sort((a, b) => {
      const aIdx = parseInt(a.id.slice(6), 10);
      const bIdx = parseInt(b.id.slice(6), 10);
      return aIdx - bIdx;
    });

  return (
    <div className={styles.rails}>
      {words.length > 0 && (
        <div className={styles.rail}>
          {words.map((word) => {
            const slotId = slotMap.get(word.id);
            if (!slotId) return null;
            return (
              <Card
                key={word.id}
                slotId={slotId}
                candidate={word}
                registry={registry}
                onSelect={onSelectSlot}
                inFocus={highlightedIds.has(word.id)}
              />
            );
          })}
        </div>
      )}
      {phrases.length > 0 && (
        <div className={styles.rail}>
          {phrases.map((phrase) => {
            const slotId = slotMap.get(phrase.id);
            if (!slotId) return null;
            return (
              <Card
                key={phrase.id}
                slotId={slotId}
                candidate={phrase}
                registry={registry}
                onSelect={onSelectSlot}
                inFocus={highlightedIds.has(phrase.id)}
              />
            );
          })}
        </div>
      )}
      {quickPhrases.length > 0 && (
        <div className={styles.rail}>
          {quickPhrases.map((quick) => {
            const slotId = slotMap.get(quick.id);
            if (!slotId) return null;
            return (
              <Card
                key={quick.id}
                slotId={slotId}
                candidate={quick}
                registry={registry}
                onSelect={onSelectSlot}
                inFocus={highlightedIds.has(quick.id)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

interface CardProps {
  slotId: SlotId;
  candidate: Candidate;
  registry: SlotRegistry;
  onSelect: (id: string) => void;
  inFocus: boolean;
}

function Card({ slotId, candidate, registry, onSelect, inFocus }: CardProps): JSX.Element {
  const ref = useRef<HTMLButtonElement>(null);

  // Layout effect: slots must be registered before the planchette measures its target.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    registry.register(slotId, element);
    return () => {
      registry.unregister(slotId);
    };
  }, [slotId, registry]);

  const handleClick = (): void => {
    onSelect(candidate.id);
  };

  return (
    <button
      ref={ref}
      type="button"
      className={styles.card}
      data-focus={inFocus ? 'in' : 'out'}
      onClick={handleClick}
    >
      {candidate.label}
    </button>
  );
}
