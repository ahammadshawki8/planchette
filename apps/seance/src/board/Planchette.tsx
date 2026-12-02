import { useLayoutEffect, useRef, type JSX } from 'react';
import type { Candidate, CandidateGroup } from '@planchette/core';
import { targetSlot, type SlotId } from './layout.js';
import type { SlotRegistry } from './Board.js';
import { LogoMark } from '../brand/LogoMark.js';
import { useSeance } from '../engine/context.js';
import styles from './Planchette.module.css';

const POINTER_GAP_PX = 20;
const MARK_SIZE_PX = 52;

interface PlanchetteProps {
  candidates: Candidate[];
  groups: CandidateGroup[];
  highlightedGroupIndex: number;
  slotMap: Map<string, SlotId>;
  registry: SlotRegistry;
}

/**
 * The planchette glides to the best guess in the highlighted group. Two fainter copies follow it
 * a little later (its ghost trail), and every choice sends a ripple out from its tip.
 */
export function Planchette({
  groups,
  highlightedGroupIndex,
  slotMap,
  registry,
}: PlanchetteProps): JSX.Element {
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const lastX = useRef<number | null>(null);
  const settle = useRef<number | undefined>(undefined);
  // A new announcement means something was just chosen: remount the ripple to replay it.
  const choiceSeq = useSeance((s) => s.announcement?.seq ?? 0);

  useLayoutEffect(() => {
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
      const transform = `translate3d(${String(position.x)}px, ${String(position.y + POINTER_GAP_PX)}px, 0) translateX(-50%)`;
      for (const el of refs.current) {
        if (el) el.style.transform = transform;
      }
      // Lean into the move, then settle upright, like a planchette under the fingers.
      const main = refs.current[0];
      if (main && lastX.current !== null) {
        const lean = Math.max(-9, Math.min(9, (position.x - lastX.current) / 18));
        main.style.setProperty('--lean', `${lean.toFixed(1)}deg`);
        window.clearTimeout(settle.current);
        settle.current = window.setTimeout(() => {
          main.style.setProperty('--lean', '0deg');
        }, 320);
      }
      lastX.current = position.x;
    }
  }, [groups, highlightedGroupIndex, slotMap, registry]);

  return (
    <>
      {[2, 1].map((n) => (
        <div
          key={n}
          ref={(el) => {
            refs.current[n] = el;
          }}
          className={`${styles.planchette} ${styles.ghost}`}
          data-ghost={n}
          aria-hidden="true"
        >
          <LogoMark size={MARK_SIZE_PX} />
        </div>
      ))}
      <div
        ref={(el) => {
          refs.current[0] = el;
        }}
        className={styles.planchette}
        data-tour="planchette"
        aria-hidden="true"
      >
        <span className={styles.halo} />
        {choiceSeq > 0 && <span key={choiceSeq} className={styles.ripple} />}
        <LogoMark size={MARK_SIZE_PX} className={styles.mark} />
      </div>
    </>
  );
}
