import { useLayoutEffect, useRef, type JSX } from 'react';
import type { Candidate, CandidateGroup } from '@planchette/core';
import { targetSlot, type SlotId } from './layout.js';
import type { SlotRegistry } from './Board.js';
import { LogoMark } from '../brand/LogoMark.js';
import styles from './Planchette.module.css';

const POINTER_GAP_PX = 22;
const MARK_SIZE_PX = 64;

interface PlanchetteProps {
  candidates: Candidate[];
  groups: CandidateGroup[];
  highlightedGroupIndex: number;
  slotMap: Map<string, SlotId>;
  registry: SlotRegistry;
}

export function Planchette({
  groups,
  highlightedGroupIndex,
  slotMap,
  registry,
}: PlanchetteProps): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    const highlightedGroup = groups[highlightedGroupIndex];
    if (!highlightedGroup || highlightedGroup.candidates.length === 0) {
      return;
    }

    // A distribution in transit (for example while switching boards) may not be on screen yet:
    // keep the planchette where it is instead of failing.
    let slot: SlotId;
    try {
      slot = targetSlot(highlightedGroup, slotMap);
    } catch {
      return;
    }
    const position = registry.getPosition(slot);

    if (position) {
      // Sit just below the target with the tip pointing at it, so the letter stays readable.
      element.style.transform = `translate3d(${position.x}px, ${position.y + POINTER_GAP_PX}px, 0) translateX(-50%)`;
    }
  }, [groups, highlightedGroupIndex, slotMap, registry]);

  return (
    <div ref={ref} className={styles.planchette} aria-hidden="true">
      <LogoMark size={MARK_SIZE_PX} />
    </div>
  );
}
