import { useCallback, useEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import { useSeance } from '../engine/context.js';
import { assignWordAndPhraseSlots } from './layout.js';
import { LetterArc } from './LetterArc.js';
import { SavedColumn, SuggestedColumn } from './Rails.js';
import { Planchette } from './Planchette.js';
import { CustomBoard } from './CustomBoard.js';
import { getBoard } from '../boards/index.js';
import type { SlotId } from './layout.js';
import styles from './Board.module.css';

export interface SlotRegistry {
  register(id: SlotId, element: HTMLElement): void;
  unregister(id: SlotId): void;
  getPosition(id: SlotId): { x: number; y: number } | null;
}

export function Board({
  onSelectSlot,
  savedFooter,
}: {
  onSelectSlot: (id: string) => void;
  /** Shown under the saved phrases (the camera in blink mode). */
  savedFooter?: ReactNode;
}): JSX.Element {
  const activeBoard = useSeance((s) => s.activeBoard);
  const board = getBoard(activeBoard);
  // Separate components keep each board's hooks unconditional.
  return board.id === 'spirit' ? (
    <SpiritBoard onSelectSlot={onSelectSlot} savedFooter={savedFooter} />
  ) : (
    <div className={styles.customStage}>
      <CustomBoard board={board} onSelectSlot={onSelectSlot} />
    </div>
  );
}

function SpiritBoard({
  onSelectSlot,
  savedFooter,
}: {
  onSelectSlot: (id: string) => void;
  savedFooter?: ReactNode;
}): JSX.Element {
  const candidatesMap = useSeance((s) => s.candidates);
  const highlightedGroupIndex = useSeance((s) => s.chooser.highlightedGroupIndex);
  const groups = useSeance((s) => s.chooser.groups);
  const calmMode = useSeance((s) => s.settings.calmMode);

  const boardRef = useRef<HTMLDivElement>(null);
  // The staggered card entrance plays once, when the board first appears; later suggestions swap
  // in quickly so a scanning user never waits for them.
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIntro(false);
    }, 2200);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);
  const slotElements = useRef<Map<SlotId, HTMLElement>>(new Map());
  const slotPositions = useRef<Map<SlotId, { x: number; y: number }>>(new Map());

  const candidates = Array.from(candidatesMap.values());
  const slotMap = assignWordAndPhraseSlots(candidates);

  const highlightedGroup = groups[highlightedGroupIndex];
  const highlightedIds = new Set(highlightedGroup?.candidates.map((c) => c.id) ?? []);

  const registry: SlotRegistry = {
    register: useCallback((id: SlotId, element: HTMLElement) => {
      slotElements.current.set(id, element);
    }, []),
    unregister: useCallback((id: SlotId) => {
      slotElements.current.delete(id);
    }, []),
    // Measured on demand so rail cards that change size or wrap are always current.
    getPosition: useCallback((id: SlotId) => {
      const board = boardRef.current;
      const element = slotElements.current.get(id);
      if (!board || !element) return slotPositions.current.get(id) ?? null;
      const boardRect = board.getBoundingClientRect();
      const rect = element.getBoundingClientRect();
      return {
        x: rect.left + rect.width / 2 - boardRect.left,
        y: rect.top + rect.height / 2 - boardRect.top,
      };
    }, []),
  };

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;

    const updatePositions = (): void => {
      const boardRect = board.getBoundingClientRect();
      slotPositions.current.clear();

      for (const [id, element] of slotElements.current) {
        const rect = element.getBoundingClientRect();
        const x = rect.left + rect.width / 2 - boardRect.left;
        const y = rect.top + rect.height / 2 - boardRect.top;
        slotPositions.current.set(id, { x, y });
      }
    };

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updatePositions);
      observer.observe(board);
      updatePositions();
      return () => {
        observer.disconnect();
      };
    } else {
      updatePositions();
      return undefined;
    }
  }, [candidates.length]);

  const columnProps = {
    intro,
    candidates,
    slotMap,
    registry,
    onSelectSlot,
    highlightedIds,
  };

  return (
    <div ref={boardRef} className={styles.stage}>
      <div className={styles.grid}>
        <SavedColumn {...columnProps} footer={savedFooter} />
        <LetterArc
          registry={registry}
          onSelectSlot={onSelectSlot}
          highlightedIds={highlightedIds}
          ornament={!calmMode}
        />
        <SuggestedColumn {...columnProps} />
      </div>
      <Planchette
        candidates={candidates}
        groups={groups}
        highlightedGroupIndex={highlightedGroupIndex}
        slotMap={slotMap}
        registry={registry}
      />
    </div>
  );
}
