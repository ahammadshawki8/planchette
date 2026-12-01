import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  arcPosition,
  slotFor,
  assignWordAndPhraseSlots,
  targetSlot,
  UPPER_ARC,
  LOWER_ARC,
} from '../src/board/layout.js';
import { prepareCandidates } from '../src/engine/candidates.js';
import type { Candidate, CandidateGroup } from '@planchette/core';

function at<T>(xs: readonly T[], i: number): T {
  const v = xs[i];
  if (v === undefined) throw new Error('index ' + String(i));
  return v;
}

describe('arcPosition', () => {
  it('returns coordinates within 0..100', () => {
    for (let i = 0; i < 13; i++) {
      const pos = arcPosition(i, 13, UPPER_ARC);
      expect(pos.x).toBeGreaterThanOrEqual(0);
      expect(pos.x).toBeLessThanOrEqual(100);
      expect(pos.y).toBeGreaterThanOrEqual(0);
      expect(pos.y).toBeLessThanOrEqual(100);
    }
  });

  it('produces strictly increasing x for upper arc', () => {
    const positions = Array.from({ length: 13 }, (_, i) => arcPosition(i, 13, UPPER_ARC));
    for (let i = 1; i < positions.length; i++) {
      expect(at(positions, i).x).toBeGreaterThan(at(positions, i - 1).x);
    }
  });

  it('produces strictly increasing x for lower arc', () => {
    const positions = Array.from({ length: 13 }, (_, i) => arcPosition(i, 13, LOWER_ARC));
    for (let i = 1; i < positions.length; i++) {
      expect(at(positions, i).x).toBeGreaterThan(at(positions, i - 1).x);
    }
  });
});

describe('slotFor', () => {
  it('maps char candidates to letter slots', () => {
    const c: Candidate = { id: 'char:a', kind: 'char', label: 'a', score: 0.1 };
    expect(slotFor(c)).toBe('letter:a');
  });

  it('maps controls to their ids', () => {
    expect(slotFor({ id: 'control:SPACE', kind: 'control', label: 'SPACE', score: 0.1 })).toBe(
      'control:SPACE',
    );
    expect(
      slotFor({ id: 'control:BACKSPACE', kind: 'control', label: 'BACKSPACE', score: 0.1 }),
    ).toBe('control:BACKSPACE');
    expect(slotFor({ id: 'control:SPEAK', kind: 'control', label: 'SPEAK', score: 0.1 })).toBe(
      'control:SPEAK',
    );
  });

  it('maps board phrases to yes/no', () => {
    expect(slotFor({ id: 'board:yes', kind: 'phrase', label: 'Yes', score: 0.1 })).toBe('yes');
    expect(slotFor({ id: 'board:no', kind: 'phrase', label: 'No', score: 0.1 })).toBe('no');
  });

  it('maps quick phrases to quick slots', () => {
    expect(slotFor({ id: 'quick:0', kind: 'phrase', label: 'one', score: 0.1 })).toBe('quick:0');
    expect(slotFor({ id: 'quick:7', kind: 'phrase', label: 'eight', score: 0.1 })).toBe('quick:7');
  });
});

describe('assignWordAndPhraseSlots', () => {
  it('assigns word slots by descending score', () => {
    const candidates: Candidate[] = [
      { id: 'word:a', kind: 'word', label: 'a', score: 0.3 },
      { id: 'word:b', kind: 'word', label: 'b', score: 0.5 },
      { id: 'word:c', kind: 'word', label: 'c', score: 0.2 },
    ];
    const slotMap = assignWordAndPhraseSlots(candidates);
    expect(slotMap.get('word:b')).toBe('word:0');
    expect(slotMap.get('word:a')).toBe('word:1');
    expect(slotMap.get('word:c')).toBe('word:2');
  });

  it('assigns phrase slots by descending score', () => {
    const candidates: Candidate[] = [
      { id: 'phrase:a', kind: 'phrase', label: 'a', score: 0.3 },
      { id: 'phrase:b', kind: 'phrase', label: 'b', score: 0.5 },
    ];
    const slotMap = assignWordAndPhraseSlots(candidates);
    expect(slotMap.get('phrase:b')).toBe('phrase:0');
    expect(slotMap.get('phrase:a')).toBe('phrase:1');
  });

  it('assigns other candidates through slotFor', () => {
    const candidates: Candidate[] = [
      { id: 'char:a', kind: 'char', label: 'a', score: 0.1 },
      { id: 'board:yes', kind: 'phrase', label: 'Yes', score: 0.1 },
    ];
    const slotMap = assignWordAndPhraseSlots(candidates);
    expect(slotMap.get('char:a')).toBe('letter:a');
    expect(slotMap.get('board:yes')).toBe('yes');
  });
});

