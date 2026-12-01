import { useRef, useEffect, type JSX } from 'react';
import { useSeance } from '../engine/context.js';
import { Planchette } from './Planchette.js';
import type { BoardDefinition } from '../boards/types.js';
import type { SlotRegistry } from './Board.js';
import type { SlotId } from './layout.js';
import styles from './CustomBoard.module.css';

export function CustomBoard({
  board,
  onSelectSlot,
}: {
  board: BoardDefinition;
  onSelectSlot: (id: string) => void;
}): JSX.Element {
  const highlightedGroupIndex = useSeance((s) => s.chooser.highlightedGroupIndex);
  const groups = useSeance((s) => s.chooser.groups);

  const boardRef = useRef<HTMLDivElement>(null);
  const slotElements = useRef<Map<string, HTMLElement>>(new Map());

  const highlightedGroup = groups[highlightedGroupIndex];
  const highlightedIds = new Set(highlightedGroup?.candidates.map((c) => c.id) ?? []);

  const registry: SlotRegistry = {
    register: (id, element) => {
      slotElements.current.set(id, element);
    },
    unregister: (id) => {
      slotElements.current.delete(id);
    },
    getPosition: (id) => {
      const boardElem = boardRef.current;
      const slotElem = slotElements.current.get(id);
      if (!boardElem || !slotElem) return null;
      const boardRect = boardElem.getBoundingClientRect();
      const slotRect = slotElem.getBoundingClientRect();
      return {
        x: slotRect.left + slotRect.width / 2 - boardRect.left,
        y: slotRect.top + slotRect.height / 2 - boardRect.top,
      };
    },
  };

  useEffect(() => {
    const boardElem = boardRef.current;
    if (!boardElem) return;

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        // Trigger planchette position update
      });
      observer.observe(boardElem);
      return () => {
        observer.disconnect();
      };
    }
    return undefined;
  }, []);

  const slotMap = new Map<string, SlotId>(
    board.slots.map((s, i): [string, SlotId] => [s.candidateId, `custom:${i}`]),
  );

  return (
    <div ref={boardRef} className={styles.customBoard}>
      {board.slots.map((slot, i) => {
        const slotId: SlotId = `custom:${i}`;
        const focused = highlightedIds.has(slot.candidateId);
        return (
          <button
            key={slot.candidateId}
            type="button"
            ref={(el) => {
              if (el) {
                registry.register(slotId, el);
              } else {
                registry.unregister(slotId);
              }
            }}
            className={styles.slot}
            data-focus={focused ? 'in' : 'out'}
            style={{
              left: `${slot.position.x}%`,
              top: `${slot.position.y}%`,
            }}
            onClick={() => {
              onSelectSlot(slot.candidateId);
            }}
          >
            {slot.label}
          </button>
        );
      })}
      <Planchette
        candidates={board.slots.map((s) => ({
          id: s.candidateId,
          label: s.label,
          kind: s.kind,
          score: 1,
        }))}
        groups={groups}
        highlightedGroupIndex={highlightedGroupIndex}
        slotMap={slotMap}
        registry={registry}
      />
    </div>
  );
}
