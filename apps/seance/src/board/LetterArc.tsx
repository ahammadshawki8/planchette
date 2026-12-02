import { useLayoutEffect, useRef, type CSSProperties, type JSX } from 'react';
import { arcPosition, arcTilt, UPPER_ARC, LOWER_ARC, type SlotId } from './layout.js';
import { Ornament } from './Ornament.js';
import type { SlotRegistry } from './Board.js';
import { t } from '../i18n/t.js';
import styles from './LetterArc.module.css';

const UPPER_LETTERS = 'abcdefghijklm'.split('');
const LOWER_LETTERS = 'nopqrstuvwxyz'.split('');

interface LetterArcProps {
  registry: SlotRegistry;
  onSelectSlot: (id: string) => void;
  highlightedIds: Set<string>;
  /** The engraved frame and sun and moon marks; off in calm mode. */
  ornament?: boolean;
}

export function LetterArc({
  registry,
  onSelectSlot,
  highlightedIds,
  ornament = true,
}: LetterArcProps): JSX.Element {
  return (
    <div className={styles.boardBox} data-tour="board">
      {ornament && <Ornament />}
      <div className={styles.arcContainer}>
        {UPPER_LETTERS.map((letter, i) => {
          const pos = arcPosition(i, UPPER_LETTERS.length, UPPER_ARC);
          const tilt = arcTilt(i, UPPER_LETTERS.length, UPPER_ARC);
          const candidateId = `char:${letter}`;
          const slotId: SlotId = `letter:${letter as 'a'}`;
          const inFocus = highlightedIds.has(candidateId);
          return (
            <Slot
              key={letter}
              slotId={slotId}
              candidateId={candidateId}
              label={letter.toUpperCase()}
              position={pos}
              tilt={tilt}
              order={i}
              inFocus={inFocus}
              registry={registry}
              onSelect={onSelectSlot}
            />
          );
        })}
        {LOWER_LETTERS.map((letter, i) => {
          const pos = arcPosition(i, LOWER_LETTERS.length, LOWER_ARC);
          const tilt = arcTilt(i, LOWER_LETTERS.length, LOWER_ARC);
          const candidateId = `char:${letter}`;
          const slotId: SlotId = `letter:${letter as 'a'}`;
          const inFocus = highlightedIds.has(candidateId);
          return (
            <Slot
              key={letter}
              slotId={slotId}
              candidateId={candidateId}
              label={letter.toUpperCase()}
              position={pos}
              tilt={tilt}
              order={i + UPPER_LETTERS.length}
              inFocus={inFocus}
              registry={registry}
              onSelect={onSelectSlot}
            />
          );
        })}
      </div>
      <CornerSlots
        registry={registry}
        onSelectSlot={onSelectSlot}
        highlightedIds={highlightedIds}
      />
      <ControlSlots
        registry={registry}
        onSelectSlot={onSelectSlot}
        highlightedIds={highlightedIds}
      />
    </div>
  );
}

interface SlotProps {
  slotId: SlotId;
  candidateId: string;
  label: string;
  position: { x: number; y: number };
  tilt: number;
  /** Position in the opening sequence, where the letters appear one after another. */
  order: number;
  inFocus: boolean;
  registry: SlotRegistry;
  onSelect: (id: string) => void;
}

function Slot({
  slotId,
  candidateId,
  label,
  position,
  tilt,
  order,
  inFocus,
  registry,
  onSelect,
}: SlotProps): JSX.Element {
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
    onSelect(candidateId);
  };

  return (
    <button
      ref={ref}
      type="button"
      className={styles.slot}
      style={
        {
          left: `${position.x}%`,
          top: `${position.y}%`,
          rotate: `${tilt.toFixed(1)}deg`,
          '--i': String(order),
        } as CSSProperties
      }
      data-focus={inFocus ? 'in' : 'out'}
      onClick={handleClick}
    >
      {label}
    </button>
  );
}

function CornerSlots({
  registry,
  onSelectSlot,
  highlightedIds,
}: Omit<LetterArcProps, 'registry'> & { registry: SlotRegistry }): JSX.Element {
  const yesRef = useRef<HTMLButtonElement>(null);
  const noRef = useRef<HTMLButtonElement>(null);

  // Layout effect: slots must be registered before the planchette measures its target.
  useLayoutEffect(() => {
    if (yesRef.current) registry.register('yes', yesRef.current);
    if (noRef.current) registry.register('no', noRef.current);
    return () => {
      registry.unregister('yes');
      registry.unregister('no');
    };
  }, [registry]);

  return (
    <>
      <button
        ref={yesRef}
        type="button"
        className={`${styles.corner} ${styles.yes}`}
        data-focus={highlightedIds.has('board:yes') ? 'in' : 'out'}
        onClick={() => {
          onSelectSlot('board:yes');
        }}
      >
        {t('boardYes').toUpperCase()}
      </button>
      <button
        ref={noRef}
        type="button"
        className={`${styles.corner} ${styles.no}`}
        data-focus={highlightedIds.has('board:no') ? 'in' : 'out'}
        onClick={() => {
          onSelectSlot('board:no');
        }}
      >
        {t('boardNo').toUpperCase()}
      </button>
    </>
  );
}

function ControlSlots({
  registry,
  onSelectSlot,
  highlightedIds,
}: Omit<LetterArcProps, 'registry'> & { registry: SlotRegistry }): JSX.Element {
  const spaceRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const speakRef = useRef<HTMLButtonElement>(null);

  // Layout effect: slots must be registered before the planchette measures its target.
  useLayoutEffect(() => {
    if (spaceRef.current) registry.register('control:SPACE', spaceRef.current);
    if (backRef.current) registry.register('control:BACKSPACE', backRef.current);
    if (speakRef.current) registry.register('control:SPEAK', speakRef.current);
    return () => {
      registry.unregister('control:SPACE');
      registry.unregister('control:BACKSPACE');
      registry.unregister('control:SPEAK');
    };
  }, [registry]);

  return (
    <>
      <button
        ref={spaceRef}
        type="button"
        className={`${styles.control} ${styles.space}`}
        data-focus={highlightedIds.has('control:SPACE') ? 'in' : 'out'}
        onClick={() => {
          onSelectSlot('control:SPACE');
        }}
      >
        {t('controlSpace').toUpperCase()}
      </button>
      <button
        ref={backRef}
        type="button"
        className={`${styles.control} ${styles.back}`}
        data-focus={highlightedIds.has('control:BACKSPACE') ? 'in' : 'out'}
        onClick={() => {
          onSelectSlot('control:BACKSPACE');
        }}
      >
        {t('controlBackspace').toUpperCase()}
      </button>
      <button
        ref={speakRef}
        type="button"
        className={`${styles.control} ${styles.speak}`}
        data-tour="goodbye"
        data-focus={highlightedIds.has('control:SPEAK') ? 'in' : 'out'}
        onClick={() => {
          onSelectSlot('control:SPEAK');
        }}
      >
        {t('controlSpeak').toUpperCase()}
      </button>
      <span className={styles.speakHint} aria-hidden="true">
        speaks your message
      </span>
    </>
  );
}
