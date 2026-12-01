import type { Candidate } from '@planchette/core';

const LETTER_FLOOR = 1e-4;
const CONTROL_FLOOR = 0.02;

export function prepareCandidates(raw: Candidate[], quickPhrases: string[]): Candidate[] {
  const result = new Map<string, Candidate>();

  // Step 1: Filter and normalize char candidates
  for (const c of raw) {
    if (c.kind === 'char') {
      const letter = c.label.toLowerCase();
      if (/^[a-z]$/.test(letter)) {
        const id = `char:${letter}`;
        const existing = result.get(id);
        result.set(id, {
          id,
          kind: 'char',
          label: letter,
          score: (existing?.score ?? 0) + c.score,
        });
      } else if (c.label === ' ') {
        // Merge SPACE char into control:SPACE
        const id = 'control:SPACE';
        const existing = result.get(id);
        result.set(id, {
          id,
          kind: 'control',
          label: 'SPACE',
          score: (existing?.score ?? 0) + c.score,
        });
      }
    } else if (
      c.kind === 'control' &&
      (c.id === 'control:SPACE' || c.id === 'control:BACKSPACE' || c.id === 'control:SPEAK')
    ) {
      // Keep the predictor's control scores; the char SPACE score adds into control:SPACE.
      const existing = result.get(c.id);
      result.set(c.id, {
        id: c.id,
        kind: 'control',
        label: c.id.slice('control:'.length),
        score: (existing?.score ?? 0) + c.score,
      });
    }
  }

  // Step 2: Keep top 5 words and top 3 phrases
  const words = raw
    .filter((c) => c.kind === 'word')
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.id.localeCompare(b.id);
    })
    .slice(0, 5);

  const phrases = raw
    .filter((c) => c.kind === 'phrase')
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.id.localeCompare(b.id);
    })
    .slice(0, 3);

  for (const w of words) {
    result.set(`word:${w.label}`, {
      id: `word:${w.label}`,
      kind: 'word',
      label: w.label,
      score: w.score,
    });
  }

  for (const p of phrases) {
    result.set(`phrase:${p.label}`, {
      id: `phrase:${p.label}`,
      kind: 'phrase',
      label: p.label,
      score: p.score,
    });
  }

  // Step 3: Ensure all required candidates exist with floors
  for (let i = 0; i < 26; i++) {
    const letter = String.fromCharCode(97 + i); // 'a' + i
    const id = `char:${letter}`;
    if (!result.has(id)) {
      result.set(id, { id, kind: 'char', label: letter, score: LETTER_FLOOR });
    } else {
      const existing = result.get(id);
      if (existing && existing.score < LETTER_FLOOR) {
        result.set(id, { ...existing, score: LETTER_FLOOR });
      }
    }
  }

  const controls: Array<{ id: string; label: string }> = [
    { id: 'control:SPACE', label: 'SPACE' },
    { id: 'control:BACKSPACE', label: 'BACKSPACE' },
    { id: 'control:SPEAK', label: 'SPEAK' },
  ];

  for (const { id, label } of controls) {
    if (!result.has(id)) {
      result.set(id, { id, kind: 'control', label, score: CONTROL_FLOOR });
    } else {
      const existing = result.get(id);
      if (existing && existing.score < CONTROL_FLOOR) {
        result.set(id, { ...existing, score: CONTROL_FLOOR });
      }
    }
  }

  const boardPhrases: Array<{ id: string; label: string }> = [
    { id: 'board:yes', label: 'Yes' },
    { id: 'board:no', label: 'No' },
  ];

  for (const { id, label } of boardPhrases) {
    if (!result.has(id)) {
      result.set(id, { id, kind: 'phrase', label, score: CONTROL_FLOOR });
    } else {
      const existing = result.get(id);
      if (existing && existing.score < CONTROL_FLOOR) {
        result.set(id, { ...existing, score: CONTROL_FLOOR });
      }
    }
  }

  for (const [i, quick] of quickPhrases.entries()) {
    const id = `quick:${i}`;
    if (!result.has(id)) {
      result.set(id, { id, kind: 'phrase', label: quick, score: CONTROL_FLOOR });
    } else {
      const existing = result.get(id);
      if (existing && existing.score < CONTROL_FLOOR) {
        result.set(id, { ...existing, score: CONTROL_FLOOR });
      }
    }
  }

  // Step 4: Replace invalid scores
  for (const [id, c] of result.entries()) {
    if (!Number.isFinite(c.score) || c.score < 0) {
      const floor = c.kind === 'char' ? LETTER_FLOOR : CONTROL_FLOOR;
      result.set(id, { ...c, score: floor });
    }
  }

  // Step 5: Normalize
  let sum = 0;
  for (const c of result.values()) {
    sum += c.score;
  }

  const normalized: Candidate[] = [];
  for (const c of result.values()) {
    normalized.push({ ...c, score: c.score / sum });
  }

  // Sort by id for determinism
  normalized.sort((a, b) => a.id.localeCompare(b.id));

  return normalized;
}
