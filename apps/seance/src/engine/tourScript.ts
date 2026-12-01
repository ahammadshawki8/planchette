import type { Candidate, CandidateGroup } from '@planchette/core';
import type { SeanceEngine } from './SeanceEngine.js';
import type { EngineState } from './types.js';

const SAFETY_CAP_MS = 60_000;
/** The tour ends by itself this long after the line is spoken. */
const END_AFTER_SPOKEN_MS = 4_000;
/** Shorter than the minimum dwell (800 ms), long enough for viewers to see the highlight. */
const SELECT_DELAY_MS = 450;

/** Captions at tour milestones (REQ-7.4). */
export const TOUR_CAPTIONS = {
  start: 'One switch. One blink at a time.',
  firstWord: 'The AI moves the planchette toward what you probably mean.',
  shortcut: 'Whole words and phrases are one selection away.',
  confirming: 'Nothing is spoken until you confirm.',
  spoken: 'Spoken.',
} as const;

/**
 * Works out the next candidate the tour should select, from the current text and board only (no
 * hidden counters, so a missed or extra selection self-corrects).
 *
 * - While a speak confirmation is pending, or the text equals the target: GOODBYE.
 * - A completed word that does not match the target: BACK.
 * - The current partial word equals the next target word: SPACE.
 * - The next target word is on the word rail: that word card.
 * - Otherwise: the next letter of the next target word.
 */
export function nextTourTarget(state: EngineState, target: string): string {
  const goal = target.trim().toLowerCase();
  if (state.speak.status === 'confirming') return 'control:SPEAK';

  const text = state.compose.text.toLowerCase();
  if (text.trim() === goal) return 'control:SPEAK';

  const goalWords = goal.split(' ');
  const parts = text.split(' ');
  const prefix = parts[parts.length - 1] ?? '';
  const done = parts.slice(0, -1).filter((w) => w.length > 0);

  for (const [i, word] of done.entries()) {
    if (goalWords[i] !== word) return 'control:BACKSPACE';
  }

  const nextWord = goalWords[done.length];
  if (nextWord === undefined) return 'control:BACKSPACE';
  if (prefix === nextWord) return 'control:SPACE';
  if (!nextWord.startsWith(prefix)) return 'control:BACKSPACE';

  const wordId = `word:${nextWord}`;
  if (state.candidates.has(wordId)) return wordId;

  return `char:${nextWord.charAt(prefix.length)}`;
}

function groupHas(group: CandidateGroup | undefined, id: string): boolean {
  return group?.candidates.some((c: Candidate) => c.id === id) ?? false;
}

function captionFor(prev: EngineState, next: EngineState, shown: Set<string>): string | null {
  const pick = (key: keyof typeof TOUR_CAPTIONS): string | null => {
    if (shown.has(key)) return null;
    shown.add(key);
    return TOUR_CAPTIONS[key];
  };
  if (next.speak.status === 'speaking' && prev.speak.status !== 'speaking') return pick('spoken');
  if (next.speak.status === 'confirming' && prev.speak.status !== 'confirming') {
    return pick('confirming');
  }
  const grew = next.compose.text.length - prev.compose.text.length;
  if (grew > 1) return pick('shortcut');
  if (grew === 1 && next.compose.text.endsWith(' ')) return pick('firstWord');
  return null;
}

/**
 * Reactive tour driver (REQ-7.3, REQ-7.4): whenever the chooser highlights a group that contains
 * the next target, it selects it through the real chooser. Returns a cleanup function.
 */
export function createTourDriver(
  engine: SeanceEngine,
  target = 'i want water',
  schedule: (fn: () => void, ms: number) => () => void = (fn, ms) => {
    const id = setTimeout(fn, ms);
    return () => {
      clearTimeout(id);
    };
  },
): () => void {
  const shown = new Set<string>(['start']);
  engine.setTourCaption(TOUR_CAPTIONS.start);

  let prev = engine.store.getSnapshot();
  let cancelEnd: (() => void) | null = null;
  // When the target's group is highlighted, wait SELECT_DELAY_MS so viewers see the highlight,
  // then select, but only if the chooser has not moved meanwhile (no wrong-group selections).
  const pending = new Set<() => void>();
  const act = (state: EngineState): void => {
    if (!state.tour.running || state.speak.status === 'speaking') return;
    const { phase, groups, highlightedGroupIndex } = state.chooser;
    const wanted =
      phase === 'confirming' ||
      ((phase === 'scanning' || phase === 'descending') &&
        groupHas(groups[highlightedGroupIndex], nextTourTarget(state, target)));
    if (!wanted) return;
    const cancel = schedule(() => {
      pending.delete(cancel);
      const now = engine.store.getSnapshot();
      if (now.tour.running && now.chooser === state.chooser) engine.tourSelect();
    }, SELECT_DELAY_MS);
    pending.add(cancel);
  };

  const unsubscribe = engine.store.subscribe(() => {
    const next = engine.store.getSnapshot();
    const before = prev;
    prev = next;
    if (!next.tour.running) return;

    const caption = captionFor(before, next, shown);
    if (caption !== null) engine.setTourCaption(caption);

    if (next.speak.status === 'speaking') {
      cancelEnd ??= schedule(() => {
        engine.endTour();
      }, END_AFTER_SPOKEN_MS);
      return;
    }

    // Act once per chooser step: every tick or selection produces a new chooser state object.
    if (next.chooser !== before.chooser) act(next);
  });

  const cancelCap = schedule(() => {
    if (engine.store.getSnapshot().tour.running) engine.endTour();
  }, SAFETY_CAP_MS);

  return () => {
    unsubscribe();
    cancelCap();
    cancelEnd?.();
    for (const cancel of pending) cancel();
  };
}