describe('targetSlot', () => {
  it('returns the slot of the highest-score candidate', () => {
    const candidates: Candidate[] = [
      { id: 'char:a', kind: 'char', label: 'a', score: 0.3 },
      { id: 'char:b', kind: 'char', label: 'b', score: 0.5 },
    ];
    const slotMap = assignWordAndPhraseSlots(candidates);
    const group: CandidateGroup = { candidates, mass: 0.8 };
    const slot = targetSlot(group, slotMap);
    expect(slot).toBe('letter:b');
  });

  it('breaks ties by id', () => {
    const candidates: Candidate[] = [
      { id: 'char:a', kind: 'char', label: 'a', score: 0.5 },
      { id: 'char:b', kind: 'char', label: 'b', score: 0.5 },
    ];
    const slotMap = assignWordAndPhraseSlots(candidates);
    const group: CandidateGroup = { candidates, mass: 1.0 };
    const slot = targetSlot(group, slotMap);
    expect(slot).toBe('letter:a');
  });
});

describe('Property: P-SEA-3 (slot mapping injective)', () => {
  it('maps every candidate to exactly one slot', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.string(),
            kind: fc.constantFrom('char', 'word', 'phrase', 'control'),
            label: fc.string({ minLength: 1 }),
            score: fc.double({ min: 0, max: 1 }),
          }) as fc.Arbitrary<Candidate>,
          { minLength: 1, maxLength: 50 },
        ),
        fc.array(fc.string({ minLength: 1, maxLength: 60 }), { maxLength: 8 }),
        (raw, quickPhrases) => {
          const candidates = prepareCandidates(raw, quickPhrases);
          const slotMap = assignWordAndPhraseSlots(candidates);
          const slots = Array.from(slotMap.values());
          const uniqueSlots = new Set(slots);
          expect(uniqueSlots.size).toBe(slots.length);
        },
      ),
    );
  });
});

describe('Property: P-SEA-4 (planchette target)', () => {
  it('returns the slot of the max-score candidate', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id: fc.string(),
            kind: fc.constantFrom('char', 'word', 'phrase', 'control'),
            label: fc.string({ minLength: 1 }),
            score: fc.double({ min: 0, max: 1 }),
          }) as fc.Arbitrary<Candidate>,
          { minLength: 1, maxLength: 20 },
        ),
        fc.array(fc.string({ minLength: 1, maxLength: 60 }), { maxLength: 8 }),
        (raw, quickPhrases) => {
          const candidates = prepareCandidates(raw, quickPhrases);
          const slotMap = assignWordAndPhraseSlots(candidates);
          const group: CandidateGroup = { candidates, mass: 1.0 };
          const slot = targetSlot(group, slotMap);
          const sorted = [...candidates].sort((a, b) => {
            if (b.score !== a.score) return b.score - a.score;
            return a.id.localeCompare(b.id);
          });
          const winner = sorted[0];
          if (winner) {
            expect(slot).toBe(slotMap.get(winner.id));
          }
        },
      ),
    );
  });
});

describe('Property: P-SEA-5 (arc geometry)', () => {
  it('returns coordinates within 0..100 and strictly increasing x', () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 30 }), (count) => {
        const positions = Array.from({ length: count }, (_, i) => arcPosition(i, count, UPPER_ARC));
        positions.forEach((pos) => {
          expect(pos.x).toBeGreaterThanOrEqual(0);
          expect(pos.x).toBeLessThanOrEqual(100);
          expect(pos.y).toBeGreaterThanOrEqual(0);
          expect(pos.y).toBeLessThanOrEqual(100);
        });
        for (let i = 1; i < positions.length; i++) {
          expect(at(positions, i).x).toBeGreaterThan(at(positions, i - 1).x);
        }
      }),
    );
  });
});
