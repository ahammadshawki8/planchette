import type { Candidate, CandidateGroup } from '@planchette/core';

export type Letter =
  | 'a'
  | 'b'
  | 'c'
  | 'd'
  | 'e'
  | 'f'
  | 'g'
  | 'h'
  | 'i'
  | 'j'
  | 'k'
  | 'l'
  | 'm'
  | 'n'
  | 'o'
  | 'p'
  | 'q'
  | 'r'
  | 's'
  | 't'
  | 'u'
  | 'v'
  | 'w'
  | 'x'
  | 'y'
  | 'z';

export type SlotId =
  | `letter:${Letter}`
  | 'control:SPACE'
  | 'control:BACKSPACE'
  | 'control:SPEAK'
  | 'yes'
  | 'no'
  | `word:${0 | 1 | 2 | 3 | 4}`
  | `phrase:${0 | 1 | 2}`
  | `quick:${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7}`
  | `custom:${number}`;

export interface ArcConfig {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  startDeg: number;
  endDeg: number;
}

export interface Position {
  x: number;
  y: number;
}

// Two concentric circular arcs (the box is 2:1, so rx is half of ry in percent) sharing a center
// well below the box, like a printed talking board: A..M on the outer arc, N..Z on the inner.
export const UPPER_ARC: ArcConfig = {
  cx: 50,
  cy: 152,
  rx: 64,
  ry: 128,
  startDeg: 132,
  endDeg: 48,
};

export const LOWER_ARC: ArcConfig = {
  cx: 50,
  cy: 152,
  rx: 49,
  ry: 98,
  startDeg: 130,
  endDeg: 50,
};

/** Degrees a letter at `index` turns so it stands on its arc, softened for legibility. */
export function arcTilt(index: number, count: number, arc: ArcConfig): number {
  const theta = arc.startDeg + ((arc.endDeg - arc.startDeg) * index) / (count - 1);
  return (90 - theta) * 0.6;
}

export function arcPosition(index: number, count: number, arc: ArcConfig): Position {
  const theta = arc.startDeg + ((arc.endDeg - arc.startDeg) * index) / (count - 1);
  const rad = (theta * Math.PI) / 180;
  const x = arc.cx + arc.rx * Math.cos(rad);
  const y = arc.cy - arc.ry * Math.sin(rad);
  return { x, y };
}

const LETTERS: readonly string[] = 'abcdefghijklmnopqrstuvwxyz'.split('');

function isLetter(s: string): s is Letter {
  return LETTERS.includes(s);
}

export function slotFor(candidate: Candidate): SlotId {
  if (candidate.kind === 'char' && isLetter(candidate.label)) {
    return `letter:${candidate.label}`;
  }
  if (
    candidate.id === 'control:SPACE' ||
    candidate.id === 'control:BACKSPACE' ||
    candidate.id === 'control:SPEAK'
  ) {
    return candidate.id;
  }
  if (candidate.id === 'board:yes') {
    return 'yes';
  }
  if (candidate.id === 'board:no') {
    return 'no';
  }
  if (candidate.id.startsWith('quick:')) {
    const idx = parseInt(candidate.id.slice(6), 10);
    const slot: SlotId = `quick:${idx as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7}`;
    return slot;
  }
  if (candidate.kind === 'word') {
    return 'word:0';
  }
  if (candidate.kind === 'phrase') {
    return 'phrase:0';
  }
  throw new Error(`Unknown candidate: ${candidate.id}`);
}

export function assignWordAndPhraseSlots(candidates: Candidate[]): Map<string, SlotId> {
  const slotMap = new Map<string, SlotId>();

  const words = candidates
    .filter((c) => c.kind === 'word')
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.id.localeCompare(b.id);
    });

  for (const [i, word] of words.entries()) {
    if (i < 5) {
      const slot: SlotId = `word:${i as 0 | 1 | 2 | 3 | 4}`;
      slotMap.set(word.id, slot);
    }
  }

  const phrases = candidates
    .filter((c) => c.kind === 'phrase' && c.id.startsWith('phrase:'))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.id.localeCompare(b.id);
    });

  for (const [i, phrase] of phrases.entries()) {
    if (i < 3) {
      const slot: SlotId = `phrase:${i as 0 | 1 | 2}`;
      slotMap.set(phrase.id, slot);
    }
  }

  for (const c of candidates) {
    if (!slotMap.has(c.id)) {
      slotMap.set(c.id, slotFor(c));
    }
  }

  return slotMap;
}

export function targetSlot(group: CandidateGroup, slotMap: Map<string, SlotId>): SlotId {
  if (group.candidates.length === 0) {
    throw new Error('targetSlot called with empty group');
  }

  const sorted = [...group.candidates].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.id.localeCompare(b.id);
  });

  const winner = sorted[0];
  if (!winner) {
    throw new Error('targetSlot: sorted group is empty');
  }

  const slot = slotMap.get(winner.id);
  if (!slot) {
    throw new Error(`No slot for candidate ${winner.id}`);
  }
  return slot;
}
